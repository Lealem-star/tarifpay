import 'dotenv/config';
import assert from 'node:assert/strict';
import type http from 'node:http';
import test, { after, before } from 'node:test';
import { AdminRole, CampaignStatus, Prisma } from '@prisma/client';
import bcrypt from 'bcryptjs';

const { createApp } = require('../src/app') as typeof import('../src/app');
const { prisma } = require('../src/lib/prisma') as typeof import('../src/lib/prisma');
const {
  signAdminToken,
  signDriverToken,
  signPassengerToken,
} = require('../src/middleware/auth') as typeof import('../src/middleware/auth');

const TAG = `LH${Date.now().toString().slice(-6)}`;

const createdAdminIds: string[] = [];
const createdAdminActorKeys: string[] = [];
const createdDriverIds: string[] = [];
const createdDriverActorKeys: string[] = [];
const createdPassengerIds: string[] = [];
const createdCampaignIds: string[] = [];
const createdRefundIds: string[] = [];
const createdRouteIds: string[] = [];
const createdTxIds: string[] = [];
const createdAuditLogIds: string[] = [];

let server: http.Server | null = null;
let baseUrl = '';

before(async () => {
  await prisma.$connect();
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
      await prisma.campaignWinner.deleteMany({
        where: { campaignId: { in: createdCampaignIds } },
      });
      await prisma.campaignDraw.deleteMany({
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

    const auditOrConditions: Prisma.AuditLogWhereInput[] = [];
    if (createdAuditLogIds.length > 0) {
      auditOrConditions.push({ id: { in: createdAuditLogIds } });
    }
    const targetIds = [
      ...createdAdminIds,
      ...createdDriverIds,
      ...createdRouteIds,
      ...createdTxIds,
      ...createdRefundIds,
    ];
    if (targetIds.length > 0) {
      auditOrConditions.push({ targetId: { in: targetIds } });
    }
    const actorIds = [...createdAdminActorKeys, ...createdDriverActorKeys];
    if (actorIds.length > 0) {
      auditOrConditions.push({ actorId: { in: actorIds } });
    }
    if (auditOrConditions.length > 0) {
      await prisma.auditLog.deleteMany({ where: { OR: auditOrConditions } });
    }

    if (createdRefundIds.length > 0) {
      await prisma.refundRequest.deleteMany({
        where: { id: { in: createdRefundIds } },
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
      await prisma.route.deleteMany({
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

    if (createdAdminIds.length > 0) {
      await prisma.adminAccount.deleteMany({
        where: { id: { in: createdAdminIds } },
      });
    }
  } finally {
    await prisma.$disconnect();
  }
});

test('Live TiDB History E2E: all 7 history endpoints, self-service scoping, RBAC, masking & cleanup', async () => {
  const pwHash = await bcrypt.hash('LiveTestPass123!', 4);
  const randSuffix = () => `${Math.floor(100000 + Math.random() * 899999)}`;

  async function mkAdmin(role: AdminRole, tag: string) {
    const num = randSuffix();
    const phone = `+251998${num}`;
    const email = `lh_${TAG}_${tag}_${num}@tarifpay.test`;
    const row = await prisma.adminAccount.create({
      data: {
        userType: 'STAFF',
        fullName: `LiveHist ${tag}`,
        phone,
        email,
        passwordHash: pwHash,
        role,
        isActive: true,
      },
    });
    createdAdminIds.push(row.id);
    createdAdminActorKeys.push(phone, email);
    return row;
  }

  async function mkDriver(tag: string) {
    const num = randSuffix();
    const phone = `998${num}`;
    const driverCode = `${TAG.slice(-4)}${tag}${num.slice(0, 3)}`.slice(0, 10);
    const row = await prisma.driver.create({
      data: {
        driverCode,
        fullName: `LiveHist Driver ${tag}`,
        phone,
        pinHash: pwHash,
        carModel: 'Bus',
        seatCount: 24,
        plateNumber: `LH${num.slice(0, 5)}`,
        isVerified: true,
        isSuspended: false,
        balance: new Prisma.Decimal('1000.00'),
        totalIncome: new Prisma.Decimal('1000.00'),
        payoutAccountType: 'CBE',
        payoutAccountNumber: `1000112233${num.slice(0, 3)}`,
        payoutAccountName: `LiveHist Driver ${tag}`,
        payoutUpdatedAt: new Date(),
      },
    });
    createdDriverIds.push(row.id);
    createdDriverActorKeys.push(row.id, driverCode, phone);
    return row;
  }

  async function mkPassenger(tag: string) {
    const num = randSuffix();
    const row = await prisma.passenger.create({
      data: {
        externalId: `lh_pax_${TAG}_${tag}_${num}`,
        fullName: `LiveHist Passenger ${tag}`,
        phone: `997${num}`,
        totalSpent: new Prisma.Decimal('100.00'),
      },
    });
    createdPassengerIds.push(row.id);
    return row;
  }

  const [superAdmin, ceo, finance, ops1, ops2] = await Promise.all([
    mkAdmin('SUPER_ADMIN', 'SA'),
    mkAdmin('CEO', 'CEO'),
    mkAdmin('FINANCE', 'FIN'),
    mkAdmin('OPERATIONS', 'OPS1'),
    mkAdmin('OPERATIONS', 'OPS2'),
  ]);
  const [driver1, driver2] = await Promise.all([mkDriver('D1'), mkDriver('D2')]);
  const [pax1, pax2] = await Promise.all([mkPassenger('P1'), mkPassenger('P2')]);

  // Seed live TiDB Route, Trip, PaymentOrder, Withdrawal Tx, RefundRequests, Campaign & AuditLogs
  const route1 = await prisma.route.create({
    data: {
      driverId: driver1.id,
      fromName: `Origin_${TAG}`,
      toName: `Dest_${TAG}`,
      fare: new Prisma.Decimal('25.00'),
    },
  });
  const route2 = await prisma.route.create({
    data: {
      driverId: driver2.id,
      fromName: `OtherOrigin_${TAG}`,
      toName: `OtherDest_${TAG}`,
      fare: new Prisma.Decimal('35.00'),
    },
  });
  createdRouteIds.push(route1.id, route2.id);

  const trip1 = await prisma.trip.create({
    data: {
      driverId: driver1.id,
      routeId: route1.id,
      seatCount: 24,
      seatsJson: '[]',
    },
  });
  const trip2 = await prisma.trip.create({
    data: {
      driverId: driver2.id,
      routeId: route2.id,
      seatCount: 24,
      seatsJson: '[]',
    },
  });

  const order1 = await prisma.paymentOrder.create({
    data: {
      merchOrderId: `LH_ORD1_${TAG}`,
      driverId: driver1.id,
      tripId: trip1.id,
      passengerId: pax1.id,
      seatNumber: 1,
      amount: new Prisma.Decimal('101.00'),
      status: 'PAID',
    },
  });
  const order2 = await prisma.paymentOrder.create({
    data: {
      merchOrderId: `LH_ORD2_${TAG}`,
      driverId: driver2.id,
      tripId: trip2.id,
      passengerId: pax2.id,
      seatNumber: 2,
      amount: new Prisma.Decimal('202.00'),
      status: 'PAID',
    },
  });

  const wd1 = await prisma.transaction.create({
    data: {
      driverId: driver1.id,
      type: 'WITHDRAWAL',
      status: 'COMPLETED',
      amount: new Prisma.Decimal('300.00'),
      reference: `CBE-LIVE-${TAG}`,
      completedAt: new Date(),
    },
  });
  const wd2 = await prisma.transaction.create({
    data: {
      driverId: driver2.id,
      type: 'WITHDRAWAL',
      status: 'PENDING',
      amount: new Prisma.Decimal('200.00'),
    },
  });
  createdTxIds.push(wd1.id, wd2.id);

  const ref1 = await prisma.refundRequest.create({
    data: {
      merchOrderId: order1.merchOrderId,
      paymentOrderId: order1.id,
      driverId: driver1.id,
      passengerId: pax1.id,
      grossAmount: new Prisma.Decimal('101.00'),
      driverNetReversal: new Prisma.Decimal('100.00'),
      commissionReversal: new Prisma.Decimal('1.00'),
      addispayShareReversal: new Prisma.Decimal('0.00'),
      tarifpayShareReversal: new Prisma.Decimal('1.00'),
      reason: `Live test refund 1 ${TAG}`,
      status: 'COMPLETED',
      requestedById: ops1.id,
      reviewedById: finance.id,
      reviewedAt: new Date(),
      completedById: finance.id,
      completedAt: new Date(),
      transferReference: `MAN-${TAG}-1`,
    },
  });
  const ref2 = await prisma.refundRequest.create({
    data: {
      merchOrderId: order2.merchOrderId,
      paymentOrderId: order2.id,
      driverId: driver2.id,
      passengerId: pax2.id,
      grossAmount: new Prisma.Decimal('202.00'),
      driverNetReversal: new Prisma.Decimal('200.00'),
      commissionReversal: new Prisma.Decimal('2.00'),
      addispayShareReversal: new Prisma.Decimal('0.00'),
      tarifpayShareReversal: new Prisma.Decimal('2.00'),
      reason: `Live test refund 2 ${TAG}`,
      status: 'PENDING',
      requestedById: ops2.id,
    },
  });
  createdRefundIds.push(ref1.id, ref2.id);

  const camp = await prisma.campaign.create({
    data: {
      name: `LiveHist Campaign ${TAG}`,
      code: `LHC_${TAG}`.slice(0, 24),
      startDate: new Date('2026-01-01T00:00:00Z'),
      endDate: new Date('2026-02-01T00:00:00Z'),
      status: CampaignStatus.ACTIVE,
      createdBy: ops1.email ?? ops1.phone,
      approvedBy: ceo.email ?? ceo.phone,
      approvedAt: new Date(),
      approvalReference: `REF-${TAG}`,
    },
  });
  createdCampaignIds.push(camp.id);

  const moneyLog = await prisma.auditLog.create({
    data: {
      actorType: 'ADMIN',
      actorId: finance.phone,
      action: 'COMMISSION_CONFIG_UPDATED',
      status: 'SUCCESS',
      targetType: 'COMMISSION_CONFIG',
      targetId: `cfg_${TAG}`,
      previousValues: JSON.stringify({ commissionPercent: '1.00' }),
      newValues: JSON.stringify({ commissionPercent: '5.00', reason: `Live ${TAG}` }),
      details: `rate=1.00% -> rate=5.00% | reason=Live ${TAG}`,
    },
  });
  const sysLog = await prisma.auditLog.create({
    data: {
      actorType: 'ADMIN',
      actorId: superAdmin.phone,
      action: 'SYSTEM_SETTINGS_UPDATED',
      status: 'SUCCESS',
      targetType: 'SYSTEM_SETTING',
      targetId: 'default',
      previousValues: JSON.stringify({ maintenanceMode: false }),
      newValues: JSON.stringify({ maintenanceMode: true }),
      details: `maintenance=true ${TAG}`,
    },
  });
  createdAuditLogIds.push(moneyLog.id, sysLog.id);

  const mkToken = (a: typeof ceo) =>
    signAdminToken(a.email ?? a.phone, a.role, a.id, a.phone);

  const saToken = mkToken(superAdmin);
  const ceoToken = mkToken(ceo);
  const finToken = mkToken(finance);
  const ops1Token = mkToken(ops1);
  const drv1Token = signDriverToken(driver1.id);
  const pax1Token = signPassengerToken(pax1.id);

  // Check ALL 7 admin history endpoints + RBAC matrix against Live TiDB
  const matrix: Array<[string, string, string, number]> = [
    ['staff -> SUPER_ADMIN', '/api/v1/admin/history/staff', saToken, 200],
    ['staff -> CEO', '/api/v1/admin/history/staff', ceoToken, 200],
    ['staff -> FINANCE', '/api/v1/admin/history/staff', finToken, 403],
    ['staff -> OPERATIONS', '/api/v1/admin/history/staff', ops1Token, 403],
    ['money -> FINANCE', '/api/v1/admin/history/money-settings', finToken, 200],
    ['money -> CEO', '/api/v1/admin/history/money-settings', ceoToken, 200],
    ['money -> SUPER_ADMIN', '/api/v1/admin/history/money-settings', saToken, 403],
    ['money -> OPERATIONS', '/api/v1/admin/history/money-settings', ops1Token, 403],
    ['system -> SUPER_ADMIN', '/api/v1/admin/history/system-settings', saToken, 200],
    ['system -> CEO', '/api/v1/admin/history/system-settings', ceoToken, 200],
    ['system -> FINANCE', '/api/v1/admin/history/system-settings', finToken, 403],
    ['drivers -> OPERATIONS', '/api/v1/admin/history/drivers', ops1Token, 200],
    ['drivers -> CEO', '/api/v1/admin/history/drivers', ceoToken, 200],
    ['drivers -> SUPER_ADMIN', '/api/v1/admin/history/drivers', saToken, 403],
    ['drivers -> FINANCE', '/api/v1/admin/history/drivers', finToken, 403],
    ['routes -> OPERATIONS', '/api/v1/admin/history/routes', ops1Token, 200],
    ['routes -> CEO', '/api/v1/admin/history/routes', ceoToken, 200],
    ['routes -> SUPER_ADMIN', '/api/v1/admin/history/routes', saToken, 403],
    ['campaigns -> OPERATIONS', '/api/v1/admin/history/campaigns', ops1Token, 200],
    ['campaigns -> CEO', '/api/v1/admin/history/campaigns', ceoToken, 200],
    ['campaigns -> FINANCE', '/api/v1/admin/history/campaigns', finToken, 403],
    ['withdrawals -> FINANCE', '/api/v1/admin/history/withdrawals', finToken, 200],
    ['withdrawals -> CEO', '/api/v1/admin/history/withdrawals', ceoToken, 200],
    ['withdrawals -> OPERATIONS', '/api/v1/admin/history/withdrawals', ops1Token, 403],
    ['refunds -> FINANCE', '/api/v1/admin/history/refunds', finToken, 200],
    ['refunds -> CEO', '/api/v1/admin/history/refunds', ceoToken, 200],
    ['refunds -> OPERATIONS', '/api/v1/admin/history/refunds', ops1Token, 200],
    ['refunds -> SUPER_ADMIN', '/api/v1/admin/history/refunds', saToken, 403],
  ];

  for (const [label, path, token, expected] of matrix) {
    const res = await fetch(`${baseUrl}${path}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(res.status, expected, `${label} failed`);
  }

  // Verify System Admin gets zero money rows from /admin/audit-logs on Live TiDB
  const saAuditBody = (await (
    await fetch(`${baseUrl}/api/v1/admin/audit-logs?search=${encodeURIComponent(TAG)}`, {
      headers: { Authorization: `Bearer ${saToken}` },
    })
  ).json()) as { items: Array<{ action: string }> };
  assert.ok(saAuditBody.items.some((i) => i.action === 'SYSTEM_SETTINGS_UPDATED'));
  assert.ok(!saAuditBody.items.some((i) => i.action === 'COMMISSION_CONFIG_UPDATED'));

  // Verify Operations sees ONLY ops1's submitted refund (ref1), NEVER ops2's (ref2)
  const opsRefBody = (await (
    await fetch(`${baseUrl}/api/v1/admin/history/refunds?search=${encodeURIComponent(TAG)}`, {
      headers: { Authorization: `Bearer ${ops1Token}` },
    })
  ).json()) as { refunds: Array<{ merchOrderId: string }> };
  assert.equal(opsRefBody.refunds.length, 1);
  assert.equal(opsRefBody.refunds[0].merchOrderId, order1.merchOrderId);

  // Verify Driver self-service isolation on Live TiDB (/driver/history, /routes/history, /wallet/history)
  for (const [ep, key, forbiddenText] of [
    ['/api/v1/driver/history', 'lifecycle', driver2.driverCode],
    ['/api/v1/routes/history', 'routes', `OtherOrigin_${TAG}`],
    ['/api/v1/wallet/history', 'withdrawals', driver2.driverCode],
  ] as const) {
    const res = await fetch(`${baseUrl}${ep}?driverId=${driver2.id}`, {
      headers: { Authorization: `Bearer ${drv1Token}` },
    });
    assert.equal(res.status, 200, `${ep} failed`);
    const json = (await res.json()) as Record<string, unknown>;
    assert.ok(Array.isArray(json[key]) && (json[key] as unknown[]).length >= 1);
    assert.ok(
      !JSON.stringify(json).includes(forbiddenText),
      `${ep} leaked other driver data`,
    );
  }

  // Verify Passenger self-service refund history on Live TiDB (/passenger/refund-history)
  const paxRefRes = await fetch(`${baseUrl}/api/v1/passenger/refund-history`, {
    headers: { Authorization: `Bearer ${pax1Token}` },
  });
  assert.equal(paxRefRes.status, 200);
  const paxRefBody = (await paxRefRes.json()) as {
    refunds: Array<{ merchOrderId: string }>;
  };
  assert.equal(paxRefBody.refunds.length, 1);
  assert.equal(paxRefBody.refunds[0].merchOrderId, order1.merchOrderId);
  assert.ok(!JSON.stringify(paxRefBody).includes(order2.merchOrderId));
});
