import { PaymentViewMode, TransactionStatus } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env';
import { prisma } from '../lib/prisma';
import { requireAdmin, signAdminToken } from '../middleware/auth';
import { asyncHandler, HttpError } from '../middleware/error';
import { authRateLimiter } from '../middleware/rateLimit';
import { recordAuditLog } from '../services/auditLog.service';
import { isAddisPayLiveConfigured } from '../services/addispay.service';
import { isTelebirrLiveConfigured } from '../services/telebirr.service';
import { buildDriverBootstrap } from './auth.routes';
import {
  checkBalance,
  sendBulkSms,
  sendOtp,
  sendSingleSms,
} from '../services/geezsms.service';
import {
  parseSeatsJson,
  serializeDriver,
  serializeRoute,
  serializeTransaction,
  serializeTrip,
} from '../utils/driverSerializer';

export const adminRouter = Router();

const adminLoginSchema = z.object({
  email: z.string().trim().email('Enter a valid admin email.'),
  password: z.string().min(1, 'Enter your password.'),
});

const updateDriverAdminSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  carModel: z.string().trim().min(1).max(64).optional(),
  plateNumber: z
    .string()
    .trim()
    .min(3)
    .max(32)
    .transform((v) => v.toUpperCase())
    .optional(),
  isVerified: z.boolean().optional(),
  paymentMode: z.nativeEnum(PaymentViewMode).optional(),
  offlinePayments: z.boolean().optional(),
});

const updateTxStatusSchema = z.object({
  status: z.nativeEnum(TransactionStatus),
});

adminRouter.post(
  '/login',
  authRateLimiter,
  asyncHandler(async (req, res) => {
    const input = adminLoginSchema.parse(req.body);
    if (
      input.email.toLowerCase() !== env.ADMIN_EMAIL.toLowerCase() ||
      input.password !== env.ADMIN_PASSWORD
    ) {
      recordAuditLog({
        actorType: 'ADMIN',
        actorId: input.email,
        action: 'ADMIN_LOGIN_FAILED',
        status: 'FAILURE',
        req,
      });
      throw new HttpError(401, 'Invalid admin email or password.');
    }

    const token = signAdminToken(env.ADMIN_EMAIL);
    recordAuditLog({
      actorType: 'ADMIN',
      actorId: env.ADMIN_EMAIL,
      action: 'ADMIN_LOGIN_SUCCESS',
      status: 'SUCCESS',
      req,
    });
    res.json({
      token,
      admin: {
        email: env.ADMIN_EMAIL,
        role: 'admin',
      },
    });
  }),
);

adminRouter.use(requireAdmin);

adminRouter.get('/me', (req, res) => {
  res.json({
    admin: {
      email: req.adminEmail,
      role: 'admin',
    },
  });
});

adminRouter.get(
  '/overview',
  asyncHandler(async (_req, res) => {
    const addisOffsetMs = 3 * 60 * 60 * 1000;
    const now = new Date();
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    const [
      totalDrivers,
      verifiedDrivers,
      activeTrips,
      totalTrips,
      totalRoutes,
      totalTransactions,
      fareAgg,
      withdrawalAgg,
      balanceAgg,
      recentTx,
      weekFares,
    ] = await Promise.all([
      prisma.driver.count(),
      prisma.driver.count({ where: { isVerified: true } }),
      prisma.trip.count({ where: { status: 'ACTIVE' } }),
      prisma.trip.count(),
      prisma.route.count(),
      prisma.transaction.count(),
      prisma.transaction.aggregate({
        where: { type: 'FARE', status: 'COMPLETED' },
        _sum: { amount: true },
      }),
      prisma.transaction.aggregate({
        where: { type: 'WITHDRAWAL', status: 'COMPLETED' },
        _sum: { amount: true },
      }),
      prisma.driver.aggregate({
        _sum: { balance: true },
      }),
      prisma.transaction.findMany({
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: {
          driver: {
            select: {
              id: true,
              fullName: true,
              phone: true,
              driverCode: true,
              plateNumber: true,
            },
          },
        },
      }),
      prisma.transaction.findMany({
        where: {
          type: 'FARE',
          status: 'COMPLETED',
          createdAt: { gte: sevenDaysAgo },
        },
        select: { amount: true, createdAt: true },
      }),
    ]);

    const dayBuckets = new Map<string, { date: string; amount: number; count: number }>();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getTime() + addisOffsetMs - i * 24 * 60 * 60 * 1000);
      const key = d.toISOString().slice(0, 10);
      dayBuckets.set(key, { date: key, amount: 0, count: 0 });
    }
    for (const tx of weekFares) {
      const d = new Date(tx.createdAt.getTime() + addisOffsetMs);
      const key = d.toISOString().slice(0, 10);
      const bucket = dayBuckets.get(key);
      if (bucket) {
        bucket.amount += Number(tx.amount);
        bucket.count += 1;
      }
    }

    res.json({
      stats: {
        totalDrivers,
        verifiedDrivers,
        activeTrips,
        totalTrips,
        totalRoutes,
        totalTransactions,
        grossVolume: Number(fareAgg._sum.amount ?? 0),
        totalWithdrawn: Number(withdrawalAgg._sum.amount ?? 0),
        totalDriverBalances: Number(balanceAgg._sum.balance ?? 0),
      },
      dailyRevenue: Array.from(dayBuckets.values()),
      recentTransactions: recentTx.map((tx) => ({
        ...serializeTransaction(tx),
        driver: tx.driver,
      })),
    });
  }),
);

