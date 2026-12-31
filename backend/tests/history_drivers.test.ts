import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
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

function createDriverHistoryHarness() {
  let idSeq = 1;
  const nextId = (prefix: string) => `${prefix}_${idSeq++}`;

  const state: Record<string, RecordMap[]> = {
    adminAccount: [],
    auditLog: [],
    driver: [],
    passenger: [],
    otpVerification: [],
    trip: [],
    route: [],
    transaction: [],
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
        if ('gt' in cond) {
          const lhs = val instanceof Date ? val.getTime() : Number(val);
          const rhs = cond.gt instanceof Date ? cond.gt.getTime() : Number(cond.gt);
          if (lhs <= rhs) return false;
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

  function pickSelect(row: RecordMap, select?: RecordMap, include?: RecordMap) {
    if (!select) {
      const out = { ...row };
      if (include?.stops && !Array.isArray(out.stops)) {
        out.stops = [];
      }
      return out;
    }
    const out: RecordMap = {};
    for (const k of Object.keys(select)) {
      if (select[k]) out[k] = row[k];
    }
    return out;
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
      async create({ data, select, include }: any) {
        const now = new Date();
        const row: RecordMap = {
          id: data.id ?? nextId(table),
          createdAt: data.createdAt ?? now,
          updatedAt: data.updatedAt ?? now,
          ...data,
          ...(data?.stops?.create ? { stops: data.stops.create } : {}),
          ...(table === 'trip'
            ? {
                startedAt: data.startedAt ?? now,
                finishedAt: data.finishedAt ?? null,
              }
            : {}),
        };
        state[table].push(row);
        return pickSelect(row, select, include);
      },
      async update({ where, data, select, include }: any) {
        const row = state[table].find((r) => matchesWhere(r, where));
        if (!row) throw new Error(`${table} record not found`);
        Object.assign(row, data, { updatedAt: data.updatedAt ?? new Date() });
        return pickSelect(row, select, include);
      },
      async updateMany({ where, data }: any) {
        let count = 0;
        for (const r of state[table]) {
          if (matchesWhere(r, where)) {
            Object.assign(r, data);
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
    driver: makeDelegate('driver'),
    passenger: makeDelegate('passenger'),
    otpVerification: makeDelegate('otpVerification'),
    trip: makeDelegate('trip'),
    route: makeDelegate('route'),
    transaction: makeDelegate('transaction'),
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

test('Phase 4: Drivers History RBAC, self-service isolation, readable EN/AM sentences, masking, and filters', async () => {
  const { state, fakePrisma } = createDriverHistoryHarness();

  const prismaMod = await import('../src/lib/prisma');
  const originalPrisma: Record<string, any> = {};
  for (const k of [
    'adminAccount',
    'auditLog',
    'driver',
    'passenger',
    'otpVerification',
    'trip',
    'route',
    'transaction',
    '$transaction',
  ]) {
    originalPrisma[k] = (prismaMod.prisma as any)[k];
    (prismaMod.prisma as any)[k] = fakePrisma[k];
  }

  const [
    { adminRouter },
    { driverRouter },
    { errorHandler },
    authMod,
  ] = await Promise.all([
    import('../src/routes/admin.routes'),
    import('../src/routes/driver.routes'),
    import('../src/middleware/error'),
    import('../src/middleware/auth'),
  ]);

  const app = express();
  app.use(express.json());
  app.use('/api/v1/admin', adminRouter);
  app.use('/api/v1/driver', driverRouter);
  app.use(errorHandler);

  const server = app.listen(0);
  const { port } = server.address() as AddressInfo;
  const adminUrl = `http://127.0.0.1:${port}/api/v1/admin`;
  const driverUrl = `http://127.0.0.1:${port}/api/v1/driver`;

  try {
    const pinPlain = '123456';
    const hash = await bcrypt.hash(pinPlain, 4);
    const createdT0 = new Date('2026-01-01T08:00:00Z');

    const superAdmin = await fakePrisma.adminAccount.create({
      data: {
        id: 'sa_1',
        fullName: 'Lealem SystemAdmin',
        phone: '+251911000011',
        email: 'sa@tarifpay.et',
        role: 'SUPER_ADMIN',
        isActive: true,
        passwordHash: hash,
        createdAt: createdT0,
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
        passwordHash: hash,
        createdAt: createdT0,
      },
    });
    const ops = await fakePrisma.adminAccount.create({
      data: {
        id: 'ops_1',
        fullName: 'Dawit Ops',
        phone: '+251911000033',
        email: 'ops@tarifpay.et',
        role: 'OPERATIONS',
        isActive: true,
        passwordHash: hash,
        createdAt: createdT0,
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
        passwordHash: hash,
        createdAt: createdT0,
      },
    });

    const driver1 = await fakePrisma.driver.create({
      data: {
        id: 'drv_1',
        fullName: 'Kebede Abebe',
        phone: '911223344',
        driverCode: '380058',
        pinHash: hash,
        carModel: 'Bus',
        seatCount: 24,
        plateNumber: '3AM12345',
        isVerified: false,
        isSuspended: false,
        balance: 0,
        totalIncome: 0,
        totalTrips: 0,
        payoutAccountType: 'TELEBIRR',
        payoutAccountNumber: '0911998877',
        payoutAccountName: 'Kebede Abebe',
        createdAt: new Date('2026-01-15T09:00:00Z'),
      },
    });
    const driver2 = await fakePrisma.driver.create({
      data: {
        id: 'drv_2',
        fullName: 'Tadesse Bekele',
        phone: '922334455',
        driverCode: '490099',
        pinHash: hash,
        carModel: 'Bajaji',
        seatCount: 3,
        plateNumber: '3AM99887',
        isVerified: true,
        isSuspended: false,
        balance: 0,
        totalIncome: 0,
        totalTrips: 0,
        createdAt: new Date('2026-01-20T10:00:00Z'),
      },
    });

    await fakePrisma.passenger.create({
      data: {
        id: 'pax_1',
        fullName: 'Almaz Passenger',
        phone: '+251933445566',
        passwordHash: hash,
      },
    });

    const mkStaffToken = (acc: RecordMap) =>
      authMod.signAdminToken(acc.email ?? acc.phone, acc.role, acc.id, acc.phone);

    const superToken = mkStaffToken(superAdmin);
    const ceoToken = mkStaffToken(ceo);
    const opsToken = mkStaffToken(ops);
    const finToken = mkStaffToken(fin);
    const driver1Token = authMod.signDriverToken(driver1.id);
    const passengerToken = authMod.signPassengerToken('pax_1');

    // 1. Operations verifies Driver 1
    const rVerify = await fetch(`${adminUrl}/drivers/${driver1.id}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${opsToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ isVerified: true }),
    });
    assert.equal(rVerify.status, 200);
    await new Promise((r) => setTimeout(r, 25));

    // 2. Operations suspends Driver 1 with reason, then reactivates
    const rSuspend = await fetch(`${adminUrl}/drivers/${driver1.id}/status`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${opsToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ isSuspended: true, reason: 'Expired license renewal' }),
    });
    assert.equal(rSuspend.status, 200);
    await new Promise((r) => setTimeout(r, 25));

    const rReactivate = await fetch(`${adminUrl}/drivers/${driver1.id}/status`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${opsToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ isSuspended: false, reason: 'Renewed license verified' }),
    });
    assert.equal(rReactivate.status, 200);
    await new Promise((r) => setTimeout(r, 25));

    // 3. Driver 1 updates payout account via OTP + PIN flow (must store masked account)
    await fakePrisma.otpVerification.create({
      data: {
        id: 'otp_1',
        phone: driver1.phone,
        purpose: 'PAYOUT_ACCOUNT_CHANGE',
        codeHash: await bcrypt.hash('654321', 4),
        attempts: 0,
        consumedAt: null,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      },
    });
    const rPayout = await fetch(`${driverUrl}/payout-account`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${driver1Token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        pin: pinPlain,
        otpCode: '654321',
        payoutAccountType: 'CBE',
        payoutAccountNumber: '1000123456789',
        payoutAccountName: 'Kebede Abebe',
      }),
    });
    assert.equal(rPayout.status, 200);
    await new Promise((r) => setTimeout(r, 25));

    // 4. Verify strict RBAC on GET /admin/history/drivers
    for (const [label, headers, expectedStatus] of [
      ['Unauthenticated', {}, 401],
      ['Driver', { Authorization: `Bearer ${driver1Token}` }, 403],
      ['Passenger', { Authorization: `Bearer ${passengerToken}` }, 403],
      ['System Admin', { Authorization: `Bearer ${superToken}` }, 403],
      ['Finance', { Authorization: `Bearer ${finToken}` }, 403],
      ['CEO', { Authorization: `Bearer ${ceoToken}` }, 200],
      ['Operations', { Authorization: `Bearer ${opsToken}` }, 200],
    ] as const) {
      const res = await fetch(`${adminUrl}/history/drivers`, {
        headers: headers as Record<string, string>,
      });
      assert.equal(res.status, expectedStatus, `${label} expected HTTP ${expectedStatus}`);
    }

    // 5. CEO must remain strictly read-only on driver mutations
    const ceoPatchRes = await fetch(`${adminUrl}/drivers/${driver1.id}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${ceoToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ isVerified: false }),
    });
    assert.equal(ceoPatchRes.status, 403, 'CEO must stay read-only on drivers');

    const ceoSuspendRes = await fetch(`${adminUrl}/drivers/${driver1.id}/status`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${ceoToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ isSuspended: true }),
    });
    assert.equal(ceoSuspendRes.status, 403, 'CEO must stay read-only on driver status');

    // 6. Verify Driver self-service history returns ONLY driver 1 even if another driverId is passed
    const drvSelfRes = await fetch(`${driverUrl}/history?driverId=${driver2.id}`, {
      headers: { Authorization: `Bearer ${driver1Token}` },
    });
    assert.equal(drvSelfRes.status, 200);
    const drvSelfBody = (await drvSelfRes.json()) as any;
    assert.equal(drvSelfBody.lifecycle.length, 1);
    assert.equal(drvSelfBody.lifecycle[0].driverId, driver1.id);
    assert.ok(
      drvSelfBody.items.every((i: RecordMap) => i.targetId === driver1.id),
      'Driver self history must never leak another driver',
    );
    const selfJson = JSON.stringify(drvSelfBody);
    assert.ok(!selfJson.includes('1000123456789'), 'Full payout account must be masked');
    assert.ok(!selfJson.includes('0911998877'), 'Old payout account must be masked');
    assert.ok(!selfJson.includes('911223344'), 'Raw driver phone must be masked');
    assert.ok(!selfJson.includes(pinPlain), 'Driver PIN must never appear');

    // Unauthenticated & passenger cannot access /driver/history
    assert.equal((await fetch(`${driverUrl}/history`)).status, 401);
    assert.equal(
      (
        await fetch(`${driverUrl}/history`, {
          headers: { Authorization: `Bearer ${passengerToken}` },
        })
      ).status,
      401,
    );

    // 7. Verify readable EN/AM timeline, legacy fallback for Driver 2, and filters on Operations endpoint
    const opsRes = await fetch(`${adminUrl}/history/drivers?driverId=${driver1.id}`, {
      headers: { Authorization: `Bearer ${opsToken}` },
    });
    assert.equal(opsRes.status, 200);
    const opsBody = (await opsRes.json()) as any;

    const opsJson = JSON.stringify(opsBody);
    assert.ok(!opsJson.includes('1000123456789'), 'Staff history must mask payout account');
    assert.ok(!opsJson.includes('911223344'), 'Staff history must mask phone');

    const summariesEn = opsBody.items.map((x: RecordMap) => x.summaryEn);
    assert.ok(
      summariesEn.some((s: string) => /payout account changed from/i.test(s) && /CBE/.test(s)),
      `Got summaries: ${JSON.stringify(summariesEn)}`,
    );
    assert.ok(summariesEn.some((s: string) => /reactivated/i.test(s) && /Dawit Ops/.test(s)));
    assert.ok(
      summariesEn.some(
        (s: string) => /suspended/i.test(s) && /Expired license renewal/.test(s) && /Dawit Ops/.test(s),
      ),
    );
    assert.ok(
      summariesEn.some(
        (s: string) => /Unverified to Verified by Dawit Ops/.test(s),
      ),
    );
    assert.ok(summariesEn.some((s: string) => /registered on TarifPay/.test(s)));

    // Driver 2 (legacy verified without audit log) shows "Not recorded" verifier
    const opsAllRes = await fetch(`${adminUrl}/history/drivers`, {
      headers: { Authorization: `Bearer ${ceoToken}` },
    });
    const opsAllBody = (await opsAllRes.json()) as any;
    const driver2Summary = opsAllBody.lifecycle.find(
      (l: RecordMap) => l.driverId === driver2.id,
    );
    assert.ok(driver2Summary);
    assert.equal(driver2Summary.verifiedStatus, 'VERIFIED');
    assert.equal(driver2Summary.verifiedAt, null);
    assert.equal(driver2Summary.verifiedByName, 'Not recorded');

    // EventType filter (PAYOUT)
    const payoutFilterRes = await fetch(
      `${adminUrl}/history/drivers?eventType=PAYOUT`,
      { headers: { Authorization: `Bearer ${opsToken}` } },
    );
    const payoutBody = (await payoutFilterRes.json()) as any;
    assert.equal(payoutBody.items.length, 1);
    assert.equal(payoutBody.items[0].action, 'DRIVER_PAYOUT_ACCOUNT_UPDATED');

    // Pagination (pageSize=2)
    const p1 = (await (
      await fetch(`${adminUrl}/history/drivers?driverId=${driver1.id}&page=1&pageSize=2`, {
        headers: { Authorization: `Bearer ${opsToken}` },
      })
    ).json()) as any;
    assert.equal(p1.items.length, 2);
    assert.ok(p1.totalPages >= 2);
  } finally {
    server.close();
    for (const [k, orig] of Object.entries(originalPrisma)) {
      (prismaMod.prisma as any)[k] = orig;
    }
  }
});
