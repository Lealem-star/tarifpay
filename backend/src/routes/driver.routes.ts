import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import {
  LanguageCode,
  OtpPurpose,
  PaymentViewMode,
  ThemePreference,
} from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { asyncHandler, HttpError } from '../middleware/error';
import { authRateLimiter } from '../middleware/rateLimit';
import {
  diffAuditValues,
  maskAccountNumber,
  recordAuditLog,
  recordSensitiveAuditLog,
} from '../services/auditLog.service';
import { subscribeDriverEvents } from '../services/driverEvents.service';
import { getDriversHistory } from '../services/history.service';
import {
  exposeDevOtp,
  issueOtp,
  verifyLatestOtp,
} from '../services/otp.service';
import {
  ALLOWED_CAR_MODELS,
  getSeatCountForCarModel,
  normalizeCarModel,
  parseSeatsJson,
  serializeDriver,
} from '../utils/driverSerializer';
import { buildDriverBootstrap } from './auth.routes';

export const driverRouter = Router();

driverRouter.use(requireAuth);

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name.').max(120),
  carModel: z
    .string()
    .trim()
    .min(1, 'Select your car model.')
    .max(64)
    .transform((v, ctx) => {
      const normalized = normalizeCarModel(v);
      if (!normalized) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Select a valid car model: ${ALLOWED_CAR_MODELS.join(', ')}.`,
        });
        return z.NEVER;
      }
      return normalized;
    }),
  seatCount: z.coerce
    .number()
    .int('Number of seats must be a whole number.')
    .min(1, 'Number of seats must be at least 1.')
    .max(60, 'Number of seats cannot exceed 60.')
    .optional(),
  plateNumber: z
    .string()
    .trim()
    .min(3, 'Enter your plate number.')
    .max(32)
    .transform((v) => v.toUpperCase()),
});

const changePinSchema = z.object({
  newPin: z.string().regex(/^\d{6}$/, 'PIN must be 6 digits.'),
});

const updateSettingsSchema = z.object({
  paymentMode: z.nativeEnum(PaymentViewMode).optional(),
  offlinePayments: z.boolean().optional(),
  voiceEnabled: z.boolean().optional(),
  vibrationEnabled: z.boolean().optional(),
  nextStopEnabled: z.boolean().optional(),
  theme: z.nativeEnum(ThemePreference).optional(),
  language: z.nativeEnum(LanguageCode).optional(),
});

const requestPayoutOtpSchema = z.object({
  pin: z.string().regex(/^\d{6}$/, 'Enter your 6-digit PIN.'),
});

const updatePayoutAccountSchema = z.object({
  payoutAccountType: z.enum(['TELEBIRR', 'CBE', 'CBE_BIRR', 'BANK']),
  payoutAccountNumber: z
    .string()
    .trim()
    .min(6, 'Enter a valid account or wallet number.')
    .max(64),
  payoutAccountName: z
    .string()
    .trim()
    .min(2, 'Enter the account holder full name.')
    .max(120),
  pin: z.string().regex(/^\d{6}$/, 'Enter your 6-digit PIN.'),
  otpCode: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit OTP code.'),
});

const FALLBACK_TOP_DRIVERS = [
  { initials: 'JO', driverCode: 'D-606040', score: 100 },
  { initials: 'YM', driverCode: 'D-836273', score: 100 },
  { initials: 'BY', driverCode: 'D-392389', score: 92 },
  { initials: 'SG', driverCode: 'D-750869', score: 76 },
  { initials: 'TT', driverCode: 'D-873330', score: 76 },
  { initials: 'TE', driverCode: 'D-235848', score: 76 },
  { initials: 'SA', driverCode: 'D-410406', score: 64 },
  { initials: 'BA', driverCode: 'D-828013', score: 58 },
  { initials: 'AK', driverCode: 'D-188095', score: 58 },
  { initials: 'EA', driverCode: 'D-612945', score: 58 },
];

driverRouter.get('/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const subscriberId = crypto.randomUUID();
  const driverId = req.driverId!;
  const unsubscribe = subscribeDriverEvents(driverId, subscriberId, res);

  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);

  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(heartbeat);
      unsubscribe();
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    unsubscribe();
    res.end();
  });
});

driverRouter.get(
  '/me',
  asyncHandler(async (req, res) => {
    const bootstrap = await buildDriverBootstrap(req.driverId!);
    res.json(bootstrap);
  }),
);

driverRouter.get(
  '/history',
  asyncHandler(async (req, res) => {
    const result = await getDriversHistory({
      driverId: req.driverId!,
      eventType: req.query.eventType ? String(req.query.eventType) : undefined,
      search: req.query.search ? String(req.query.search) : undefined,
      person: req.query.person ? String(req.query.person) : undefined,
      date: req.query.date ? String(req.query.date) : undefined,
      from: req.query.from ? String(req.query.from) : undefined,
      to: req.query.to ? String(req.query.to) : undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : 15,
    });
    res.json(result);
  }),
);

driverRouter.patch(
  '/profile',
  asyncHandler(async (req, res) => {
    const input = updateProfileSchema.parse(req.body);
    const existingDriver = await prisma.driver.findUnique({
      where: { id: req.driverId! },
      select: { fullName: true, carModel: true, seatCount: true, plateNumber: true },
    });
    const resolvedSeatCount =
      input.seatCount !== undefined
        ? input.seatCount
        : existingDriver && existingDriver.carModel === input.carModel
          ? existingDriver.seatCount
          : getSeatCountForCarModel(input.carModel);

    const updated = await prisma.driver.update({
      where: { id: req.driverId! },
      data: {
        fullName: input.fullName,
        carModel: input.carModel,
        seatCount: resolvedSeatCount,
        plateNumber: input.plateNumber,
      },
    });

    if (existingDriver) {
      const diff = diffAuditValues(
        {
          fullName: existingDriver.fullName,
          carModel: existingDriver.carModel,
          seatCount: existingDriver.seatCount,
          plateNumber: existingDriver.plateNumber,
        },
        {
          fullName: updated.fullName,
          carModel: updated.carModel,
          seatCount: updated.seatCount,
          plateNumber: updated.plateNumber,
        },
      );
      if (diff.newValues) {
        recordAuditLog({
          actorType: 'DRIVER',
          actorId: updated.driverCode,
          action: 'DRIVER_PROFILE_UPDATED',
          status: 'SUCCESS',
          targetType: 'DRIVER',
          targetId: updated.id,
          previousValues: diff.previousValues,
          newValues: diff.newValues,
          details: `Driver ${updated.driverCode} updated profile`,
          req,
        });
      }
    }

    // Resize active trip seat map if vehicle type or seat count changed
    const newSeatCount = getSeatCountForCarModel(updated.carModel, updated.seatCount);
    const activeTrip = await prisma.trip.findFirst({
      where: { driverId: updated.id, status: 'ACTIVE' },
      orderBy: { startedAt: 'desc' },
    });
    if (activeTrip && activeTrip.seatCount !== newSeatCount) {
      const resizedSeats = parseSeatsJson(activeTrip.seatsJson, newSeatCount);
      await prisma.trip.update({
        where: { id: activeTrip.id },
        data: {
          seatCount: newSeatCount,
          seatsJson: JSON.stringify(resizedSeats),
        },
      });
    }

    res.json({ driver: serializeDriver(updated) });
  }),
);

driverRouter.patch(
  '/pin',
  asyncHandler(async (req, res) => {
    const { newPin } = changePinSchema.parse(req.body);
    const pinHash = await bcrypt.hash(newPin, 10);
    await prisma.driver.update({
      where: { id: req.driverId! },
      data: { pinHash },
    });
    res.json({ ok: true, message: 'PIN changed' });
  }),
);

driverRouter.patch(
  '/settings',
  asyncHandler(async (req, res) => {
    const input = updateSettingsSchema.parse(req.body);
    const updated = await prisma.driver.update({
      where: { id: req.driverId! },
      data: input,
    });
    res.json({ driver: serializeDriver(updated) });
  }),
);

/**
 * Step 1 to set/change driver payout account: verifies driver PIN and sends OTP.
 */
driverRouter.post(
  '/payout-account/request-otp',
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const { pin } = requestPayoutOtpSchema.parse(req.body);
    const driver = await prisma.driver.findUnique({ where: { id: req.driverId! } });
    if (!driver || driver.isSuspended) {
      throw new HttpError(403, 'Driver account is unavailable.');
    }
    const pinOk = await bcrypt.compare(pin, driver.pinHash);
    if (!pinOk) {
      recordAuditLog({
        actorType: 'DRIVER',
        actorId: driver.driverCode,
        action: 'PAYOUT_OTP_PIN_FAILED',
        status: 'FAILURE',
        req,
      });
      throw new HttpError(401, 'Incorrect PIN.');
    }

    const code = await issueOtp(
      driver.phone,
      OtpPurpose.PAYOUT_ACCOUNT_CHANGE,
      driver.phone,
    );

    recordAuditLog({
      actorType: 'DRIVER',
      actorId: driver.driverCode,
      action: 'PAYOUT_OTP_REQUESTED',
      status: 'SUCCESS',
      req,
    });

    res.json({
      ok: true,
      message: 'Verification OTP sent to your registered phone.',
      ...(exposeDevOtp ? { devOtp: code } : {}),
    });
  }),
);

/**
 * Step 2 to set/change driver payout account: verifies PIN + OTP before saving destination.
 */
driverRouter.patch(
  '/payout-account',
  asyncHandler(async (req, res) => {
    const input = updatePayoutAccountSchema.parse(req.body);
    const driver = await prisma.driver.findUnique({ where: { id: req.driverId! } });
    if (!driver || driver.isSuspended) {
      throw new HttpError(403, 'Driver account is unavailable.');
    }

    const pinOk = await bcrypt.compare(input.pin, driver.pinHash);
    if (!pinOk) {
      throw new HttpError(401, 'Incorrect PIN.');
    }

    await verifyLatestOtp(
      driver.phone,
      OtpPurpose.PAYOUT_ACCOUNT_CHANGE,
      input.otpCode,
    );

    const updated = await prisma.$transaction(async (tx) => {
      const nextDriver = await tx.driver.update({
        where: { id: driver.id },
        data: {
          payoutAccountType: input.payoutAccountType,
          payoutAccountNumber: input.payoutAccountNumber,
          payoutAccountName: input.payoutAccountName,
          payoutUpdatedAt: new Date(),
        },
      });

      const diff = diffAuditValues(
        {
          payoutAccountType: driver.payoutAccountType,
          payoutAccountNumber: driver.payoutAccountNumber,
          payoutAccountName: driver.payoutAccountName,
        },
        {
          payoutAccountType: nextDriver.payoutAccountType,
          payoutAccountNumber: nextDriver.payoutAccountNumber,
          payoutAccountName: nextDriver.payoutAccountName,
        },
      );

      await recordSensitiveAuditLog(tx, {
        actorType: 'DRIVER',
        actorId: driver.driverCode,
        action: 'DRIVER_PAYOUT_ACCOUNT_UPDATED',
        status: 'SUCCESS',
        targetType: 'DRIVER',
        targetId: driver.id,
        previousValues: diff.previousValues,
        newValues: diff.newValues,
        req,
        details: `${nextDriver.payoutAccountType} account updated (${maskAccountNumber(nextDriver.payoutAccountNumber ?? '')})`,
      });

      return nextDriver;
    });

    res.json({
      ok: true,
      driver: serializeDriver(updated),
    });
  }),
);

driverRouter.get(
  '/performance',
  asyncHandler(async (req, res) => {
    const period = req.query.period === 'week' ? 'week' : 'day';
    const target = period === 'week' ? 300 : 50;

    // Africa/Addis_Ababa is UTC+3 year-round
    const now = new Date();
    const addisOffsetMs = 3 * 60 * 60 * 1000;
    const addisNow = new Date(now.getTime() + addisOffsetMs);
    const startOfAddisDay = new Date(
      Date.UTC(addisNow.getUTCFullYear(), addisNow.getUTCMonth(), addisNow.getUTCDate()) -
        addisOffsetMs,
    );
    const since =
      period === 'week'
        ? new Date(startOfAddisDay.getTime() - 6 * 24 * 60 * 60 * 1000)
        : startOfAddisDay;

    const deposits = await prisma.transaction.count({
      where: {
        driverId: req.driverId!,
        type: 'FARE',
        status: 'COMPLETED',
        createdAt: { gte: since },
      },
    });

    const grouped = await prisma.transaction.groupBy({
      by: ['driverId'],
      where: {
        type: 'FARE',
        status: 'COMPLETED',
        createdAt: { gte: since },
      },
      _count: { id: true },
      orderBy: { _count: { id: 'desc' } },
      take: 10,
    });

    const driverIds = grouped.map((g) => g.driverId);
    const drivers =
      driverIds.length > 0
        ? await prisma.driver.findMany({
            where: { id: { in: driverIds } },
            select: { id: true, fullName: true, driverCode: true },
          })
        : [];
    const byId = new Map(drivers.map((d) => [d.id, d]));

    const realTop = grouped
      .map((g) => {
        const d = byId.get(g.driverId);
        if (!d) return null;
        const parts = d.fullName.trim().split(/\s+/);
        const initials =
          parts.length >= 2
            ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
            : d.fullName.slice(0, 2).toUpperCase();
        const pct = Math.min(100, Math.max(10, Math.round((g._count.id / target) * 100)));
        return {
          initials,
          driverCode: `D-${d.driverCode}`,
          deposits: g._count.id,
          score: pct,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const existingCodes = new Set(realTop.map((x) => x.driverCode));
    const leaderboard = [
      ...realTop,
      ...FALLBACK_TOP_DRIVERS.filter((x) => !existingCodes.has(x.driverCode)).map((x) => ({
        ...x,
        deposits: Math.round((x.score / 100) * target),
      })),
    ].slice(0, 10);

    res.json({
      period,
      date: addisNow.toISOString().slice(0, 10),
      deposits,
      target,
      leaderboard,
    });
  }),
);

driverRouter.delete(
  '/',
  asyncHandler(async (req, res) => {
    const existing = await prisma.driver.findUnique({ where: { id: req.driverId! } });
    if (!existing) {
      throw new HttpError(404, 'Driver not found');
    }
    await prisma.driver.delete({ where: { id: req.driverId! } });
    res.json({ ok: true });
  }),
);