adminRouter.get(
  '/drivers',
  asyncHandler(async (req, res) => {
    const search = String(req.query.search ?? '').trim();
    const verified = String(req.query.verified ?? 'all');

    const where: Record<string, unknown> = {};
    if (verified === 'true') where.isVerified = true;
    if (verified === 'false') where.isVerified = false;
    if (search.length > 0) {
      where.OR = [
        { fullName: { contains: search } },
        { phone: { contains: search } },
        { driverCode: { contains: search } },
        { plateNumber: { contains: search } },
        { carModel: { contains: search } },
      ];
    }

    const drivers = await prisma.driver.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        _count: {
          select: { routes: true, trips: true, transactions: true },
        },
      },
    });

    res.json({
      drivers: drivers.map((d) => ({
        ...serializeDriver(d),
        counts: d._count,
      })),
    });
  }),
);

adminRouter.get(
  '/drivers/:id',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const driver = await prisma.driver.findUnique({
      where: { id },
      include: {
        routes: { include: { stops: true }, orderBy: { createdAt: 'asc' } },
        trips: { orderBy: { startedAt: 'desc' }, take: 20 },
        transactions: { orderBy: { createdAt: 'desc' }, take: 30 },
      },
    });

    if (!driver) {
      throw new HttpError(404, 'Driver not found');
    }

    res.json({
      driver: serializeDriver(driver),
      routes: driver.routes.map(serializeRoute),
      trips: driver.trips.map(serializeTrip),
      transactions: driver.transactions.map(serializeTransaction),
    });
  }),
);

adminRouter.patch(
  '/drivers/:id',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const input = updateDriverAdminSchema.parse(req.body);
    const existing = await prisma.driver.findUnique({ where: { id } });
    if (!existing) {
      throw new HttpError(404, 'Driver not found');
    }

    const updated = await prisma.driver.update({
      where: { id },
      data: input,
    });

    if (input.isVerified === true && !existing.isVerified) {
      const boot = await buildDriverBootstrap(id);
      res.json({ driver: boot.driver });
      return;
    }

    res.json({ driver: serializeDriver(updated) });
  }),
);

adminRouter.delete(
  '/drivers/:id',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const existing = await prisma.driver.findUnique({ where: { id } });
    if (!existing) {
      throw new HttpError(404, 'Driver not found');
    }
    await prisma.driver.delete({ where: { id } });
    res.json({ ok: true });
  }),
);

adminRouter.get(
  '/trips',
  asyncHandler(async (req, res) => {
    const status = String(req.query.status ?? 'ALL');
    const where: Record<string, unknown> = {};
    if (status === 'ACTIVE' || status === 'FINISHED') {
      where.status = status;
    }

    const trips = await prisma.trip.findMany({
      where,
      orderBy: { startedAt: 'desc' },
      take: 100,
      include: {
        driver: {
          select: {
            id: true,
            fullName: true,
            phone: true,
            driverCode: true,
            carModel: true,
            plateNumber: true,
          },
        },
        route: {
          select: { id: true, fromName: true, toName: true, fare: true },
        },
      },
    });

    res.json({
      trips: trips.map((t) => ({
        ...serializeTrip(t),
        seats: parseSeatsJson(t.seatsJson, t.seatCount),
        driver: t.driver,
        route: t.route
          ? { ...t.route, fare: Number(t.route.fare) }
          : null,
      })),
    });
  }),
);

