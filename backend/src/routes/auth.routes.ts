import bcrypt from 'bcryptjs';
import { OtpPurpose } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env';
import { prisma } from '../lib/prisma';
import { signDriverToken } from '../middleware/auth';
import { asyncHandler, HttpError } from '../middleware/error';
import { authRateLimiter } from '../middleware/rateLimit';
import { recordAuditLog } from '../services/auditLog.service';
import {
  isGeezSmsConfigured,
  sendSingleSms,
} from '../services/geezsms.service';
import {
  createEmptySeatsJson,
  getSeatCountForCarModel,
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
  carModel: z.string().trim().min(1, 'Select your car model.').max(64),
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

const exposeDevOtp =
  env.ALLOW_DEV_OTP === 'true' ||
  (env.NODE_ENV !== 'production' && !isGeezSmsConfigured());

async function issueOtp(phone: string, purpose: OtpPurpose): Promise<string> {
  const code = String(Math.floor(100000 + Math.random() * 900000));
  const codeHash = await bcrypt.hash(code, 8);
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

  await prisma.otpVerification.create({
    data: {
      phone,
      codeHash,
      purpose,
      expiresAt,
    },
  });

  if (isGeezSmsConfigured()) {
    const msg =
      purpose === OtpPurpose.PIN_RESET
        ? `Your TarifPay PIN reset code is: ${code}. It expires in 5 minutes.`
        : `Your TarifPay verification code is: ${code}. It expires in 5 minutes.`;
    try {
      await sendSingleSms({ phone, msg });
    } catch (err) {
      if (env.ALLOW_DEV_OTP !== 'true') {
        throw err;
      }
      console.warn(
        `[OTP:${purpose}] GeezSMS failed, falling back to devOtp for +251${phone}:`,
        err instanceof Error ? err.message : err,
      );
    }
  } else if (env.NODE_ENV !== 'production') {
    console.log(`[OTP:${purpose}] +251${phone} -> ${code}`);
  }
  return code;
}

async function verifyLatestOtp(phone: string, purpose: OtpPurpose, code: string) {
  const record = await prisma.otpVerification.findFirst({
    where: {
      phone,
      purpose,
      consumedAt: null,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: 'desc' },
  });

  if (!record) {
    throw new HttpError(400, 'Verification code expired or not found.');
  }

  if (record.attempts >= 5) {
    await prisma.otpVerification.update({
      where: { id: record.id },
      data: { consumedAt: new Date() },
    });
    throw new HttpError(429, 'Too many invalid OTP attempts. Request a new code.');
  }

  const valid = await bcrypt.compare(code, record.codeHash);
  if (!valid) {
    const nextAttempts = record.attempts + 1;
    await prisma.otpVerification.update({
      where: { id: record.id },
      data: {
        attempts: nextAttempts,
        ...(nextAttempts >= 5 ? { consumedAt: new Date() } : {}),
      },
    });
    throw new HttpError(
      400,
      nextAttempts >= 5
        ? 'Too many invalid OTP attempts. Request a new code.'
        : 'Invalid verification code.',
    );
  }

  await prisma.otpVerification.update({
    where: { id: record.id },
    data: { consumedAt: new Date() },
  });
}

export async function buildDriverBootstrap(driverId: string) {
  const driver = await prisma.driver.findUnique({ where: { id: driverId } });
  if (!driver) {
    throw new HttpError(404, 'Driver not found');
  }

  let routes = await prisma.route.findMany({
    where: { driverId },
    include: { stops: true },
    orderBy: { createdAt: 'asc' },
  });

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

  let activeTrip = await prisma.trip.findFirst({
    where: { driverId, status: 'ACTIVE' },
    orderBy: { startedAt: 'desc' },
  });

  if (!activeTrip && driver.totalTrips === 0) {
    const seatCount = getSeatCountForCarModel(driver.carModel);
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

  const transactions = await prisma.transaction.findMany({
    where: { driverId },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });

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

    if (existing) {
      await prisma.driver.update({
        where: { id: existing.id },
        data: {
          fullName: input.fullName,
          pinHash,
          carModel: input.carModel,
          plateNumber: input.plateNumber,
          agentCode: input.agentCode,
        },
      });
    } else {
      const driverCode = await generateUniqueDriverCode();
      await prisma.driver.create({
        data: {
          driverCode,
          fullName: input.fullName,
          phone: input.phone,
          pinHash,
          carModel: input.carModel,
          plateNumber: input.plateNumber,
          agentCode: input.agentCode,
          isVerified: false,
        },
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
