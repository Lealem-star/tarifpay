import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { Prisma } from '@prisma/client';
import bcrypt from 'bcryptjs';
import express from 'express';

if (process.env.TEST_DATABASE_URL) {
  if (
    process.env.PRODUCTION_DATABASE_URL &&
    process.env.TEST_DATABASE_URL === process.env.PRODUCTION_DATABASE_URL
  ) {
    throw new Error('Refusing to run tests against production database.');
  }
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
} else {
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL =
    process.env.DATABASE_URL || 'mysql://test:test@127.0.0.1:3306/tarifpay_test';
}

type RecordMap = Record<string, any>;

function createMoneyLifecycleHarness() {
  let idSeq = 1;
  const nextId = (prefix: string) => `${prefix}_${idSeq++}`;

  const state: Record<string, RecordMap[]> = {
    adminAccount: [],
    auditLog: [],
    commissionConfig: [],
    driver: [],
    passenger: [],
    transaction: [],
    refundRequest: [],
    paymentOrder: [],
    trip: [],
    campaignEntry: [],
    campaignEntryEvent: [],
  };

  function matchesWhere(row: RecordMap, where?: RecordMap): boolean {
    if (!where) return true;
    for (const [k, cond] of Object.entries(where)) {
      if (cond === undefined) continue;
      if (k === 'AND' && Array.isArray(cond)) {
        if (!cond.every((c) => matchesWhere(row, c))) return false;
        continue;
      }
      if (k === 'OR' && Array.isArray(cond)) {
        if (!cond.some((c) => matchesWhere(row, c))) return false;
        continue;
      }
      if (k === 'NOT' && typeof cond === 'object' && cond !== null) {
        if (matchesWhere(row, cond as RecordMap)) return false;
        continue;
      }
      const val = row[k];
      if (cond === null) {
        if (val !== null && val !== undefined) return false;
        continue;
      }
      if (typeof cond === 'object' && !(cond instanceof Date)) {
        if ('in' in cond && Array.isArray(cond.in) && !cond.in.includes(val)) {
          return false;
        }
        if ('not' in cond && val === cond.not) return false;
        if ('gte' in cond) {
          const lhs = val instanceof Date ? val.getTime() : Number(val);
          const rhs = cond.gte instanceof Date ? cond.gte.getTime() : Number(cond.gte);
          if (lhs < rhs) return false;
        }
        if ('lte' in cond) {
          const lhs = val instanceof Date ? val.getTime() : Number(val);
          const rhs = cond.lte instanceof Date ? cond.lte.getTime() : Number(cond.lte);
          if (lhs > rhs) return false;
        }
        continue;
      }
      if (val !== cond) return false;
    }
    return true;
  }

  function sortRows(rows: RecordMap[], orderBy: any): RecordMap[] {
    if (!orderBy) return rows;
    const orders = Array.isArray(orderBy) ? orderBy : [orderBy];
    return [...rows].sort((a, b) => {
      for (const ord of orders) {
        const [field, dir] = Object.entries(ord)[0] as [string, 'asc' | 'desc'];
        const av = a[field] instanceof Date ? a[field].getTime() : a[field];
        const bv = b[field] instanceof Date ? b[field].getTime() : b[field];
        if (av === bv) continue;
        const cmp = av < bv ? -1 : 1;
        return dir === 'desc' ? -cmp : cmp;
      }
      return 0;
    });
  }

  function resolveIncludes(row: RecordMap, include?: RecordMap): RecordMap {
    const out = { ...row };
    if (!include) return out;
    if (include.driver) {
      out.driver = state.driver.find((d) => d.id === row.driverId) ?? null;
    }
    if (include.passenger) {
      out.passenger = row.passengerId
        ? state.passenger.find((p) => p.id === row.passengerId) ?? null
        : null;
    }
    if (include.requestedBy) {
      out.requestedBy =
        state.adminAccount.find((a) => a.id === row.requestedById) ?? null;
    }
    if (include.reviewedBy) {
      out.reviewedBy = row.reviewedById
        ? state.adminAccount.find((a) => a.id === row.reviewedById) ?? null
        : null;
    }
    if (include.completedBy) {
      out.completedBy = row.completedById
        ? state.adminAccount.find((a) => a.id === row.completedById) ?? null
        : null;
    }
    return out;
  }

  function pickSelect(row: RecordMap, select?: RecordMap, include?: RecordMap) {
    if (!select) return resolveIncludes(row, include);
    const out: RecordMap = {};
    for (const k of Object.keys(select)) {
      if (select[k]) out[k] = row[k];
    }
    return out;
  }

  function applyUpdateData(row: RecordMap, data: RecordMap) {
    for (const [k, v] of Object.entries(data)) {
      if (v && typeof v === 'object' && !(v instanceof Date) && !(v instanceof Prisma.Decimal)) {
        if ('increment' in v) {
          row[k] = new Prisma.Decimal(row[k] ?? 0).plus(v.increment as any);
          continue;
        }
        if ('decrement' in v) {
          row[k] = new Prisma.Decimal(row[k] ?? 0).minus(v.decrement as any);
          continue;
        }
      }
      row[k] = v;
    }
    row.updatedAt = data.updatedAt ?? new Date();
  }

  function makeDelegate(table: keyof typeof state) {
    return {
      async findFirst({ where, orderBy, select, include }: any = {}) {
        const matches = sortRows(
          state[table].filter((r) => matchesWhere(r, where)),
          orderBy,
        );
        return matches[0] ? pickSelect(matches[0], select, include) : null;
      },
      async findUnique({ where, select, include }: any = {}) {
        const row = state[table].find((r) => matchesWhere(r, where));
        return row ? pickSelect(row, select, include) : null;
      },
      async findUniqueOrThrow({ where, select, include }: any = {}) {
        const row = state[table].find((r) => matchesWhere(r, where));
        if (!row) throw new Error(`${table} record not found`);
        return pickSelect(row, select, include);
      },
      async findMany({ where, orderBy, select, include, skip, take }: any = {}) {
        let matches = sortRows(
          state[table].filter((r) => matchesWhere(r, where)),
          orderBy,
        );
        if (typeof skip === 'number') matches = matches.slice(skip);
        if (typeof take === 'number') matches = matches.slice(0, take);
        return matches.map((r) => pickSelect(r, select, include));
      },
      async count({ where }: any = {}) {
        return state[table].filter((r) => matchesWhere(r, where)).length;
      },
      async aggregate({ where, _sum }: any = {}) {
        const rows = state[table].filter((r) => matchesWhere(r, where));
        const sum: RecordMap = {};
        if (_sum) {
          for (const field of Object.keys(_sum)) {
            sum[field] = rows.reduce(
              (acc, r) => acc.plus(new Prisma.Decimal(r[field] ?? 0)),
              new Prisma.Decimal(0),
            );
          }
        }
        return { _sum: sum };
      },
      async create({ data, select, include }: any) {
        const now = new Date();
        const row: RecordMap = {
          id: data.id ?? nextId(table),
          createdAt: data.createdAt ?? now,
          updatedAt: data.updatedAt ?? now,
          ...data,
        };
        state[table].push(row);
        return pickSelect(row, select, include);
      },
      async update({ where, data, select, include }: any) {
        const row = state[table].find((r) => matchesWhere(r, where));
        if (!row) throw new Error(`${table} record not found`);
        applyUpdateData(row, data);
        return pickSelect(row, select, include);
      },
      async updateMany({ where, data }: any) {
        let count = 0;
        for (const r of state[table]) {
          if (matchesWhere(r, where)) {
            applyUpdateData(r, data);
            count++;
          }
        }
        return { count };
      },
    };
  }

  const fakePrisma: Record<string, any> = {
    adminAccount: makeDelegate('adminAccount'),
    auditLog: makeDelegate('auditLog'),
    commissionConfig: makeDelegate('commissionConfig'),
    driver: makeDelegate('driver'),
    passenger: makeDelegate('passenger'),
    transaction: makeDelegate('transaction'),
    refundRequest: makeDelegate('refundRequest'),
    paymentOrder: makeDelegate('paymentOrder'),
    trip: makeDelegate('trip'),
    campaignEntry: makeDelegate('campaignEntry'),
    campaignEntryEvent: makeDelegate('campaignEntryEvent'),
    async $transaction<T>(fn: (tx: any) => Promise<T>): Promise<T> {
      const snapshot = Object.fromEntries(
        Object.entries(state).map(([k, rows]) => [k, rows.map((r) => ({ ...r }))]),
      );
      try {
        return await fn(fakePrisma);
      } catch (err) {
        for (const key of Object.keys(snapshot)) {
          state[key] = snapshot[key];
        }
        throw err;
      }
    },
  };

  return { state, fakePrisma };
}