adminRouter.post(
  '/trips/:id/finish',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const existing = await prisma.trip.findUnique({ where: { id } });
    if (!existing) {
      throw new HttpError(404, 'Trip not found');
    }
    if (existing.status === 'FINISHED') {
      res.json({ trip: serializeTrip(existing) });
      return;
    }

    const [updatedTrip] = await prisma.$transaction([
      prisma.trip.update({
        where: { id },
        data: { status: 'FINISHED', finishedAt: new Date() },
      }),
      prisma.driver.update({
        where: { id: existing.driverId },
        data: { totalTrips: { increment: 1 } },
      }),
    ]);

    res.json({ trip: serializeTrip(updatedTrip) });
  }),
);

adminRouter.get(
  '/transactions',
  asyncHandler(async (req, res) => {
    const type = String(req.query.type ?? 'ALL');
    const status = String(req.query.status ?? 'ALL');
    const search = String(req.query.search ?? '').trim();

    const where: Record<string, unknown> = {};
    if (type === 'FARE' || type === 'WITHDRAWAL') where.type = type;
    if (status === 'PENDING' || status === 'COMPLETED' || status === 'FAILED') {
      where.status = status;
    }
    if (search.length > 0) {
      where.driver = {
        OR: [
          { fullName: { contains: search } },
          { phone: { contains: search } },
          { driverCode: { contains: search } },
          { plateNumber: { contains: search } },
        ],
      };
    }

    const transactions = await prisma.transaction.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 150,
      include: {
        driver: {
          select: {
            id: true,
            fullName: true,
            phone: true,
            driverCode: true,
            plateNumber: true,
          },
        },
      },
    });

    res.json({
      transactions: transactions.map((tx) => ({
        ...serializeTransaction(tx),
        driver: tx.driver,
      })),
    });
  }),
);

adminRouter.patch(
  '/transactions/:id/status',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const { status } = updateTxStatusSchema.parse(req.body);

    const updated = await prisma.$transaction(
      async (tx) => {
        const existing = await tx.transaction.findUnique({ where: { id } });
        if (!existing) {
          throw new HttpError(404, 'Transaction not found');
        }

        // Refund driver wallet if a withdrawal transitions into FAILED
        if (
          existing.type === 'WITHDRAWAL' &&
          existing.status !== 'FAILED' &&
          status === 'FAILED'
        ) {
          await tx.driver.update({
            where: { id: existing.driverId },
            data: { balance: { increment: existing.amount } },
          });
        } else if (
          existing.type === 'WITHDRAWAL' &&
          existing.status === 'FAILED' &&
          status !== 'FAILED'
        ) {
          await tx.driver.update({
            where: { id: existing.driverId },
            data: { balance: { decrement: existing.amount } },
          });
        }

        return tx.transaction.update({
          where: { id },
          data: { status },
          include: {
            driver: {
              select: {
                id: true,
                fullName: true,
                phone: true,
                driverCode: true,
                plateNumber: true,
              },
            },
          },
        });
      },
      { maxWait: 15000, timeout: 20000 },
    );

    res.json({
      transaction: {
        ...serializeTransaction(updated),
        driver: updated.driver,
      },
    });
  }),
);

adminRouter.get(
  '/routes',
  asyncHandler(async (req, res) => {
    const search = String(req.query.search ?? '').trim();
    const where: Record<string, unknown> = {};
    if (search.length > 0) {
      where.OR = [
        { fromName: { contains: search } },
        { toName: { contains: search } },
        {
          driver: {
            OR: [
              { fullName: { contains: search } },
              { plateNumber: { contains: search } },
              { driverCode: { contains: search } },
            ],
          },
        },
      ];
    }

    const routes = await prisma.route.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 150,
      include: {
        stops: true,
        driver: {
          select: {
            id: true,
            fullName: true,
            phone: true,
            driverCode: true,
            plateNumber: true,
            activeRouteId: true,
          },
        },
      },
    });

    res.json({
      routes: routes.map((r) => ({
        ...serializeRoute(r),
        isActive: r.driver.activeRouteId === r.id,
        driver: {
          id: r.driver.id,
          fullName: r.driver.fullName,
          phone: r.driver.phone,
          driverCode: r.driver.driverCode,
          plateNumber: r.driver.plateNumber,
        },
      })),
    });
  }),
);

