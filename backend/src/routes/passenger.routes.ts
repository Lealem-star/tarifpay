import { OtpPurpose, UserType } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requirePassenger, signPassengerToken } from '../middleware/auth';
import { asyncHandler, HttpError } from '../middleware/error';
import { authRateLimiter } from '../middleware/rateLimit';
import { recordAuditLog } from '../services/auditLog.service';
import {
  assertLivePaymentsCommissionConfigured,
  calculateOrderTotalFromFare,
  getCommissionConfigRecord,
} from '../services/commission.service';
import { emitDriverEvent } from '../services/driverEvents.service';
import { getRefundsHistory } from '../services/history.service';
import {
  exposeDevOtp,
  issueOtp,
  verifyLatestOtp,
} from '../services/otp.service';
import {
  getSeatCountForCarModel,
  normalizePhone,
  parseSeatsJson,
  serializeDriver,
  serializeRoute,
  serializeTransaction,
  serializeTrip,
} from '../utils/driverSerializer';

export const passengerRouter = Router();

const passengerPhoneSchema = z
  .string()
  .transform(normalizePhone)
  .refine((v) => /^[97]\d{8}$/.test(v), {
    message: 'Enter a valid phone number: 9 digits starting with 9 or 7.',
  });

const passengerRequestOtpSchema = z.object({
  phone: passengerPhoneSchema,
});

const passengerVerifyOtpSchema = z.object({
  phone: passengerPhoneSchema,
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit verification code.'),
});

const deleteAccountRequestSchema = z.object({
  phone: passengerPhoneSchema,
  reason: z.string().trim().max(500).optional(),
});

function cleanDriverCode(raw: string): string {
  return raw.trim().replace(/^(?:TP|LK)-/i, '').replace(/\s+/g, '');
}

const passengerPaySchema = z.object({
  driverCode: z.string().trim().min(4),
  seatNumber: z.coerce.number().int().min(1).max(60).optional(),
  amount: z.coerce.number().positive('Enter an amount above 0.').optional(),
  stopId: z.string().trim().optional(),
  reference: z.string().trim().max(64).optional(),
});

const nextStopSchema = z.object({
  driverCode: z.string().trim().min(4),
  seatNumber: z.coerce.number().int().min(1).max(40).optional(),
});

/**
 * Step 1 of OTP login for passengers who want to access trip history / entries.
 */
passengerRouter.post(
  '/auth/request-otp',
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const input = passengerRequestOtpSchema.parse(req.body);
    const webOpenId = `web_${input.phone}`;

    const passenger = await prisma.passenger.findFirst({
      where: {
        OR: [{ phone: input.phone }, { externalId: webOpenId }],
      },
      select: { id: true },
    });

    if (!passenger) {
      throw new HttpError(
        404,
        'No passenger account found for this phone number. Scan a driver QR and pay a fare to register automatically.',
      );
    }

    const storagePhone = `p:${input.phone}`;
    const otp = await issueOtp(
      input.phone,
      OtpPurpose.PASSENGER_LOGIN,
      storagePhone,
    );

    recordAuditLog({
      actorType: 'PASSENGER',
      actorId: passenger.id,
      action: 'PASSENGER_HISTORY_OTP_REQUESTED',
      status: 'SUCCESS',
      req,
    });

    res.json({
      ok: true,
      phone: input.phone,
      message: 'Verification code sent to your phone.',
      ...(exposeDevOtp ? { devOtp: otp } : {}),
    });
  }),
);

/**
 * Step 2 of OTP login: verifies the 6-digit SMS code and issues a passenger JWT.
 */
passengerRouter.post(
  '/auth/verify-otp',
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const input = passengerVerifyOtpSchema.parse(req.body);
    const webOpenId = `web_${input.phone}`;

    const passenger = await prisma.passenger.findFirst({
      where: {
        OR: [{ phone: input.phone }, { externalId: webOpenId }],
      },
    });

    if (!passenger) {
      throw new HttpError(404, 'Passenger account not found.');
    }

    await verifyLatestOtp(
      `p:${input.phone}`,
      OtpPurpose.PASSENGER_LOGIN,
      input.code,
    );

    const token = signPassengerToken(passenger.id);

    recordAuditLog({
      actorType: 'PASSENGER',
      actorId: passenger.id,
      action: 'PASSENGER_OTP_LOGIN',
      status: 'SUCCESS',
      req,
    });

    res.json({
      token,
      passenger: {
        id: passenger.id,
        userType: UserType.PASSENGER,
        fullName: passenger.fullName,
        phone: passenger.phone,
        coinsBalance: passenger.coinsBalance,
        lifetimeCoins: passenger.lifetimeCoins,
        totalTrips: passenger.totalTrips,
        totalSpent: Number(passenger.totalSpent),
      },
    });
  }),
);

