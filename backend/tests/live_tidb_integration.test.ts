import 'dotenv/config';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type http from 'node:http';
import test, { after, before } from 'node:test';
import { AdminRole, CampaignStatus, OtpPurpose, Prisma } from '@prisma/client';
import bcrypt from 'bcryptjs';

// Set before loading backend modules so env.ts & otp.service allow devOtp fallback on synthetic phones
process.env.ALLOW_DEV_OTP = 'true';

/* eslint-disable @typescript-eslint/no-require-imports */
const { createApp } = require('../src/app') as typeof import('../src/app');
const { prisma } = require('../src/lib/prisma') as typeof import('../src/lib/prisma');
const {
  signAdminToken,
  signDriverToken,
} = require('../src/middleware/auth') as typeof import('../src/middleware/auth');
const { settlePaymentOrder } = require('../src/services/paymentSettlement.service') as typeof import('../src/services/paymentSettlement.service');
const {
  approveRefundRequest,
  completeRefundRequest,
  createRefundRequest,
} = require('../src/services/refund.service') as typeof import('../src/services/refund.service');
const {
  markWithdrawalGatewayTimeout,
  requestDriverWithdrawal,
  transitionWithdrawalStatus,
} = require('../src/services/withdrawal.service') as typeof import('../src/services/withdrawal.service');

const RUN_TAG = `T${Date.now().toString().slice(-6)}`;
const createdDriverIds: string[] = [];
const createdPassengerIds: string[] = [];
const createdAdminIds: string[] = [];
const createdCampaignIds: string[] = [];
const createdRefundRequestIds: string[] = [];
const createdOtpPhones: string[] = [];
let createdConfigId: string | null = null;
let priorConfigSnapshot: {
  id: string;
  isConfigured: boolean;
  commissionPercent: Prisma.Decimal;
  addispaySharePercent: Prisma.Decimal;
  tarifpaySharePercent: Prisma.Decimal;
  withdrawalsEnabled: boolean;
  minWithdrawalBirr: Prisma.Decimal;
  maxWithdrawalBirr: Prisma.Decimal;
  dailyWithdrawalLimitBirr: Prisma.Decimal;
  updatedById: string | null;
} | null = null;

let server: http.Server | null = null;
let baseUrl = '';

async function createTestDriver(balance: number, suffix: string) {
  const digits = `${Math.floor(100000 + Math.random() * 899999)}`;
  const phone = `999${digits.slice(0, 6)}`;
  const driverCode = `${RUN_TAG.slice(-4)}${suffix}`.slice(0, 10);
  const pinHash = await bcrypt.hash('123456', 4);
  const driver = await prisma.driver.create({
    data: {
      driverCode,
      fullName: `LiveTest Driver ${suffix}`,
      phone,
      pinHash,
      carModel: 'Minibus',
      plateNumber: `T${digits.slice(0, 5)}`,
      isVerified: true,
      isSuspended: false,
      balance: new Prisma.Decimal(balance.toFixed(2)),
      totalIncome: new Prisma.Decimal(balance.toFixed(2)),
      payoutAccountType: 'TELEBIRR',
      payoutAccountNumber: `0${phone}`,
      payoutAccountName: `LiveTest Driver ${suffix}`,
      payoutUpdatedAt: new Date(),
    },
  });
  createdDriverIds.push(driver.id);
  return driver;
}

async function createTestStaff(role: AdminRole, suffix: string) {
  const digits = `${Math.floor(100000 + Math.random() * 899999)}`;
  const phone = `+251999${digits}`;
  const passwordHash = await bcrypt.hash('TestPass123!', 4);
  const account = await prisma.adminAccount.create({
    data: {
      userType: 'STAFF',
      fullName: `LiveTest ${role} ${suffix}`,
      phone,
      email: null,
      passwordHash,
      role,
      isActive: true,
    },
  });
  createdAdminIds.push(account.id);
  return account;
}

