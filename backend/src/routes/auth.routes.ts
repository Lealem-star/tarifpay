import bcrypt from 'bcryptjs';
import { OtpPurpose } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { signDriverToken } from '../middleware/auth';
import { asyncHandler, HttpError } from '../middleware/error';
import { authRateLimiter } from '../middleware/rateLimit';
import { recordAuditLog } from '../services/auditLog.service';
import {
  exposeDevOtp,
  issueOtp,
  verifyLatestOtp,
} from '../services/otp.service';
import {
  ALLOWED_CAR_MODELS,
  createEmptySeatsJson,
  getSeatCountForCarModel,
  normalizeCarModel,
  normalizePhone,
  serializeDriver,
  serializeRoute,
  serializeTransaction,
  serializeTrip,
} from '../utils/driverSerializer';

export const authRouter = Router();

const phoneSchema = z
  .string()
  .transform(normalizePhone)
  .refine((v) => /^[97]\d{8}$/.test(v), {
    message: 'Enter a valid phone number: 9 digits starting with 9 or 7.',
  });

const pinSchema = z.string().regex(/^\d{6}$/, 'PIN must be 6 digits.');

const signupSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name.').max(120),
  phone: phoneSchema,
  pin: pinSchema,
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
  agentCode: z
    .string()
    .trim()
    .max(32)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

const verifySchema = z.object({
  phone: phoneSchema,
  code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code.'),
});

const loginSchema = z.object({
  phone: phoneSchema,
  pin: pinSchema,
});

const forgotPinSchema = z.object({
  phone: phoneSchema,
});

const resetPinSchema = z.object({
  phone: phoneSchema,
  code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code.'),
  newPin: pinSchema,
});

async function generateUniqueDriverCode(): Promise<string> {
  for (let i = 0; i < 8; i++) {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const existing = await prisma.driver.findUnique({ where: { driverCode: code } });
    if (!existing) return code;
  }
  return String(Date.now()).slice(-6);
}

export async function buildDriverBootstrap(driverId: string) {
  const [driver, initialRoutes, initialTrip, transactions] = await Promise.all([
    prisma.driver.findUnique({ where: { id: driverId } }),
    prisma.route.findMany({
      where: { driverId },
      include: { stops: true },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.trip.findFirst({
      where: { driverId, status: 'ACTIVE' },
      orderBy: { startedAt: 'desc' },
    }),
    prisma.transaction.findMany({
      where: { driverId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
  ]);

  if (!driver) {
    throw new HttpError(404, 'Driver not found');
  }

  let routes = initialRoutes;

  if (routes.length === 0) {
    const defaultRoute = await prisma.route.create({
      data: {
        driverId,
        fromName: 'መነሻ',
        toName: 'መዳረሻ',
        fare: 50,
      },
      include: { stops: true },
    });
    routes = [defaultRoute];
    await prisma.driver.update({
      where: { id: driverId },
      data: { activeRouteId: defaultRoute.id },
    });
    driver.activeRouteId = defaultRoute.id;
  } else if (!driver.activeRouteId) {
    await prisma.driver.update({
      where: { id: driverId },
      data: { activeRouteId: routes[0].id },
    });
    driver.activeRouteId = routes[0].id;
  }

  let activeTrip = initialTrip;

  if (!activeTrip && driver.totalTrips === 0) {
    const seatCount = getSeatCountForCarModel(driver.carModel, driver.seatCount);
    activeTrip = await prisma.trip.create({
      data: {
        driverId,
        routeId: driver.activeRouteId,
        status: 'ACTIVE',
        seatCount,
        seatsJson: createEmptySeatsJson(seatCount),
      },
    });
  }

  return {
    driver: serializeDriver(driver),
    routes: routes.map(serializeRoute),
    activeTrip: activeTrip ? serializeTrip(activeTrip) : null,
    transactions: transactions.map(serializeTransaction),
  };
}

authRouter.post(
  '/signup',
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const input = signupSchema.parse(req.body);
    const existing = await prisma.driver.findUnique({ where: { phone: input.phone } });

    if (existing && existing.isVerified) {
      throw new HttpError(409, 'An account with this phone number already exists.');
    }

    const pinHash = await bcrypt.hash(input.pin, 10);
    const resolvedSeatCount = getSeatCountForCarModel(
      input.carModel,
      input.seatCount,
    );

    if (existing) {
      await prisma.driver.update({
        where: { id: existing.id },
        data: {
          fullName: input.fullName,
          pinHash,
          carModel: input.carModel,
          seatCount: resolvedSeatCount,
          plateNumber: input.plateNumber,
          agentCode: input.agentCode,
        },
      });
    } else {
      const driverCode = await generateUniqueDriverCode();
      const created = await prisma.driver.create({
        data: {
          driverCode,
          fullName: input.fullName,
          phone: input.phone,
          pinHash,
          carModel: input.carModel,
          seatCount: resolvedSeatCount,
          plateNumber: input.plateNumber,
          agentCode: input.agentCode,
          isVerified: false,
        },
      });

      recordAuditLog({
        actorType: 'DRIVER',
        actorId: created.id,
        action: 'DRIVER_REGISTERED',
        status: 'SUCCESS',
        targetType: 'DRIVER',
        targetId: created.id,
        previousValues: null,
        newValues: {
          fullName: created.fullName,
          driverCode: created.driverCode,
          carModel: created.carModel,
          seatCount: created.seatCount,
          plateNumber: created.plateNumber,
          agentCode: created.agentCode,
        },
        details: `Driver ${created.driverCode} (${created.carModel}) registered`,
        req,
      });
    }

    const otp = await issueOtp(input.phone, OtpPurpose.SIGNUP);

    res.status(201).json({
      ok: true,
      message: 'Verification code sent.',
      phone: input.phone,
      ...(exposeDevOtp ? { devOtp: otp } : {}),
    });
  }),
);

authRouter.post(
  '/resend-otp',
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        phone: phoneSchema,
        purpose: z.nativeEnum(OtpPurpose).default(OtpPurpose.SIGNUP),
      })
      .parse(req.body);

    const driver = await prisma.driver.findUnique({ where: { phone: body.phone } });
    if (!driver) {
      throw new HttpError(404, 'No account found for this phone number.');
    }

    const otp = await issueOtp(body.phone, body.purpose);
    res.json({
      ok: true,
      message: 'Verification code resent.',
      ...(exposeDevOtp ? { devOtp: otp } : {}),
    });
  }),
);

