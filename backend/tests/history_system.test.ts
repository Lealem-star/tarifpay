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

function createSystemHistoryHarness() {
  let idSeq = 1;
  const nextId = (prefix: string) => `${prefix}_${idSeq++}`;

  const state: Record<string, RecordMap[]> = {
    adminAccount: [],
    auditLog: [],
    systemSetting: [],
    driver: [],
    passenger: [],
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

  function pickSelect(row: RecordMap, select?: RecordMap) {
    if (!select) return { ...row };
    const out: RecordMap = {};
    for (const k of Object.keys(select)) {
      if (select[k]) out[k] = row[k];
    }
    return out;
  }

  function makeDelegate(table: keyof typeof state) {
    return {
      async findFirst({ where, orderBy, select }: any = {}) {
        const matches = sortRows(
          state[table].filter((r) => matchesWhere(r, where)),
          orderBy,
        );
        return matches[0] ? pickSelect(matches[0], select) : null;
      },
      async findUnique({ where, select }: any = {}) {
        const row = state[table].find((r) => matchesWhere(r, where));
        return row ? pickSelect(row, select) : null;
      },
      async findMany({ where, orderBy, select, skip, take }: any = {}) {
        let matches = sortRows(
          state[table].filter((r) => matchesWhere(r, where)),
          orderBy,
        );
        if (typeof skip === 'number') matches = matches.slice(skip);
        if (typeof take === 'number') matches = matches.slice(0, take);
        return matches.map((r) => pickSelect(r, select));
      },
      async count({ where }: any = {}) {
        return state[table].filter((r) => matchesWhere(r, where)).length;
      },
      async create({ data, select }: any) {
        const now = new Date();
        const row: RecordMap = {
          id: data.id ?? nextId(table),
          createdAt: data.createdAt ?? now,
          updatedAt: data.updatedAt ?? now,
          ...data,
        };
        state[table].push(row);
        return pickSelect(row, select);
      },
      async upsert({ where, create, update, select }: any) {
        const existing = state[table].find((r) => matchesWhere(r, where));
        if (existing) {
          Object.assign(existing, update, { updatedAt: new Date() });
          return pickSelect(existing, select);
        }
        const now = new Date();
        const row: RecordMap = {
          id: create.id ?? nextId(table),
          createdAt: now,
          updatedAt: now,
          ...create,
        };
        state[table].push(row);
        return pickSelect(row, select);
      },
      async deleteMany({ where }: any = {}) {
        const before = state[table].length;
        state[table] = state[table].filter((r) => !matchesWhere(r, where));
        return { count: before - state[table].length };
      },
    };
  }

  const fakePrisma: Record<string, any> = {
    adminAccount: makeDelegate('adminAccount'),
    auditLog: makeDelegate('auditLog'),
    systemSetting: makeDelegate('systemSetting'),
    driver: makeDelegate('driver'),
    passenger: makeDelegate('passenger'),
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

test('Phase 3: System Settings History RBAC, effective periods, readable EN/AM sentences, category/person/date/search filters & no secrets', async () => {
  const { state, fakePrisma } = createSystemHistoryHarness();

  const prismaMod = await import('../src/lib/prisma');
  const originalPrisma: Record<string, any> = {};
  for (const k of ['adminAccount', 'auditLog', 'systemSetting', 'driver', 'passenger', '$transaction']) {
    originalPrisma[k] = (prismaMod.prisma as any)[k];
    (prismaMod.prisma as any)[k] = fakePrisma[k];
  }

  const [{ adminRouter }, { errorHandler }, authMod, historyMod] = await Promise.all([
    import('../src/routes/admin.routes'),
    import('../src/middleware/error'),
    import('../src/middleware/auth'),
    import('../src/services/history.service'),
  ]);

  const app = express();
  app.use(express.json());
  app.use('/api/v1/admin', adminRouter);
  app.use(errorHandler);

  const server = app.listen(0);
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}/api/v1/admin`;

  try {
    const adminPassword = 'StrongAdminPassword!123';
    const hash = await bcrypt.hash(adminPassword, 4);
    const createdT0 = new Date('2026-01-01T08:00:00Z');

    const super1 = await fakePrisma.adminAccount.create({
      data: {
        id: 'sa_1',
        fullName: 'Lealem SystemAdmin',
        phone: '+251911000011',
        email: 'sa1@tarifpay.et',
        role: 'SUPER_ADMIN',
        isActive: true,
        passwordHash: hash,
        createdAt: createdT0,
      },
    });
    const super2 = await fakePrisma.adminAccount.create({
      data: {
        id: 'sa_2',
        fullName: 'Biniyam SystemAdmin',
        phone: '+251911000012',
        email: 'sa2@tarifpay.et',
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
    const fin = await fakePrisma.adminAccount.create({
      data: {
        id: 'fin_1',
        fullName: 'Mekdes Finance',
        phone: '+251911000033',
        email: 'fin@tarifpay.et',
        role: 'FINANCE',
        isActive: true,
        passwordHash: hash,
        createdAt: createdT0,
      },
    });
    const ops = await fakePrisma.adminAccount.create({
      data: {
        id: 'ops_1',
        fullName: 'Dawit Ops',
        phone: '+251911000044',
        email: 'ops@tarifpay.et',
        role: 'OPERATIONS',
        isActive: true,
        passwordHash: hash,
        createdAt: createdT0,
      },
    });

    await fakePrisma.driver.create({
      data: {
        id: 'drv_1',
        fullName: 'Kebede Driver',
        phone: '+251911111111',
        driverCode: '111111',
        plateNumber: '3AM11111',
        vehicleModel: 'Bajaji',
        seatCount: 3,
      },
    });
    await fakePrisma.passenger.create({
      data: {
        id: 'pax_1',
        fullName: 'Almaz Passenger',
        phone: '+251922222222',
        passwordHash: hash,
      },
    });

    const mkStaffToken = (acc: RecordMap) =>
      authMod.signAdminToken(acc.email ?? acc.phone, acc.role, acc.id, acc.phone);

    const super1Token = mkStaffToken(super1);
    const super2Token = mkStaffToken(super2);
    const ceoToken = mkStaffToken(ceo);
    const finToken = mkStaffToken(fin);
    const opsToken = mkStaffToken(ops);
    const driverToken = authMod.signDriverToken('drv_1');
    const passengerToken = authMod.signPassengerToken('pax_1');

    // 1. Legacy fallback when SystemSetting row exists without audit rows
    await fakePrisma.systemSetting.create({
      data: {
        id: 'default',
        appName: 'TarifPay',
        supportEmail: 'support@tarifpay.et',
        defaultLanguage: 'AM',
        maintenanceMode: false,
        requireMfaForStaff: false,
        minPasswordLength: 8,
        maxFailedLoginAttempts: 5,
        sessionTimeoutMinutes: 480,
        updatedById: null,
        updatedAt: new Date('2026-01-05T09:00:00Z'),
      },
    });

    const legacyHistory = await historyMod.getSystemSettingsHistory({});
    assert.equal(legacyHistory.periods.length, 1);
    assert.equal(legacyHistory.periods[0].appName, 'TarifPay');
    assert.equal(legacyHistory.periods[0].changedByName, 'Not recorded');
    assert.equal(legacyHistory.periods[0].isCurrent, true);

    // 2. Super Admin 1 updates General settings (non-sensitive -> no password needed)
    const rPatch1 = await fetch(`${baseUrl}/system-settings`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${super1Token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        appName: 'TarifPay Bahir Dar',
        supportEmail: 'help@tarifpay.et',
        defaultLanguage: 'EN',
        maintenanceMode: false,
        requireMfaForStaff: false,
        minPasswordLength: 8,
        maxFailedLoginAttempts: 5,
        sessionTimeoutMinutes: 480,
      }),
    });
    assert.equal(rPatch1.status, 200);
    state.auditLog[0].createdAt = new Date('2026-02-10T09:00:00Z');

    // 3. Super Admin 2 enables Maintenance Mode + MFA + tighter security (requires password confirmation)
    const rPatch2 = await fetch(`${baseUrl}/system-settings`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${super2Token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        appName: 'TarifPay Bahir Dar',
        supportEmail: 'help@tarifpay.et',
        defaultLanguage: 'EN',
        maintenanceMode: true,
        requireMfaForStaff: true,
        minPasswordLength: 10,
        maxFailedLoginAttempts: 3,
        sessionTimeoutMinutes: 240,
        confirmPassword: adminPassword,
      }),
    });
    assert.equal(rPatch2.status, 200);
    state.auditLog[1].createdAt = new Date('2026-03-15T14:30:00Z');

    // 4. Verify strict RBAC on GET /admin/history/system-settings
    for (const [label, headers, expectedStatus] of [
      ['Unauthenticated', {}, 401],
      ['Driver', { Authorization: `Bearer ${driverToken}` }, 403],
      ['Passenger', { Authorization: `Bearer ${passengerToken}` }, 403],
      ['Finance', { Authorization: `Bearer ${finToken}` }, 403],
      ['Operations', { Authorization: `Bearer ${opsToken}` }, 403],
      ['CEO', { Authorization: `Bearer ${ceoToken}` }, 200],
      ['System Admin', { Authorization: `Bearer ${super1Token}` }, 200],
    ] as const) {
      const res = await fetch(`${baseUrl}/history/system-settings`, {
        headers: headers as Record<string, string>,
      });
      assert.equal(res.status, expectedStatus, `${label} expected HTTP ${expectedStatus}`);
    }

    // 5. Verify CEO remains strictly read-only on PATCH /admin/system-settings
    const ceoPatchRes = await fetch(`${baseUrl}/system-settings`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${ceoToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        appName: 'Tampered',
        supportEmail: 'help@tarifpay.et',
        defaultLanguage: 'EN',
        maintenanceMode: false,
        requireMfaForStaff: false,
        minPasswordLength: 8,
        maxFailedLoginAttempts: 5,
        sessionTimeoutMinutes: 480,
      }),
    });
    assert.equal(ceoPatchRes.status, 403, 'CEO must stay read-only on system-settings');

    // 6. Inspect periods, newest-first items, plain EN/AM sentences, and ensure zero passwords leaked
    const histRes = await fetch(`${baseUrl}/history/system-settings`, {
      headers: { Authorization: `Bearer ${super1Token}` },
    });
    assert.equal(histRes.status, 200);
    const body = (await histRes.json()) as any;
    const rawJson = JSON.stringify(body);
    assert.ok(
      !rawJson.includes(adminPassword),
      'System settings history must never expose confirmPassword',
    );
    assert.ok(!rawJson.includes('commissionPercent'), 'System settings history must contain no money values');

    assert.equal(body.periods.length, 2);
    // Newest period first
    assert.equal(body.periods[0].maintenanceMode, true);
    assert.equal(body.periods[0].requireMfaForStaff, true);
    assert.equal(body.periods[0].minPasswordLength, '10 chars');
    assert.equal(body.periods[0].maxFailedLoginAttempts, '3 tries');
    assert.equal(body.periods[0].sessionTimeoutMinutes, '240 min');
    assert.equal(body.periods[0].changedByName, 'Biniyam SystemAdmin');
    assert.equal(body.periods[0].isCurrent, true);
    assert.equal(body.periods[0].appliedUntil, null);

    // Previous period ended when Biniyam's change started
    assert.equal(body.periods[1].maintenanceMode, false);
    assert.equal(body.periods[1].appName, 'TarifPay Bahir Dar');
    assert.equal(body.periods[1].isCurrent, false);
    assert.equal(body.periods[1].appliedUntil, body.periods[0].appliedFrom);
    assert.equal(body.periods[1].changedByName, 'Lealem SystemAdmin');

    // Plain sentences (EN & AM)
    assert.equal(body.items.length, 2);
    const newest = body.items[0];
    assert.match(newest.summaryEn, /Maintenance mode changed from Disabled to Enabled/);
    assert.match(newest.summaryEn, /Staff MFA policy changed from Optional to Required/);
    assert.match(newest.summaryEn, /Minimum password length changed from 8 characters to 10 characters/);
    assert.match(newest.summaryEn, /by Biniyam SystemAdmin/);
    assert.match(newest.summaryAm, /የጥገና ሁኔታ/);
    assert.match(newest.summaryAm, /Biniyam SystemAdmin/);

    // Category filters (MAINTENANCE / GENERAL / SECURITY)
    const maintRes = await fetch(
      `${baseUrl}/history/system-settings?category=MAINTENANCE`,
      { headers: { Authorization: `Bearer ${ceoToken}` } },
    );
    const maintBody = (await maintRes.json()) as any;
    assert.equal(maintBody.items.length, 1);
    assert.equal(maintBody.items[0].actorName, 'Biniyam SystemAdmin');

    const genRes = await fetch(
      `${baseUrl}/history/system-settings?category=GENERAL`,
      { headers: { Authorization: `Bearer ${ceoToken}` } },
    );
    const genBody = (await genRes.json()) as any;
    assert.equal(genBody.items.length, 1);
    assert.equal(genBody.items[0].actorName, 'Lealem SystemAdmin');

    // Person filter + Date range filter + Search filter
    const febRes = await fetch(
      `${baseUrl}/history/system-settings?person=${super1.id}&from=2026-02-01&to=2026-02-28&search=Bahir`,
      { headers: { Authorization: `Bearer ${ceoToken}` } },
    );
    const febBody = (await febRes.json()) as any;
    assert.equal(febBody.items.length, 1);
    assert.match(febBody.items[0].summaryEn, /App name changed from TarifPay to TarifPay Bahir Dar/);

    // Pagination
    const page1 = await (
      await fetch(`${baseUrl}/history/system-settings?page=1&pageSize=1`, {
        headers: { Authorization: `Bearer ${super1Token}` },
      })
    ).json() as any;
    assert.equal(page1.items.length, 1);
    assert.equal(page1.totalPages, 2);
    assert.equal(page1.items[0].actorName, 'Biniyam SystemAdmin');

    const page2 = await (
      await fetch(`${baseUrl}/history/system-settings?page=2&pageSize=1`, {
        headers: { Authorization: `Bearer ${super1Token}` },
      })
    ).json() as any;
    assert.equal(page2.items.length, 1);
    assert.equal(page2.items[0].actorName, 'Lealem SystemAdmin');
  } finally {
    server.close();
    for (const [k, orig] of Object.entries(originalPrisma)) {
      (prismaMod.prisma as any)[k] = orig;
    }
  }
});