before(async () => {
  await prisma.$connect();
  const existing = await prisma.commissionConfig.findFirst({
    orderBy: { updatedAt: 'desc' },
  });
  if (existing) {
    priorConfigSnapshot = {
      id: existing.id,
      isConfigured: existing.isConfigured,
      commissionPercent: existing.commissionPercent,
      addispaySharePercent: existing.addispaySharePercent,
      tarifpaySharePercent: existing.tarifpaySharePercent,
      withdrawalsEnabled: existing.withdrawalsEnabled,
      minWithdrawalBirr: existing.minWithdrawalBirr,
      maxWithdrawalBirr: existing.maxWithdrawalBirr,
      dailyWithdrawalLimitBirr: existing.dailyWithdrawalLimitBirr,
      updatedById: existing.updatedById,
    };
    await prisma.commissionConfig.update({
      where: { id: existing.id },
      data: {
        isConfigured: true,
        commissionPercent: new Prisma.Decimal('5.00'),
        addispaySharePercent: new Prisma.Decimal('40.00'),
        tarifpaySharePercent: new Prisma.Decimal('60.00'),
        withdrawalsEnabled: true,
        minWithdrawalBirr: new Prisma.Decimal('10.00'),
        maxWithdrawalBirr: new Prisma.Decimal('5000.00'),
        dailyWithdrawalLimitBirr: new Prisma.Decimal('10000.00'),
      },
    });
  } else {
    const created = await prisma.commissionConfig.create({
      data: {
        isConfigured: true,
        commissionPercent: new Prisma.Decimal('5.00'),
        addispaySharePercent: new Prisma.Decimal('40.00'),
        tarifpaySharePercent: new Prisma.Decimal('60.00'),
        withdrawalsEnabled: true,
        minWithdrawalBirr: new Prisma.Decimal('10.00'),
        maxWithdrawalBirr: new Prisma.Decimal('5000.00'),
        dailyWithdrawalLimitBirr: new Prisma.Decimal('10000.00'),
      },
    });
    createdConfigId = created.id;
  }

  const app = createApp();
  server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address();
  if (addr && typeof addr === 'object') {
    baseUrl = `http://127.0.0.1:${addr.port}`;
  }
});

after(async () => {
  try {
    if (server) {
      await new Promise<void>((resolve) => server!.close(() => resolve()));
    }

    if (createdCampaignIds.length > 0) {
      await prisma.campaignAuditLog.deleteMany({
        where: { campaignId: { in: createdCampaignIds } },
      });
      await prisma.campaignEntryEvent.deleteMany({
        where: { campaignId: { in: createdCampaignIds } },
      });
      await prisma.campaignEntry.deleteMany({
        where: { campaignId: { in: createdCampaignIds } },
      });
      await prisma.campaign.deleteMany({
        where: { id: { in: createdCampaignIds } },
      });
    }

    if (createdRefundRequestIds.length > 0) {
      await prisma.refundRequest.deleteMany({
        where: { id: { in: createdRefundRequestIds } },
      });
    }

    if (createdDriverIds.length > 0) {
      await prisma.transaction.deleteMany({
        where: { driverId: { in: createdDriverIds } },
      });
      await prisma.paymentOrder.deleteMany({
        where: { driverId: { in: createdDriverIds } },
      });
      await prisma.trip.deleteMany({
        where: { driverId: { in: createdDriverIds } },
      });
      await prisma.driver.deleteMany({
        where: { id: { in: createdDriverIds } },
      });
    }

    if (createdPassengerIds.length > 0) {
      await prisma.passenger.deleteMany({
        where: { id: { in: createdPassengerIds } },
      });
    }

    if (createdOtpPhones.length > 0) {
      await prisma.otpVerification.deleteMany({
        where: { phone: { in: createdOtpPhones } },
      });
    }

    if (createdAdminIds.length > 0) {
      await prisma.adminAccount.deleteMany({
        where: { id: { in: createdAdminIds } },
      });
    }

    if (priorConfigSnapshot) {
      await prisma.commissionConfig.update({
        where: { id: priorConfigSnapshot.id },
        data: {
          isConfigured: priorConfigSnapshot.isConfigured,
          commissionPercent: priorConfigSnapshot.commissionPercent,
          addispaySharePercent: priorConfigSnapshot.addispaySharePercent,
          tarifpaySharePercent: priorConfigSnapshot.tarifpaySharePercent,
          withdrawalsEnabled: priorConfigSnapshot.withdrawalsEnabled,
          minWithdrawalBirr: priorConfigSnapshot.minWithdrawalBirr,
          maxWithdrawalBirr: priorConfigSnapshot.maxWithdrawalBirr,
          dailyWithdrawalLimitBirr: priorConfigSnapshot.dailyWithdrawalLimitBirr,
          updatedById: priorConfigSnapshot.updatedById,
        },
      });
    } else if (createdConfigId) {
      await prisma.commissionConfig.deleteMany({
        where: { id: createdConfigId },
      });
    }
  } finally {
    await prisma.$disconnect();
  }
});