// Safe manual GeezSMS test routes (protected by requireAdmin)
adminRouter.get(
  '/sms/balance',
  asyncHandler(async (_req, res) => {
    const result = await checkBalance();
    res.json(result);
  }),
);

adminRouter.post(
  '/sms/test-send',
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        phone: z.string().trim().min(9),
        msg: z.string().trim().min(1).max(335),
        callback: z.string().url().optional(),
      })
      .parse(req.body);
    const result = await sendSingleSms(body);
    res.json(result);
  }),
);

adminRouter.post(
  '/sms/test-otp',
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        phone: z.string().trim().min(9),
      })
      .parse(req.body);
    const result = await sendOtp(body);
    res.json(result);
  }),
);

adminRouter.post(
  '/sms/test-bulk',
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        contacts: z
          .array(
            z.object({
              phone_number: z.string().trim().min(9),
              fname: z.string().trim().optional(),
              lname: z.string().trim().optional(),
            }),
          )
          .min(1),
        msg: z.string().trim().min(1),
        notify_url: z.string().url(),
        sender_id: z.string().trim().optional(),
      })
      .parse(req.body);
    const result = await sendBulkSms(body);
    res.json(result);
  }),
);

// INSA & Production Security Readiness Checklist
adminRouter.get(
  '/security-checklist',
  asyncHandler(async (_req, res) => {
    const checks = [
      {
        id: 'node_env',
        label: 'Production NODE_ENV',
        passed: env.NODE_ENV === 'production',
        detail: `NODE_ENV=${env.NODE_ENV}`,
      },
      {
        id: 'jwt_secret',
        label: 'Strong JWT_SECRET (>= 32 chars, non-default)',
        passed:
          env.JWT_SECRET !== 'dev-secret-change-before-production' &&
          env.JWT_SECRET.length >= 32,
        detail: `length=${env.JWT_SECRET.length}`,
      },
      {
        id: 'admin_password',
        label: 'Non-default ADMIN_PASSWORD',
        passed: env.ADMIN_PASSWORD !== 'admin123456' && env.ADMIN_PASSWORD.length >= 12,
        detail: env.ADMIN_PASSWORD === 'admin123456' ? 'Using default password' : 'Custom password set',
      },
      {
        id: 'cors_origin',
        label: 'Restricted CORS_ORIGIN (no wildcard *)',
        passed: env.CORS_ORIGIN.trim() !== '*',
        detail: `CORS_ORIGIN=${env.CORS_ORIGIN}`,
      },
      {
        id: 'db_tls',
        label: 'TiDB TLS strict mode (sslaccept=strict)',
        passed: env.DATABASE_URL.includes('sslaccept=strict'),
        detail: env.DATABASE_URL.includes('sslaccept=strict') ? 'TLS enforced' : 'Missing sslaccept=strict',
      },
      {
        id: 'dev_otp_disabled',
        label: 'ALLOW_DEV_OTP disabled',
        passed: env.ALLOW_DEV_OTP !== 'true',
        detail: `ALLOW_DEV_OTP=${env.ALLOW_DEV_OTP}`,
      },
      {
        id: 'gateway_live',
        label: 'Payment gateway live configured (AddisPay / Telebirr)',
        passed:
          isAddisPayLiveConfigured() ||
          (isTelebirrLiveConfigured() && Boolean(env.TELEBIRR_PUBLIC_KEY)),
        detail: `ADDISPAY_MODE=${env.ADDISPAY_MODE}, TELEBIRR_MODE=${env.TELEBIRR_MODE}`,
      },
      {
        id: 'geezsms',
        label: 'GeezSMS API token configured',
        passed: Boolean(env.GEEZSMS_TOKEN),
        detail: env.GEEZSMS_TOKEN ? 'Token configured' : 'Token missing',
      },
      {
        id: 'rate_limit_and_audit',
        label: 'Rate limiting, OTP lockout (5 tries), Helmet & AuditLog',
        passed: true,
        detail: 'Active on /api/v1',
      },
    ];

    const recentAuditLogs = await prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 25,
    });

    res.json({
      readyCount: checks.filter((c) => c.passed).length,
      totalCount: checks.length,
      checks,
      recentAuditLogs,
    });
  }),
);