/**
 * Public account deletion & data erasure request by registered phone number.
 */
passengerRouter.post(
  '/delete-account-request',
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const input = deleteAccountRequestSchema.parse(req.body);
    const [driver, passenger] = await Promise.all([
      prisma.driver.findUnique({
        where: { phone: input.phone },
        select: { id: true },
      }),
      prisma.passenger.findFirst({
        where: {
          OR: [{ phone: input.phone }, { externalId: `web_${input.phone}` }],
        },
        select: { id: true },
      }),
    ]);

    const roles: string[] = [];
    if (driver) roles.push('DRIVER');
    if (passenger) roles.push('PASSENGER');
    const roleLabel = roles.length > 0 ? roles.join('+') : 'UNMATCHED';
    const reasonText = input.reason ? ` | reason=${input.reason}` : '';

    await recordAuditLog({
      actorType: driver && !passenger ? 'DRIVER' : 'PASSENGER',
      actorId: driver?.id ?? passenger?.id ?? `+251${input.phone}`,
      action: 'ACCOUNT_DELETION_REQUEST',
      status: 'SUCCESS',
      req,
      details: `phone=+251${input.phone} | roles=${roleLabel}${reasonText}`.slice(
        0,
        495,
      ),
    });

    res.json({
      ok: true,
      message:
        'Your account deletion request has been recorded. Profiles are deleted or anonymized within 30 business days.',
    });
  }),
);

/**
 * Lookup driver, active route, and live seat occupancy for the Passenger Web App.
 */
passengerRouter.get(
  '/driver/:code',
  asyncHandler(async (req, res) => {
    const driverCode = cleanDriverCode(String(req.params.code));
    const driver = await prisma.driver.findUnique({
      where: { driverCode },
      select: {
        id: true,
        driverCode: true,
        fullName: true,
        carModel: true,
        seatCount: true,
        plateNumber: true,
        paymentMode: true,
        isVerified: true,
        activeRouteId: true,
      },
    });

    if (!driver || !driver.isVerified) {
      throw new HttpError(404, 'Driver not found or not verified.');
    }

    const [activeRoute, activeTrip, commissionConfig] = await Promise.all([
      driver.activeRouteId
        ? prisma.route.findFirst({
            where: { id: driver.activeRouteId, driverId: driver.id },
            include: { stops: true },
          })
        : prisma.route.findFirst({
            where: { driverId: driver.id },
            include: { stops: true },
            orderBy: { createdAt: 'asc' },
          }),
      prisma.trip.findFirst({
        where: { driverId: driver.id, status: 'ACTIVE' },
        orderBy: { startedAt: 'desc' },
      }),
      getCommissionConfigRecord(),
    ]);

    const resolvedRoute =
      activeRoute ??
      (driver.activeRouteId
        ? await prisma.route.findFirst({
            where: { driverId: driver.id },
            include: { stops: true },
            orderBy: { createdAt: 'asc' },
          })
        : null);

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      driver: {
        driverCode: driver.driverCode,
        fullName: driver.fullName,
        carModel: driver.carModel,
        plateNumber: driver.plateNumber,
        paymentMode: driver.paymentMode,
        seatCount:
          activeTrip?.seatCount ??
          getSeatCountForCarModel(driver.carModel, driver.seatCount),
      },
      activeRoute: resolvedRoute ? serializeRoute(resolvedRoute) : null,
      activeTrip: activeTrip ? serializeTrip(activeTrip) : null,
      commissionPercent:
        commissionConfig && commissionConfig.isConfigured
          ? Number(commissionConfig.commissionPercent)
          : 0,
    });
  }),
);

/**
 * Records a passenger fare payment initiated via QR scan/seat selection.
 */