test('Live TiDB (Stage b): settlePaymentOrder snapshots Decimal commission split & credits driver net', async () => {
  const driver = await createTestDriver(0, 'SB1');
  const passenger = await prisma.passenger.create({
    data: {
      externalId: `web_999${RUN_TAG.slice(-6)}`,
      fullName: 'LiveTest Passenger',
      phone: `999${RUN_TAG.slice(-6)}`,
    },
  });
  createdPassengerIds.push(passenger.id);

  const trip = await prisma.trip.create({
    data: {
      driverId: driver.id,
      status: 'ACTIVE',
      seatCount: 5,
      seatsJson: '[false,false,false,false,false]',
    },
  });

  const merchOrderId = `TLIVE_${RUN_TAG}_01`;
  await prisma.paymentOrder.create({
    data: {
      merchOrderId,
      driverId: driver.id,
      tripId: trip.id,
      passengerId: passenger.id,
      seatNumber: 1,
      amount: new Prisma.Decimal('100.00'),
      status: 'PENDING',
    },
  });

  const res = await settlePaymentOrder(merchOrderId, `GW_${RUN_TAG}_01`);
  assert.equal(res.alreadyPaid, false);

  const [freshDriver, freshTrip, freshTx] = await Promise.all([
    prisma.driver.findUniqueOrThrow({ where: { id: driver.id } }),
    prisma.trip.findUniqueOrThrow({ where: { id: trip.id } }),
    prisma.transaction.findFirstOrThrow({
      where: { driverId: driver.id, type: 'FARE' },
    }),
  ]);

  assert.equal(Number(freshDriver.balance), 95);
  assert.equal(Number(freshDriver.totalIncome), 95);
  assert.equal(Number(freshTrip.totalPaid), 100);
  assert.equal(Number(freshTx.amount), 95);
  assert.equal(Number(freshTx.grossAmount), 100);
  assert.equal(Number(freshTx.commissionAmount), 5);
  assert.equal(Number(freshTx.addispayShareAmount), 2);
  assert.equal(Number(freshTx.tarifpayShareAmount), 3);
  assert.equal(Number(freshTx.commissionPercentApplied), 5);
  assert.equal(Number(freshTx.addispaySharePercentApplied), 40);
  assert.equal(Number(freshTx.tarifpaySharePercentApplied), 60);
});

