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

function createRoutesHistoryHarness() {
  let idSeq = 1;
  const nextId = (prefix: string) => `${prefix}_${idSeq++}`;

  const state: Record<string, RecordMap[]> = {
    adminAccount: [],
    auditLog: [],
    driver: [],
    passenger: [],
    route: [],
    trip: [],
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
      async delete({ where }: any) {
        const idx = state[table].findIndex((r) => matchesWhere(r, where));
        if (idx === -1) throw new Error(`${table} record not found`);
        const [removed] = state[table].splice(idx, 1);
        return removed;
      },
    };
  }

  const fakePrisma: Record<string, any> = {
    adminAccount: makeDelegate('adminAccount'),
    auditLog: makeDelegate('auditLog'),
    driver: makeDelegate('driver'),
    passenger: makeDelegate('passenger'),
    route: makeDelegate('route'),
    trip: makeDelegate('trip'),
    async $transaction(arg: any) {
      if (Array.isArray(arg)) {
        return Promise.all(arg);
      }
      const snapshot = Object.fromEntries(
        Object.entries(state).map(([k, rows]) => [k, rows.map((r) => ({ ...r }))]),
      );
      try {
        return await arg(fakePrisma);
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

test('Phase 5: Routes & Fares History RBAC, old->new fare tracking, self-service isolation, and filters', async () => {
  const { fakePrisma } = createRoutesHistoryHarness();

  const prismaMod = await import('../src/lib/prisma');
  const originalPrisma: Record<string, any> = {};
  for (const k of ['adminAccount', 'auditLog', 'driver', 'passenger', 'route', 'trip', '$transaction']) {
    originalPrisma[k] = (prismaMod.prisma as any)[k];
    (prismaMod.prisma as any)[k] = fakePrisma[k];
  }

  const [
    { adminRouter },
    { routesRouter },
    { errorHandler },
    authMod,
  ] = await Promise.all([
    import('../src/routes/admin.routes'),
    import('../src/routes/routes.routes'),
    import('../src/middleware/error'),
    import('../src/middleware/auth'),
  ]);

  const app = express();
  app.use(express.json());
  app.use('/api/v1/admin', adminRouter);
  app.use('/api/v1/routes', routesRouter);
  app.use(errorHandler);

  const server = app.listen(0);
  const { port } = server.address() as AddressInfo;
  const adminUrl = `http://127.0.0.1:${port}/api/v1/admin`;
  const routesUrl = `http://127.0.0.1:${port}/api/v1/routes`;

  try {
    const hash = await bcrypt.hash('TestPass123!', 4);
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
        isVerified: true,
        isSuspended: false,
        activeRouteId: null,
        createdAt: new Date('2026-01-10T08:00:00Z'),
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
        activeRouteId: 'rt_legacy',
        createdAt: new Date('2026-01-11T08:00:00Z'),
      },
    });

    // Legacy pre-audit route for driver 2
    await fakePrisma.route.create({
      data: {
        id: 'rt_legacy',
        driverId: driver2.id,
        fromName: 'Georgis',
        toName: 'Abay Mado',
        fare: 30,
        createdAt: new Date('2026-01-12T08:00:00Z'),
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

    // 1. Driver 1 creates two routes, updates fare, swaps direction, activates, and deletes second route
    const rCreate1 = await fetch(`${routesUrl}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${driver1Token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        fromName: 'Kebele 04',
        toName: 'Poly Campus',
        fare: 15,
        stops: [{ name: 'Papyrus', fare: 10 }],
      }),
    });
    assert.equal(rCreate1.status, 201);
    const route1 = ((await rCreate1.json()) as any).route;
    await new Promise((r) => setTimeout(r, 20));

    const rCreate2 = await fetch(`${routesUrl}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${driver1Token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        fromName: 'Piazza',
        toName: 'Airport',
        fare: 40,
      }),
    });
    assert.equal(rCreate2.status, 201);
    const route2 = ((await rCreate2.json()) as any).route;
    await new Promise((r) => setTimeout(r, 20));

    const rFarePatch = await fetch(`${routesUrl}/${route1.id}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${driver1Token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        fromName: 'Kebele 04',
        toName: 'Poly Campus',
        fare: 22.5,
      }),
    });
    assert.equal(rFarePatch.status, 200);
    await new Promise((r) => setTimeout(r, 20));

    const rSwap = await fetch(`${routesUrl}/${route1.id}/swap`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${driver1Token}` },
    });
    assert.equal(rSwap.status, 200);
    await new Promise((r) => setTimeout(r, 20));

    const rDelete = await fetch(`${routesUrl}/${route2.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${driver1Token}` },
    });
    assert.equal(rDelete.status, 200);
    await new Promise((r) => setTimeout(r, 20));

    // 2. Verify strict RBAC on GET /admin/history/routes
    for (const [label, headers, expectedStatus] of [
      ['Unauthenticated', {}, 401],
      ['Driver', { Authorization: `Bearer ${driver1Token}` }, 403],
      ['Passenger', { Authorization: `Bearer ${passengerToken}` }, 403],
      ['System Admin', { Authorization: `Bearer ${superToken}` }, 403],
      ['Finance', { Authorization: `Bearer ${finToken}` }, 403],
      ['CEO', { Authorization: `Bearer ${ceoToken}` }, 200],
      ['Operations', { Authorization: `Bearer ${opsToken}` }, 200],
    ] as const) {
      const res = await fetch(`${adminUrl}/history/routes`, {
        headers: headers as Record<string, string>,
      });
      assert.equal(res.status, expectedStatus, `${label} expected HTTP ${expectedStatus}`);
    }

    // 3. Verify Driver self-service isolation on GET /routes/history
    const drvRoutesRes = await fetch(
      `${routesUrl}/history?driverId=${driver2.id}&routeId=rt_legacy`,
      { headers: { Authorization: `Bearer ${driver1Token}` } },
    );
    assert.equal(drvRoutesRes.status, 200);
    const drvBody = (await drvRoutesRes.json()) as any;
    assert.ok(drvBody.routes.every((r: RecordMap) => r.driverId === driver1.id));
    assert.ok(
      !JSON.stringify(drvBody).includes('Georgis'),
      'Driver self history must never leak another driver route',
    );

    assert.equal((await fetch(`${routesUrl}/history`)).status, 401);
    assert.equal(
      (
        await fetch(`${routesUrl}/history`, {
          headers: { Authorization: `Bearer ${passengerToken}` },
        })
      ).status,
      401,
    );

    // 4. Verify readable old->new fare sentences, legacy fallback, and filters
    const opsAllRes = await fetch(`${adminUrl}/history/routes`, {
      headers: { Authorization: `Bearer ${ceoToken}` },
    });
    assert.equal(opsAllRes.status, 200);
    const body = (await opsAllRes.json()) as any;

    const route1Summary = body.routes.find((r: RecordMap) => r.routeId === route1.id);
    assert.ok(route1Summary);
    assert.equal(route1Summary.previousFare, '15.00 Birr');
    assert.equal(route1Summary.currentFare, '22.50 Birr');

    const legacySummary = body.routes.find((r: RecordMap) => r.routeId === 'rt_legacy');
    assert.ok(legacySummary);
    assert.equal(legacySummary.previousFare, 'Not recorded');
    assert.equal(legacySummary.currentFare, '30.00 Birr');

    const summariesEn = body.items.map((x: RecordMap) => x.summaryEn);
    assert.ok(
      summariesEn.some((s: string) => /Fare changed from 15\.00 Birr to 22\.50 Birr/.test(s)),
      `Expected old->new fare sentence in ${JSON.stringify(summariesEn)}`,
    );
    assert.ok(summariesEn.some((s: string) => /direction swapped/i.test(s)));
    assert.ok(summariesEn.some((s: string) => /Airport.*removed/i.test(s)));
    assert.ok(summariesEn.some((s: string) => /Georgis -> Abay Mado.*30\.00 Birr/.test(s)));

    // EventType filter (FARE)
    const fareRes = await fetch(
      `${adminUrl}/history/routes?eventType=FARE`,
      { headers: { Authorization: `Bearer ${opsToken}` } },
    );
    const fareBody = (await fareRes.json()) as any;
    assert.equal(fareBody.items.length, 1);
    assert.equal(fareBody.items[0].action, 'ROUTE_UPDATED');

    // Search + Pagination
    const p1 = (await (
      await fetch(`${adminUrl}/history/routes?driverId=${driver1.id}&page=1&pageSize=2`, {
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