authRouter.post(
  '/verify',
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const input = verifySchema.parse(req.body);
    const driver = await prisma.driver.findUnique({ where: { phone: input.phone } });

    if (!driver) {
      throw new HttpError(404, 'No pending signup found for this phone number.');
    }

    await verifyLatestOtp(input.phone, OtpPurpose.SIGNUP, input.code);

    await prisma.driver.update({
      where: { id: driver.id },
      data: { isVerified: true },
    });

    if (!driver.isVerified) {
      recordAuditLog({
        actorType: 'DRIVER',
        actorId: driver.id,
        action: 'DRIVER_PHONE_VERIFIED',
        status: 'SUCCESS',
        targetType: 'DRIVER',
        targetId: driver.id,
        previousValues: { isVerified: false },
        newValues: { isVerified: true },
        details: `Driver ${driver.driverCode} verified phone OTP`,
        req,
      });
    }

    const token = signDriverToken(driver.id);
    const bootstrap = await buildDriverBootstrap(driver.id);

    res.json({
      token,
      ...bootstrap,
    });
  }),
);

authRouter.post(
  '/login',
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const input = loginSchema.parse(req.body);
    const driver = await prisma.driver.findUnique({ where: { phone: input.phone } });

    if (!driver) {
      recordAuditLog({
        actorType: 'DRIVER',
        action: 'DRIVER_LOGIN_FAILED',
        status: 'FAILURE',
        req,
        details: `Unknown phone +251${input.phone}`,
      });
      throw new HttpError(401, 'Invalid phone number or PIN.');
    }

    const pinOk = await bcrypt.compare(input.pin, driver.pinHash);
    if (!pinOk) {
      recordAuditLog({
        actorType: 'DRIVER',
        actorId: driver.id,
        action: 'DRIVER_LOGIN_FAILED',
        status: 'FAILURE',
        req,
        details: 'Invalid PIN',
      });
      throw new HttpError(401, 'Invalid phone number or PIN.');
    }

    if (driver.isSuspended) {
      recordAuditLog({
        actorType: 'DRIVER',
        actorId: driver.id,
        action: 'DRIVER_LOGIN_BLOCKED_SUSPENDED',
        status: 'FAILURE',
        req,
        details: driver.suspendedReason ?? 'Account suspended',
      });
      throw new HttpError(
        403,
        'Your driver account is suspended. Please contact TarifPay Operations.',
      );
    }

    if (!driver.isVerified) {
      const otp = await issueOtp(input.phone, OtpPurpose.SIGNUP);
      res.status(403).json({
        error: 'Phone number is not verified yet.',
        requiresVerification: true,
        phone: input.phone,
        ...(exposeDevOtp ? { devOtp: otp } : {}),
      });
      return;
    }

    const token = signDriverToken(driver.id);
    const bootstrap = await buildDriverBootstrap(driver.id);

    recordAuditLog({
      actorType: 'DRIVER',
      actorId: driver.id,
      action: 'DRIVER_LOGIN_SUCCESS',
      status: 'SUCCESS',
      req,
    });

    res.json({
      token,
      ...bootstrap,
    });
  }),
);

authRouter.post(
  '/forgot-pin',
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const { phone } = forgotPinSchema.parse(req.body);
    const driver = await prisma.driver.findUnique({ where: { phone } });
    if (!driver) {
      throw new HttpError(404, 'No driver account found with this phone number.');
    }

    const otp = await issueOtp(phone, OtpPurpose.PIN_RESET);
    res.json({
      ok: true,
      message: 'Reset code sent to your phone.',
      ...(exposeDevOtp ? { devOtp: otp } : {}),
    });
  }),
);

authRouter.post(
  '/reset-pin',
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const input = resetPinSchema.parse(req.body);
    const driver = await prisma.driver.findUnique({ where: { phone: input.phone } });
    if (!driver) {
      throw new HttpError(404, 'Driver account not found.');
    }

    await verifyLatestOtp(input.phone, OtpPurpose.PIN_RESET, input.code);
    const pinHash = await bcrypt.hash(input.newPin, 10);

    await prisma.driver.update({
      where: { id: driver.id },
      data: { pinHash },
    });

    recordAuditLog({
      actorType: 'DRIVER',
      actorId: driver.id,
      action: 'DRIVER_PIN_RESET',
      status: 'SUCCESS',
      req,
    });

    res.json({ ok: true, message: 'PIN updated successfully.' });
  }),
);