test('Phase 7: Refunds & Withdrawals History RBAC, Operations own-refund isolation, Driver/Passenger self-service, masking & transitions', async () => {
  const { fakePrisma } = createMoneyLifecycleHarness();

  const prismaMod = await import('../src/lib/prisma');
  const originalPrisma: Record<string, any> = {};
  for (const k of [
    'adminAccount',
    'auditLog',
    'commissionConfig',
    'driver',
    'passenger',
    'transaction',
    'refundRequest',
    'paymentOrder',
    'trip',
    'campaignEntry',
    'campaignEntryEvent',
    '$transaction',
  ]) {
    originalPrisma[k] = (prismaMod.prisma as any)[k];
    (prismaMod.prisma as any)[k] = fakePrisma[k];
  }

  const [
    { adminRouter },
    { walletRouter },
    { passengerRouter },
    { errorHandler },
    authMod,
  ] = await Promise.all([
    import('../src/routes/admin.routes'),
    import('../src/routes/wallet.routes'),
    import('../src/routes/passenger.routes'),
    import('../src/middleware/error'),
    import('../src/middleware/auth'),
  ]);

  const app = express();
  app.use(express.json());
  app.use('/api/v1/admin', adminRouter);
  app.use('/api/v1/wallet', walletRouter);
  app.use('/api/v1/passenger', passengerRouter);
  app.use(errorHandler);

  const server = app.listen(0);
  const { port } = server.address() as AddressInfo;
  const adminUrl = `http://127.0.0.1:${port}/api/v1/admin`;
  const walletUrl = `http://127.0.0.1:${port}/api/v1/wallet`;
  const paxUrl = `http://127.0.0.1:${port}/api/v1/passenger`;

  try {
    const pinPlain = '123456';
    const pinHash = await bcrypt.hash(pinPlain, 4);
    const pwHash = await bcrypt.hash('TestPass123!', 4);
    const t0 = new Date('2026-01-01T08:00:00Z');

    const superAdmin = await fakePrisma.adminAccount.create({
      data: {
        id: 'sa_1',
        fullName: 'Lealem SystemAdmin',
        phone: '+251911000011',
        email: 'sa@tarifpay.et',
        role: 'SUPER_ADMIN',
        isActive: true,
        passwordHash: pwHash,
        createdAt: t0,
      },
    });
    const ceo = await fakePrisma.adminAccount.create({
      data: {
        id: 'ceo_1',
        fullName: 'Selam CEO',
        phone: '+251911000022',
        email: 'ceo@tarifpay.et',
        role: 'CEO',
        isActive: true,
        passwordHash: pwHash,
        createdAt: t0,
      },
    });
    const ops1 = await fakePrisma.adminAccount.create({
      data: {
        id: 'ops_1',
        fullName: 'Dawit Ops1',
        phone: '+251911000033',
        email: 'ops1@tarifpay.et',
        role: 'OPERATIONS',
        isActive: true,
        passwordHash: pwHash,
        createdAt: t0,
      },
    });
    const ops2 = await fakePrisma.adminAccount.create({
      data: {
        id: 'ops_2',
        fullName: 'Kassa Ops2',
        phone: '+251911000034',
        email: 'ops2@tarifpay.et',
        role: 'OPERATIONS',
        isActive: true,
        passwordHash: pwHash,
        createdAt: t0,
      },
    });
    const fin = await fakePrisma.adminAccount.create({
      data: {
        id: 'fin_1',
        fullName: 'Mekdes Finance',
        phone: '+251911000044',
        email: 'fin@tarifpay.et',
        role: 'FINANCE',
        isActive: true,
        passwordHash: pwHash,
        createdAt: t0,
      },
    });

    await fakePrisma.commissionConfig.create({
      data: {
        id: 'cfg_1',
        isConfigured: true,
        commissionPercent: new Prisma.Decimal('1.00'),
        addispaySharePercent: new Prisma.Decimal('0.00'),
        tarifpaySharePercent: new Prisma.Decimal('1.00'),
        withdrawalsEnabled: true,
        minWithdrawalBirr: new Prisma.Decimal('50.00'),
        maxWithdrawalBirr: new Prisma.Decimal('25000.00'),
        dailyWithdrawalLimitBirr: new Prisma.Decimal('50000.00'),
      },
    });

    const driver1 = await fakePrisma.driver.create({
      data: {
        id: 'drv_1',
        fullName: 'Kebede Abebe',
        phone: '911223344',
        driverCode: '380058',
        pinHash,
        carModel: 'Bus',
        seatCount: 24,
        plateNumber: '3AM12345',
        isVerified: true,
        isSuspended: false,
        balance: new Prisma.Decimal('5000.00'),
        totalIncome: new Prisma.Decimal('5000.00'),
        payoutAccountType: 'CBE',
        payoutAccountNumber: '1000123456789',
        payoutAccountName: 'Kebede Abebe',
      },
    });
    const driver2 = await fakePrisma.driver.create({
      data: {
        id: 'drv_2',
        fullName: 'Tadesse Bekele',
        phone: '922334455',
        driverCode: '490099',
        pinHash,
        carModel: 'Bajaji',
        seatCount: 3,
        plateNumber: '3AM99887',
        isVerified: true,
        isSuspended: false,
        balance: new Prisma.Decimal('3000.00'),
        totalIncome: new Prisma.Decimal('3000.00'),
        payoutAccountType: 'TELEBIRR',
        payoutAccountNumber: '0922998877',
        payoutAccountName: 'Tadesse Bekele',
      },
    });

    const pax1 = await fakePrisma.passenger.create({
      data: {
        id: 'pax_1',
        fullName: 'Almaz Passenger',
        phone: '+251933445566',
        totalSpent: new Prisma.Decimal('101.00'),
        passwordHash: pwHash,
      },
    });
    const pax2 = await fakePrisma.passenger.create({
      data: {
        id: 'pax_2',
        fullName: 'Bekele Passenger',
        phone: '+251944556677',
        totalSpent: new Prisma.Decimal('202.00'),
        passwordHash: pwHash,
      },
    });

    const mkStaffToken = (acc: RecordMap) =>
      authMod.signAdminToken(acc.email ?? acc.phone, acc.role, acc.id, acc.phone);

    const superToken = mkStaffToken(superAdmin);
    const ceoToken = mkStaffToken(ceo);
    const ops1Token = mkStaffToken(ops1);
    const ops2Token = mkStaffToken(ops2);
    const finToken = mkStaffToken(fin);
    const driver1Token = authMod.signDriverToken(driver1.id);
    const pax1Token = authMod.signPassengerToken(pax1.id);

    // A. Driver 1 & Driver 2 withdrawals + transitions by Finance
    const rWd1 = await fetch(`${walletUrl}/withdraw`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${driver1Token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: 500,
        pin: pinPlain,
        idempotencyKey: 'wd_key_123456',
      }),
    });
    assert.equal(rWd1.status, 201);
    const wd1Tx = ((await rWd1.json()) as any).transaction;
    await new Promise((r) => setTimeout(r, 20));

    // Finance moves Withdrawal 1: PENDING -> PROCESSING -> COMPLETED
    const rProc1 = await fetch(`${adminUrl}/transactions/${wd1Tx.id}/status`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${finToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ status: 'PROCESSING' }),
    });
    assert.equal(rProc1.status, 200);
    await new Promise((r) => setTimeout(r, 20));

    const rComp1 = await fetch(`${adminUrl}/transactions/${wd1Tx.id}/status`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${finToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        status: 'COMPLETED',
        reference: 'CBE-TX-99881122',
      }),
    });
    assert.equal(rComp1.status, 200);

    // Driver 2 withdrawal + fail
    const driver2Token = authMod.signDriverToken(driver2.id);
    const rWd2 = await fetch(`${walletUrl}/withdraw`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${driver2Token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: 400,
        pin: pinPlain,
        idempotencyKey: 'wd_key_drv2_999',
      }),
    });
    assert.equal(rWd2.status, 201);
    const wd2Tx = ((await rWd2.json()) as any).transaction;

    // B. Two paid orders (pax1 & pax2) -> Ops1 submits Refund 1, Ops2 submits Refund 2
    await fakePrisma.trip.create({
      data: {
        id: 'trip_1',
        driverId: driver1.id,
        seatCount: 24,
        seatsJson: '[]',
        totalPaid: new Prisma.Decimal('101.00'),
      },
    });
    await fakePrisma.trip.create({
      data: {
        id: 'trip_2',
        driverId: driver2.id,
        seatCount: 3,
        seatsJson: '[]',
        totalPaid: new Prisma.Decimal('202.00'),
      },
    });
    await fakePrisma.paymentOrder.create({
      data: {
        id: 'pay_1',
        merchOrderId: 'AP_ORDER_PAX1',
        gatewayTransId: 'GW_ORDER_PAX1',
        driverId: driver1.id,
        tripId: 'trip_1',
        passengerId: pax1.id,
        seatNumber: 1,
        stopId: null,
        refundedSeatsJson: '[]',
        refundedAmount: new Prisma.Decimal('0.00'),
        amount: new Prisma.Decimal('101.00'),
        status: 'PAID',
      },
    });
    await fakePrisma.paymentOrder.create({
      data: {
        id: 'pay_2',
        merchOrderId: 'AP_ORDER_PAX2',
        gatewayTransId: 'GW_ORDER_PAX2',
        driverId: driver2.id,
        tripId: 'trip_2',
        passengerId: pax2.id,
        seatNumber: 2,
        stopId: null,
        refundedSeatsJson: '[]',
        refundedAmount: new Prisma.Decimal('0.00'),
        amount: new Prisma.Decimal('202.00'),
        status: 'PAID',
      },
    });

    // Ops1 submits Refund 1 for Passenger 1
    const rRef1 = await fetch(`${adminUrl}/refund-requests`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${ops1Token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        merchOrderId: 'AP_ORDER_PAX1',
        reason: 'Double charge on seat 1',
      }),
    });
    assert.equal(rRef1.status, 201);
    const refund1 = ((await rRef1.json()) as any).refundRequest;
    await new Promise((r) => setTimeout(r, 20));

    // Finance approves + completes Refund 1
    const rApp1 = await fetch(`${adminUrl}/refund-requests/${refund1.id}/approve`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${finToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ reviewNote: 'Confirmed duplicate debit' }),
    });
    assert.equal(rApp1.status, 200);
    await new Promise((r) => setTimeout(r, 20));

    const rDone1 = await fetch(`${adminUrl}/refund-requests/${refund1.id}/complete`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${finToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ transferReference: 'MAN-REF-774411' }),
    });
    assert.equal(rDone1.status, 200);

    // Ops2 submits Refund 2 for Passenger 2, CEO rejects it
    const rRef2 = await fetch(`${adminUrl}/refund-requests`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${ops2Token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        merchOrderId: 'AP_ORDER_PAX2',
        reason: 'Passenger changed mind after departure',
      }),
    });
    assert.equal(rRef2.status, 201);
    const refund2 = ((await rRef2.json()) as any).refundRequest;

    const rRej2 = await fetch(`${adminUrl}/refund-requests/${refund2.id}/reject`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${ceoToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ reviewNote: 'Trip completed normally' }),
    });
    assert.equal(rRej2.status, 200);

    // 1. Verify strict RBAC on GET /admin/history/withdrawals
    for (const [label, headers, expectedStatus] of [
      ['Unauthenticated', {}, 401],
      ['Driver', { Authorization: `Bearer ${driver1Token}` }, 403],
      ['Passenger', { Authorization: `Bearer ${pax1Token}` }, 403],
      ['System Admin', { Authorization: `Bearer ${superToken}` }, 403],
      ['Operations', { Authorization: `Bearer ${ops1Token}` }, 403],
      ['CEO', { Authorization: `Bearer ${ceoToken}` }, 200],
      ['Finance', { Authorization: `Bearer ${finToken}` }, 200],
    ] as const) {
      const res = await fetch(`${adminUrl}/history/withdrawals`, {
        headers: headers as Record<string, string>,
      });
      assert.equal(res.status, expectedStatus, `Withdrawals ${label} expected HTTP ${expectedStatus}`);
    }

    // 2. CEO must remain read-only on withdrawals reconciliation
    const ceoWdPatch = await fetch(`${adminUrl}/transactions/${wd2Tx.id}/status`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${ceoToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ status: 'PROCESSING' }),
    });
    assert.equal(ceoWdPatch.status, 403, 'CEO must be read-only on withdrawals');

    // 3. Driver self-service withdrawal history strictly isolated to driver1
    const drvWdRes = await fetch(`${walletUrl}/history?driverId=${driver2.id}`, {
      headers: { Authorization: `Bearer ${driver1Token}` },
    });
    assert.equal(drvWdRes.status, 200);
    const drvWdBody = (await drvWdRes.json()) as any;
    assert.equal(drvWdBody.withdrawals.length, 1);
    assert.equal(drvWdBody.withdrawals[0].driverId, driver1.id);
    assert.ok(!JSON.stringify(drvWdBody).includes('Tadesse'), 'Driver must not see another driver withdrawals');
    assert.ok(!JSON.stringify(drvWdBody).includes('1000123456789'), 'Payout account must be masked');

    // Unauthenticated & passenger cannot access /wallet/history
    assert.equal((await fetch(`${walletUrl}/history`)).status, 401);
    assert.equal(
      (
        await fetch(`${walletUrl}/history`, {
          headers: { Authorization: `Bearer ${pax1Token}` },
        })
      ).status,
      401,
    );

    // 4. Verify readable withdrawal status transitions on Finance endpoint
    const finWdRes = await fetch(`${adminUrl}/history/withdrawals`, {
      headers: { Authorization: `Bearer ${finToken}` },
    });
    assert.equal(finWdRes.status, 200);
    const finWdBody = (await finWdRes.json()) as any;
    const wdSummariesEn = finWdBody.items.map((x: RecordMap) => x.summaryEn);
    assert.ok(wdSummariesEn.some((s: string) => /Pending to Processing by Mekdes Finance/.test(s)));
    assert.ok(wdSummariesEn.some((s: string) => /Processing to Completed by Mekdes Finance/.test(s)));
    assert.ok(wdSummariesEn.some((s: string) => /requested for Kebede Abebe/.test(s)));

    // 5. Verify strict RBAC on GET /admin/history/refunds
    for (const [label, headers, expectedStatus] of [
      ['Unauthenticated', {}, 401],
      ['Driver', { Authorization: `Bearer ${driver1Token}` }, 403],
      ['Passenger', { Authorization: `Bearer ${pax1Token}` }, 403],
      ['System Admin', { Authorization: `Bearer ${superToken}` }, 403],
      ['Operations', { Authorization: `Bearer ${ops1Token}` }, 200],
      ['CEO', { Authorization: `Bearer ${ceoToken}` }, 200],
      ['Finance', { Authorization: `Bearer ${finToken}` }, 200],
    ] as const) {
      const res = await fetch(`${adminUrl}/history/refunds`, {
        headers: headers as Record<string, string>,
      });
      assert.equal(res.status, expectedStatus, `Refunds ${label} expected HTTP ${expectedStatus}`);
    }

    // 6. Crucial rule: Operations sees ONLY refund requests they submitted themselves!
    const ops1RefRes = await fetch(
      `${adminUrl}/history/refunds?refundId=${refund2.id}&person=${ops2.id}`,
      { headers: { Authorization: `Bearer ${ops1Token}` } },
    );
    assert.equal(ops1RefRes.status, 200);
    const ops1RefBody = (await ops1RefRes.json()) as any;
    // Because refundId=${refund2.id} was filtered with requestedById=ops1.id, zero rows from ops2 can be returned!
    assert.equal(ops1RefBody.refunds.length, 0);
    assert.equal(ops1RefBody.items.length, 0);

    const ops1OwnRes = await fetch(`${adminUrl}/history/refunds`, {
      headers: { Authorization: `Bearer ${ops1Token}` },
    });
    const ops1OwnBody = (await ops1OwnRes.json()) as any;
    assert.equal(ops1OwnBody.refunds.length, 1);
    assert.equal(ops1OwnBody.refunds[0].merchOrderId, 'AP_ORDER_PAX1');
    assert.ok(
      !JSON.stringify(ops1OwnBody).includes('AP_ORDER_PAX2'),
      'Operations must never see another officer refund request',
    );
    // Ops1 also sees all status transitions on their submitted request (submitted, approved, completed)
    assert.equal(ops1OwnBody.items.length, 3);

    // 7. Finance & CEO see ALL refund requests & status changes
    const finRefRes = await fetch(`${adminUrl}/history/refunds`, {
      headers: { Authorization: `Bearer ${finToken}` },
    });
    const finRefBody = (await finRefRes.json()) as any;
    assert.equal(finRefBody.refunds.length, 2);
    const refSummariesEn = finRefBody.items.map((x: RecordMap) => x.summaryEn);
    assert.ok(refSummariesEn.some((s: string) => /AP_ORDER_PAX1.*Pending Review to Approved by Mekdes Finance/.test(s)));
    assert.ok(refSummariesEn.some((s: string) => /AP_ORDER_PAX1.*Approved to Completed by Mekdes Finance.*MAN-REF-774411/.test(s)));
    assert.ok(refSummariesEn.some((s: string) => /AP_ORDER_PAX2.*Pending Review to Rejected by Selam CEO/.test(s)));
    assert.ok(!JSON.stringify(finRefBody).includes('911223344'), 'Driver phone must be masked');
    assert.ok(!JSON.stringify(finRefBody).includes('933445566'), 'Passenger phone must be masked');

    // 8. Passenger self-service refund history returns ONLY their own refunds
    const pax1RefRes = await fetch(`${paxUrl}/refund-history`, {
      headers: { Authorization: `Bearer ${pax1Token}` },
    });
    assert.equal(pax1RefRes.status, 200);
    const pax1RefBody = (await pax1RefRes.json()) as any;
    assert.equal(pax1RefBody.refunds.length, 1);
    assert.equal(pax1RefBody.refunds[0].merchOrderId, 'AP_ORDER_PAX1');
    assert.ok(
      !JSON.stringify(pax1RefBody).includes('AP_ORDER_PAX2'),
      'Passenger must never see another passenger refund',
    );
    assert.equal((await fetch(`${paxUrl}/refund-history`)).status, 401);
  } finally {
    server.close();
    for (const [k, orig] of Object.entries(originalPrisma)) {
      (prismaMod.prisma as any)[k] = orig;
    }
  }
});