passengerRouter.post(
  '/pay',
  asyncHandler(async (req, res) => {
    const input = passengerPaySchema.parse(req.body);
    const driverCode = cleanDriverCode(input.driverCode);

    await assertLivePaymentsCommissionConfigured();

    const result = await prisma.$transaction(
      async (tx) => {
        const driver = await tx.driver.findUnique({
          where: { driverCode },
        });
        if (!driver || !driver.isVerified || driver.isSuspended) {
          throw new HttpError(404, 'Driver not found or not verified.');
        }

        const active = await tx.trip.findFirst({
          where: { driverId: driver.id, status: 'ACTIVE' },
          orderBy: { startedAt: 'desc' },
        });
        if (!active) {
          throw new HttpError(400, 'Driver has no active trip right now.');
        }

        const seats = parseSeatsJson(active.seatsJson, active.seatCount);

        if (input.seatNumber !== undefined) {
          if (input.seatNumber > active.seatCount) {
            throw new HttpError(
              400,
              `Seat ${input.seatNumber} is not valid for ${driver.carModel} (${active.seatCount} seats).`,
            );
          }
          const idx = input.seatNumber - 1;
          if (seats[idx]) {
            throw new HttpError(409, `Seat ${input.seatNumber} is already paid.`);
          }
          seats[idx] = true;
        } else if (driver.paymentMode === 'ADVANCED') {
          throw new HttpError(400, 'Please select a seat number.');
        }

        let fareAmount = input.amount;
        if (fareAmount === undefined) {
          const routeId = active.routeId ?? driver.activeRouteId;
          const route = routeId
            ? await tx.route.findUnique({
                where: { id: routeId },
                include: { stops: true },
              })
            : null;
          if (input.stopId && route) {
            const stop = route.stops.find((s) => s.id === input.stopId);
            if (!stop) {
              throw new HttpError(404, 'Selected stop not found.');
            }
            fareAmount = Number(stop.fare);
          } else {
            fareAmount = route ? Number(route.fare) : 50;
          }
        }

        const commissionConfig = await getCommissionConfigRecord(tx);
        const breakdown = calculateOrderTotalFromFare(
          fareAmount,
          commissionConfig,
        );

        const [updatedTrip, transaction, updatedDriver] = await Promise.all([
          tx.trip.update({
            where: { id: active.id },
            data: {
              seatsJson: JSON.stringify(seats),
              totalPaid: { increment: breakdown.grossAmount },
              ridersCount: { increment: 1 },
            },
          }),
          tx.transaction.create({
            data: {
              driverId: driver.id,
              tripId: active.id,
              type: 'FARE',
              status: 'COMPLETED',
              amount: breakdown.driverNet,
              grossAmount: breakdown.grossAmount,
              commissionAmount: breakdown.commissionAmount,
              addispayShareAmount: breakdown.addispayShareAmount,
              tarifpayShareAmount: breakdown.tarifpayShareAmount,
              commissionPercentApplied: breakdown.commissionPercentApplied,
              addispaySharePercentApplied: breakdown.addispaySharePercentApplied,
              tarifpaySharePercentApplied: breakdown.tarifpaySharePercentApplied,
              seatNumber: input.seatNumber ?? null,
              reference: input.reference ?? null,
            },
          }),
          tx.driver.update({
            where: { id: driver.id },
            data: {
              balance: { increment: breakdown.driverNet },
              totalIncome: { increment: breakdown.driverNet },
              totalPassengers: { increment: 1 },
            },
          }),
        ]);

        return {
          updatedTrip,
          transaction,
          updatedDriver,
          fareAmount: Number(breakdown.driverNet),
        };
      },
      { maxWait: 15000, timeout: 20000 },
    );

    const serializedTrip = serializeTrip(result.updatedTrip);
    const serializedTx = serializeTransaction(result.transaction);
    const serializedDriver = serializeDriver(result.updatedDriver);

    emitDriverEvent(result.updatedDriver.id, 'fare_paid', {
      amount: result.fareAmount,
      seatNumber: input.seatNumber ?? null,
      driver: serializedDriver,
      activeTrip: serializedTrip,
      transaction: serializedTx,
    });

    res.status(201).json({
      ok: true,
      activeTrip: serializedTrip,
      transaction: serializedTx,
      coinsEarned: 0,
    });
  }),
);