test('Live TiDB (Stage c #1): Two simultaneous withdrawals cannot overdraw balance', async () => {
  const driver = await createTestDriver(1000, 'SC1');

  const [r1, r2] = await Promise.allSettled([
    requestDriverWithdrawal({
      driverId: driver.id,
      amount: 600,
      pin: '123456',
      idempotencyKey: `live-sim-1-${RUN_TAG}-${crypto.randomBytes(3).toString('hex')}`,
    }),
    requestDriverWithdrawal({
      driverId: driver.id,
      amount: 600,
      pin: '123456',
      idempotencyKey: `live-sim-2-${RUN_TAG}-${crypto.randomBytes(3).toString('hex')}`,
    }),
  ]);

  assert.equal([r1, r2].filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal([r1, r2].filter((r) => r.status === 'rejected').length, 1);

  const freshDriver = await prisma.driver.findUniqueOrThrow({
    where: { id: driver.id },
  });
  assert.equal(Number(freshDriver.balance), 400);
});

test('Live TiDB (Stage c #2): Repeated idempotencyKey (concurrent + replay) debits once', async () => {
  const driver = await createTestDriver(1000, 'SC2');
  const sharedKey = `live-idem-${RUN_TAG}-${crypto.randomBytes(3).toString('hex')}`;

  const [c1, c2] = await Promise.all([
    requestDriverWithdrawal({
      driverId: driver.id,
      amount: 250,
      pin: '123456',
      idempotencyKey: sharedKey,
    }),
    requestDriverWithdrawal({
      driverId: driver.id,
      amount: 250,
      pin: '123456',
      idempotencyKey: sharedKey,
    }),
  ]);
  const seq3 = await requestDriverWithdrawal({
    driverId: driver.id,
    amount: 250,
    pin: '123456',
    idempotencyKey: sharedKey,
  });

  assert.equal(c1.transaction.id, c2.transaction.id);
  assert.equal(c1.transaction.id, seq3.transaction.id);
  assert.equal(seq3.idempotentReplay, true);

  const txCount = await prisma.transaction.count({
    where: { idempotencyKey: sharedKey },
  });
  assert.equal(txCount, 1);

  const freshDriver = await prisma.driver.findUniqueOrThrow({
    where: { id: driver.id },
  });
  assert.equal(Number(freshDriver.balance), 750);
});

test('Live TiDB (Stage c #3): Payout timeout keeps PROCESSING without restoring; concurrent FAILED restores once', async () => {
  const driver = await createTestDriver(1000, 'SC3');
  const wd = await requestDriverWithdrawal({
    driverId: driver.id,
    amount: 300,
    pin: '123456',
    idempotencyKey: `live-to-${RUN_TAG}-${crypto.randomBytes(3).toString('hex')}`,
  });

  const timedOut = await markWithdrawalGatewayTimeout({
    transactionId: wd.transaction.id,
    timeoutNote: 'Gateway timeout 504 on live test',
  });
  assert.equal(timedOut.status, 'PROCESSING');
  assert.equal(timedOut.balanceRestoredAt, null);

  const midDriver = await prisma.driver.findUniqueOrThrow({
    where: { id: driver.id },
  });
  assert.equal(Number(midDriver.balance), 700);

  await assert.rejects(
    () =>
      transitionWithdrawalStatus({
        transactionId: wd.transaction.id,
        status: 'COMPLETED',
        reference: '',
      }),
    /reference/i,
  );

  const [f1, f2] = await Promise.allSettled([
    transitionWithdrawalStatus({
      transactionId: wd.transaction.id,
      status: 'FAILED',
      reason: 'Confirmed payout rejection',
    }),
    transitionWithdrawalStatus({
      transactionId: wd.transaction.id,
      status: 'FAILED',
      reason: 'Duplicate failure webhook',
    }),
  ]);
  assert.equal([f1, f2].filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal([f1, f2].filter((r) => r.status === 'rejected').length, 1);

  const restoredDriver = await prisma.driver.findUniqueOrThrow({
    where: { id: driver.id },
  });
  assert.equal(Number(restoredDriver.balance), 1000);
});

test('Live TiDB (Stage d #4 & #5): Double refund approval & refund after driver withdrew', async () => {
  const driver = await createTestDriver(0, 'SD1');
  const ops = await createTestStaff(AdminRole.OPERATIONS, 'D1');
  const finance1 = await createTestStaff(AdminRole.FINANCE, 'D2');
  const ceoReviewer = await createTestStaff(AdminRole.CEO, 'D3');

  const passenger = await prisma.passenger.create({
    data: {
      externalId: `web_988${RUN_TAG.slice(-6)}`,
      fullName: 'LiveTest Refund Passenger',
      phone: `988${RUN_TAG.slice(-6)}`,
    },
  });
  createdPassengerIds.push(passenger.id);

  const campaign = await prisma.campaign.create({
    data: {
      name: `LiveTest Campaign ${RUN_TAG}`,
      code: `L${RUN_TAG.slice(-5)}`,
      startDate: new Date('2020-01-01T00:00:00Z'),
      endDate: new Date(Date.now() + 86_400_000),
      status: CampaignStatus.ACTIVE,
      legalAuthorizationConfirmed: true,
      createdBy: ops.id,
    },
  });
  createdCampaignIds.push(campaign.id);

  const trip = await prisma.trip.create({
    data: {
      driverId: driver.id,
      status: 'ACTIVE',
      seatCount: 5,
      seatsJson: '[false,false,false,false,false]',
    },
  });

  const merchOrderId = `TLIVE_REF_${RUN_TAG}`;
  const order = await prisma.paymentOrder.create({
    data: {
      merchOrderId,
      driverId: driver.id,
      tripId: trip.id,
      passengerId: passenger.id,
      seatNumber: 2,
      amount: new Prisma.Decimal('100.00'),
      status: 'PENDING',
    },
  });

  await settlePaymentOrder(merchOrderId, `GW_REF_${RUN_TAG}`);

  // Driver withdraws 80 ETB before refund happens (leaving 15 ETB)
  await requestDriverWithdrawal({
    driverId: driver.id,
    amount: 80,
    pin: '123456',
    idempotencyKey: `live-pre-ref-wd-${RUN_TAG}`,
  });

  const refundReq = await createRefundRequest({
    merchOrderId,
    reason: 'Cancelled departure verified by operational officer',
    requestedById: ops.id,
  });
  createdRefundRequestIds.push(refundReq.id);

  // Self-approval blocked
  await assert.rejects(
    () =>
      approveRefundRequest({
        requestId: refundReq.id,
        reviewerId: ops.id,
      }),
    /cannot approve your own/i,
  );

  // Concurrent double approval blocked
  const [a1, a2] = await Promise.allSettled([
    approveRefundRequest({
      requestId: refundReq.id,
      reviewerId: finance1.id,
    }),
    approveRefundRequest({
      requestId: refundReq.id,
      reviewerId: ceoReviewer.id,
    }),
  ]);
  assert.equal([a1, a2].filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal([a1, a2].filter((r) => r.status === 'rejected').length, 1);

  const [freshDriver, freshReq, freshOrder, freshEntry, refundTx] =
    await Promise.all([
      prisma.driver.findUniqueOrThrow({ where: { id: driver.id } }),
      prisma.refundRequest.findUniqueOrThrow({ where: { id: refundReq.id } }),
      prisma.paymentOrder.findUniqueOrThrow({ where: { id: order.id } }),
      prisma.campaignEntry.findFirstOrThrow({
        where: { paymentOrderId: order.id },
      }),
      prisma.transaction.findFirstOrThrow({
        where: { driverId: driver.id, type: 'REFUND' },
      }),
    ]);

  assert.equal(Number(freshDriver.balance), -80);
  assert.equal(Number(freshReq.driverBalanceShortfall), 80);
  assert.equal(freshOrder.status, 'REFUNDED');
  assert.equal(freshEntry.status, 'INVALIDATED');
  assert.equal(Number(refundTx.amount), -95);
  assert.equal(Number(refundTx.commissionAmount), -5);

  // Negative balance blocks further withdrawals
  await assert.rejects(
    () =>
      requestDriverWithdrawal({
        driverId: driver.id,
        amount: 20,
        pin: '123456',
        idempotencyKey: `live-neg-wd-${RUN_TAG}`,
      }),
    /insufficient/i,
  );

  // Completion requires transferReference
  await assert.rejects(
    () =>
      completeRefundRequest({
        requestId: refundReq.id,
        completedById: finance1.id,
        transferReference: '12',
      }),
    /transfer reference/i,
  );

  const completed = await completeRefundRequest({
    requestId: refundReq.id,
    completedById: finance1.id,
    transferReference: `CBE-LIVE-${RUN_TAG}`,
  });
  assert.equal(completed.status, 'COMPLETED');
  assert.equal(completed.transferReference, `CBE-LIVE-${RUN_TAG}`);
});

test('Live TiDB (Stage a HTTP + RBAC): OTP login, role permissions (CEO/OPERATIONS/FINANCE), live isActive check, suspended driver block, and removed legacy refund endpoint', async () => {
  const ops = await createTestStaff(AdminRole.OPERATIONS, 'H1');
  const ceo = await createTestStaff(AdminRole.CEO, 'H2');
  const driver = await createTestDriver(100, 'SH1');

  const passengerPhone = `977${RUN_TAG.slice(-6)}`;
  const passenger = await prisma.passenger.create({
    data: {
      externalId: `web_${passengerPhone}`,
      fullName: 'LiveTest HTTP Passenger',
      phone: passengerPhone,
    },
  });
  createdPassengerIds.push(passenger.id);
  createdOtpPhones.push(`p:${passengerPhone}`, passenger.phone!);

  // 1. Passenger 2-step OTP login over HTTP
  const otpReqRes = await fetch(`${baseUrl}/api/v1/passenger/auth/request-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: `0${passengerPhone}` }),
  });
  assert.equal(otpReqRes.status, 200);
  const otpReqJson = (await otpReqRes.json()) as { devOtp?: string };
  assert.ok(otpReqJson.devOtp && /^\d{6}$/.test(otpReqJson.devOtp));

  const otpVerifyRes = await fetch(`${baseUrl}/api/v1/passenger/auth/verify-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      phone: `0${passengerPhone}`,
      code: otpReqJson.devOtp,
    }),
  });
  assert.equal(otpVerifyRes.status, 200);
  const otpVerifyJson = (await otpVerifyRes.json()) as { token?: string };
  assert.ok(otpVerifyJson.token);

  // 2. Operational Officer token is denied /audit-logs (403); CEO can view /audit-logs (200)
  const opsToken = signAdminToken(
    ops.phone,
    ops.role,
    ops.id,
    ops.phone,
  );
  const ceoToken = signAdminToken(
    ceo.phone,
    ceo.role,
    ceo.id,
    ceo.phone,
  );

  const [
    opsAuditRes,
    ceoAuditRes,
    ceoStaffRes,
    opsPassengersRes,
    opsOverviewRes,
    ceoOverviewRes,
  ] = await Promise.all([
    fetch(`${baseUrl}/api/v1/admin/audit-logs`, {
      headers: { Authorization: `Bearer ${opsToken}` },
    }),
    fetch(`${baseUrl}/api/v1/admin/audit-logs`, {
      headers: { Authorization: `Bearer ${ceoToken}` },
    }),
    fetch(`${baseUrl}/api/v1/admin/staff`, {
      headers: { Authorization: `Bearer ${ceoToken}` },
    }),
    fetch(
      `${baseUrl}/api/v1/admin/passengers?search=${encodeURIComponent('LiveTest HTTP Passenger')}`,
      { headers: { Authorization: `Bearer ${opsToken}` } },
    ),
    fetch(`${baseUrl}/api/v1/admin/overview`, {
      headers: { Authorization: `Bearer ${opsToken}` },
    }),
    fetch(`${baseUrl}/api/v1/admin/overview`, {
      headers: { Authorization: `Bearer ${ceoToken}` },
    }),
  ]);

  assert.equal(opsAuditRes.status, 403);
  assert.equal(ceoAuditRes.status, 200);
  assert.equal(ceoStaffRes.status, 403);
  assert.equal(opsPassengersRes.status, 200);
  assert.equal(opsOverviewRes.status, 200);
  assert.equal(ceoOverviewRes.status, 200);

  const opsOverviewJson = (await opsOverviewRes.json()) as {
    stats: { grossVolume?: number; totalCommission?: number };
  };
  const ceoOverviewJson = (await ceoOverviewRes.json()) as {
    stats: { grossVolume?: number };
  };
  assert.equal(opsOverviewJson.stats.grossVolume, undefined);
  assert.equal(opsOverviewJson.stats.totalCommission, undefined);
  assert.equal(typeof ceoOverviewJson.stats.grossVolume, 'number');

  const passengersPayload = (await opsPassengersRes.json()) as {
    passengers: Array<{ phone: string | null }>;
  };
  assert.ok(passengersPayload.passengers.length >= 1);
  assert.equal(passengersPayload.passengers[0].phone, passengerPhone);

  // 3. Deactivating staff in DB immediately rejects their still-valid JWT (403)
  await prisma.adminAccount.update({
    where: { id: ops.id },
    data: { isActive: false },
  });
  const deactivatedRes = await fetch(`${baseUrl}/api/v1/admin/me`, {
    headers: { Authorization: `Bearer ${opsToken}` },
  });
  assert.equal(deactivatedRes.status, 403);

  // 4. Legacy direct refund endpoint returns 404
  const legacyRefundRes = await fetch(
    `${baseUrl}/api/v1/admin/campaigns/orders/ANY_ORDER/refund`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ceoToken}`,
      },
      body: JSON.stringify({ reason: 'Direct refund attempt' }),
    },
  );
  assert.equal(legacyRefundRes.status, 404);

  // 5. Suspending driver blocks /driver/me
  const driverToken = signDriverToken(driver.id);
  await prisma.driver.update({
    where: { id: driver.id },
    data: { isSuspended: true, suspendedReason: 'Live integration test' },
  });
  const suspendedRes = await fetch(`${baseUrl}/api/v1/driver/me`, {
    headers: { Authorization: `Bearer ${driverToken}` },
  });
  assert.equal(suspendedRes.status, 403);

  // Extra safeguard: ensure OtpPurpose enum check compiled
  assert.equal(OtpPurpose.PAYOUT_ACCOUNT_CHANGE, 'PAYOUT_ACCOUNT_CHANGE');
});