/**
 * Passenger next-stop request ("ጫፍ ወራጅ አለ") from Passenger Web App.
 */
passengerRouter.post(
  '/next-stop',
  asyncHandler(async (req, res) => {
    const input = nextStopSchema.parse(req.body);
    const driverCode = cleanDriverCode(input.driverCode);

    const driver = await prisma.driver.findUnique({ where: { driverCode } });
    if (!driver) {
      throw new HttpError(404, 'Driver not found.');
    }

    const active = await prisma.trip.findFirst({
      where: { driverId: driver.id, status: 'ACTIVE' },
      orderBy: { startedAt: 'desc' },
    });
    if (!active) {
      throw new HttpError(400, 'No active trip.');
    }

    const now = new Date();
    await prisma.trip.update({
      where: { id: active.id },
      data: {
        lastNextStopSeat: input.seatNumber ?? null,
        lastNextStopAt: now,
      },
    });

    emitDriverEvent(driver.id, 'next_stop', {
      announcement: 'ጫፍ ወራጅ አለ',
      seatNumber: input.seatNumber ?? null,
      timestamp: now.toISOString(),
    });

    res.json({
      ok: true,
      announcement: 'ጫፍ ወራጅ አለ',
      voiceEnabled: driver.nextStopEnabled,
      seatNumber: input.seatNumber ?? null,
    });
  }),
);

/**
 * Authenticated passenger profile, travel history, and TarifPay coin activity.
 */
passengerRouter.get(
  '/me',
  requirePassenger,
  asyncHandler(async (req, res) => {
    const passenger = await prisma.passenger.findUnique({
      where: { id: req.passengerId! },
      include: {
        transactions: {
          orderBy: { createdAt: 'desc' },
          take: 50,
          include: {
            driver: {
              select: {
                fullName: true,
                driverCode: true,
                carModel: true,
                plateNumber: true,
              },
            },
            trip: {
              select: {
                route: {
                  select: { fromName: true, toName: true },
                },
              },
            },
          },
        },
      },
    });

    if (!passenger) {
      throw new HttpError(404, 'Passenger not found.');
    }

    const totalSpent = Number(passenger.totalSpent);
    const avgCost =
      passenger.totalTrips > 0 ? totalSpent / passenger.totalTrips : 0;

    res.json({
      passenger: {
        id: passenger.id,
        fullName: passenger.fullName,
        phone: passenger.phone,
        coinsBalance: passenger.coinsBalance,
        lifetimeCoins: passenger.lifetimeCoins,
        totalTrips: passenger.totalTrips,
        totalSpent,
        avgCost,
      },
      travels: passenger.transactions.map((tx) => ({
        id: tx.id,
        amount: Number(tx.amount),
        seatNumber: tx.seatNumber,
        coinsEarned: tx.coinsEarned,
        createdAt: tx.createdAt.toISOString(),
        driver: tx.driver,
        route: tx.trip?.route ?? null,
      })),
    });
  }),
);

passengerRouter.patch(
  '/me',
  requirePassenger,
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        fullName: z.string().trim().min(2).max(120),
      })
      .parse(req.body);

    const updated = await prisma.passenger.update({
      where: { id: req.passengerId! },
      data: { fullName: body.fullName },
    });

    res.json({
      passenger: {
        id: updated.id,
        fullName: updated.fullName,
        phone: updated.phone,
        coinsBalance: updated.coinsBalance,
        lifetimeCoins: updated.lifetimeCoins,
        totalTrips: updated.totalTrips,
        totalSpent: Number(updated.totalSpent),
      },
    });
  }),
);

passengerRouter.get(
  '/refund-history',
  requirePassenger,
  asyncHandler(async (req, res) => {
    const result = await getRefundsHistory({
      passengerId: req.passengerId!,
      status: req.query.status ? String(req.query.status) : undefined,
      search: req.query.search ? String(req.query.search) : undefined,
      date: req.query.date ? String(req.query.date) : undefined,
      from: req.query.from ? String(req.query.from) : undefined,
      to: req.query.to ? String(req.query.to) : undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : 15,
    });
    res.json(result);
  }),
);
