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

function createMoneyHistoryHarness() {
  let idSeq = 1;
  const nextId = (prefix: string) => `${prefix}_${idSeq++}`;

  const state: Record<string, RecordMap[]> = {
    adminAccount: [],
    auditLog: [],
    commissionConfig: [],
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
        if ('startsWith' in cond) {
          if (typeof val !== 'string' || !val.startsWith(String(cond.startsWith))) {
            return false;
          }
        }
        if ('contains' in cond) {
          if (
            typeof val !== 'string' ||
            !val.toLowerCase().includes(String(cond.contains).toLowerCase())
          ) {
            return false;
          }
        }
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

  function resolveWithIncludes(row: RecordMap, include?: RecordMap): RecordMap {
    const out = { ...row };
    if (!include) return out;
    if (include.updatedBy) {
      const staff = row.updatedById
        ? state.adminAccount.find((a) => a.id === row.updatedById) ?? null
        : null;
      out.updatedBy = staff
        ? {
            id: staff.id,
            fullName: staff.fullName,
            phone: staff.phone,
            role: staff.role,
          }
        : null;
    }
    return out;
  }

  function pickSelect(row: RecordMap, select?: RecordMap, include?: RecordMap) {
    if (!select) return resolveWithIncludes(row, include);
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
    commissionConfig: makeDelegate('commissionConfig'),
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

test('Phase 2: Money Settings History RBAC, effective periods, readable sentences, and Admin non-money isolation', async () => {
  const { state, fakePrisma } = createMoneyHistoryHarness();

  const prismaMod = await import('../src/lib/prisma');
  const originalPrisma: Record<string, any> = {};
  for (const k of ['adminAccount', 'auditLog', 'commissionConfig', 'driver', 'passenger', '$transaction']) {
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
    const hash = await bcrypt.hash('TestPass123!', 4);
    const createdT0 = new Date('2026-01-01T08:00:00Z');

    const superAdmin = await fakePrisma.adminAccount.create({
      data: {
        id: 'staff_super',
        fullName: 'Abebe Admin',
        phone: '+251911000001',
        email: 'admin@tarifpay.et',
        role: 'SUPER_ADMIN',
        isActive: true,
        passwordHash: hash,
        createdAt: createdT0,
      },
    });
    const ceo = await fakePrisma.adminAccount.create({
      data: {
        id: 'staff_ceo',
        fullName: 'Selam CEO',
        phone: '+251911000002',
        email: 'ceo@tarifpay.et',
        role: 'CEO',
        isActive: true,
        passwordHash: hash,
        createdAt: createdT0,
      },
    });
    const ops = await fakePrisma.adminAccount.create({
      data: {
        id: 'staff_ops',
        fullName: 'Dawit Ops',
        phone: '+251911000003',
        email: 'ops@tarifpay.et',
        role: 'OPERATIONS',
        isActive: true,
        passwordHash: hash,
        createdAt: createdT0,
      },
    });
    const finance1 = await fakePrisma.adminAccount.create({
      data: {
        id: 'staff_fin1',
        fullName: 'Mekdes Finance',
        phone: '+251911000004',
        email: 'fin1@tarifpay.et',
        role: 'FINANCE',
        isActive: true,
        passwordHash: hash,
        createdAt: createdT0,
      },
    });
    const finance2 = await fakePrisma.adminAccount.create({
      data: {
        id: 'staff_fin2',
        fullName: 'Hanna Finance',
        phone: '+251911000005',
        email: 'fin2@tarifpay.et',
        role: 'FINANCE',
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

    const superToken = mkStaffToken(superAdmin);
    const ceoToken = mkStaffToken(ceo);
    const opsToken = mkStaffToken(ops);
    const finToken = mkStaffToken(finance1);
    const fin2Token = mkStaffToken(finance2);
    const driverToken = authMod.signDriverToken('drv_1');
    const passengerToken = authMod.signPassengerToken('pax_1');

    // 1. Legacy fallback when CommissionConfig exists with zero audit rows
    await fakePrisma.commissionConfig.create({
      data: {
        id: 'cfg_1',
        isConfigured: true,
        commissionPercent: 4,
        addispaySharePercent: 0,
        tarifpaySharePercent: 4,
        withdrawalsEnabled: false,
        minWithdrawalBirr: 50,
        maxWithdrawalBirr: 25000,
        dailyWithdrawalLimitBirr: 50000,
        updatedById: null,
        updatedAt: new Date('2026-01-05T09:00:00Z'),
      },
    });

    const legacyHistory = await historyMod.getMoneySettingsHistory({});
    assert.equal(legacyHistory.periods.length, 1);
    assert.equal(legacyHistory.periods[0].commissionPercent, '4.00%');
    assert.equal(legacyHistory.periods[0].changedByName, 'Not recorded');
    assert.equal(legacyHistory.periods[0].isCurrent, true);

    // 2. Finance changes config twice -> creates transactional audit rows with old->new values & reason
    const rUpdate1 = await fetch(`${baseUrl}/commission-config`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${finToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        commissionPercent: 5,
        withdrawalsEnabled: true,
        minWithdrawalBirr: 100,
        maxWithdrawalBirr: 30000,
        dailyWithdrawalLimitBirr: 60000,
        reason: 'Q1 launch policy',
      }),
    });
    assert.equal(rUpdate1.status, 200);

    // Backdate first log cleanly so ordering & date filters are deterministic
    state.auditLog[0].createdAt = new Date('2026-02-01T10:00:00Z');

    const rUpdate2 = await fetch(`${baseUrl}/commission-config`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${fin2Token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        commissionPercent: 6,
        withdrawalsEnabled: false,
        minWithdrawalBirr: 100,
        maxWithdrawalBirr: 30000,
        dailyWithdrawalLimitBirr: 60000,
        reason: 'Temporary payout freeze',
      }),
    });
    assert.equal(rUpdate2.status, 200);
    state.auditLog[1].createdAt = new Date('2026-03-10T11:30:00Z');

    // Add non-money and money audit logs to verify System Admin audit-log isolation
    await fakePrisma.auditLog.create({
      data: {
        id: 'log_staff',
        actorType: 'ADMIN',
        actorId: superAdmin.phone,
        action: 'STAFF_ACCOUNT_CREATED',
        status: 'SUCCESS',
        targetType: 'STAFF',
        targetId: finance2.id,
        details: 'Created Hanna Finance',
        createdAt: new Date('2026-03-11T09:00:00Z'),
      },
    });
    await fakePrisma.auditLog.create({
      data: {
        id: 'log_wd',
        actorType: 'ADMIN',
        actorId: finance1.phone,
        action: 'WITHDRAWAL_APPROVED',
        status: 'SUCCESS',
        targetType: 'WITHDRAWAL',
        targetId: 'tx_1',
        details: 'Approved withdrawal of 5000 ETB',
        createdAt: new Date('2026-03-11T10:00:00Z'),
      },
    });

    // 3. Verify strict RBAC on GET /admin/history/money-settings
    for (const [label, headers, expectedStatus] of [
      ['Unauthenticated', {}, 401],
      ['Driver', { Authorization: `Bearer ${driverToken}` }, 403],
      ['Passenger', { Authorization: `Bearer ${passengerToken}` }, 403],
      ['System Admin', { Authorization: `Bearer ${superToken}` }, 403],
      ['Operations', { Authorization: `Bearer ${opsToken}` }, 403],
      ['CEO', { Authorization: `Bearer ${ceoToken}` }, 200],
      ['Finance', { Authorization: `Bearer ${finToken}` }, 200],
    ] as const) {
      const res = await fetch(`${baseUrl}/history/money-settings`, {
        headers: headers as Record<string, string>,
      });
      assert.equal(res.status, expectedStatus, `${label} expected HTTP ${expectedStatus}`);
    }

    // 4. Verify CEO is strictly read-only (cannot mutate commission config)
    const ceoPatchRes = await fetch(`${baseUrl}/commission-config`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${ceoToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        commissionPercent: 2,
        withdrawalsEnabled: true,
        minWithdrawalBirr: 50,
        maxWithdrawalBirr: 10000,
        dailyWithdrawalLimitBirr: 20000,
      }),
    });
    assert.equal(ceoPatchRes.status, 403, 'CEO must remain read-only on commission-config');

    // 5. Verify System Admin cannot see money audit rows in GET /admin/audit-logs
    const superAuditRes = await fetch(`${baseUrl}/audit-logs`, {
      headers: { Authorization: `Bearer ${superToken}` },
    });
    assert.equal(superAuditRes.status, 200);
    const superAuditJson = (await superAuditRes.json()) as RecordMap;
    const superActions = superAuditJson.items.map((x: RecordMap) => x.action);
    assert.ok(superActions.includes('STAFF_ACCOUNT_CREATED'));
    assert.ok(
      !superActions.includes('COMMISSION_CONFIG_UPDATED'),
      'System Admin must not see COMMISSION_CONFIG_UPDATED in audit-logs',
    );
    assert.ok(
      !superActions.includes('WITHDRAWAL_APPROVED'),
      'System Admin must not see WITHDRAWAL_APPROVED in audit-logs',
    );

    // 6. Verify periods, newest-first order, plain EN/AM sentences, reasons, and filters
    const finHistoryRes = await fetch(`${baseUrl}/history/money-settings`, {
      headers: { Authorization: `Bearer ${finToken}` },
    });
    assert.equal(finHistoryRes.status, 200);
    const body = (await finHistoryRes.json()) as any;

    assert.equal(body.periods.length, 2);
    // Newest period first (6.00% is Current)
    assert.equal(body.periods[0].commissionPercent, '6.00%');
    assert.equal(body.periods[0].withdrawalsEnabled, false);
    assert.equal(body.periods[0].minWithdrawalBirr, '100.00 Birr');
    assert.equal(body.periods[0].isCurrent, true);
    assert.equal(body.periods[0].appliedUntil, null);
    assert.equal(body.periods[0].changedByName, 'Hanna Finance');
    assert.equal(body.periods[0].reason, 'Temporary payout freeze');

    // Previous period (5.00%) ended when Hanna's update started
    assert.equal(body.periods[1].commissionPercent, '5.00%');
    assert.equal(body.periods[1].isCurrent, false);
    assert.equal(body.periods[1].appliedUntil, body.periods[0].appliedFrom);
    assert.equal(body.periods[1].changedByName, 'Mekdes Finance');

    // Plain sentences (EN & AM)
    assert.equal(body.items.length, 2);
    const newestItem = body.items[0];
    assert.match(newestItem.summaryEn, /Commission rate changed from 5\.00% to 6\.00%/);
    assert.match(newestItem.summaryEn, /Driver withdrawals changed from Enabled to Paused/);
    assert.match(newestItem.summaryEn, /by Hanna Finance/);
    assert.match(newestItem.summaryEn, /Reason: Temporary payout freeze/);
    assert.match(newestItem.summaryAm, /Hanna Finance/);
    assert.match(newestItem.summaryAm, /ምክንያት፡ Temporary payout freeze/);

    // Person filter (Mekdes Finance)
    const personRes = await fetch(
      `${baseUrl}/history/money-settings?person=${finance1.id}`,
      { headers: { Authorization: `Bearer ${ceoToken}` } },
    );
    const personBody = (await personRes.json()) as any;
    assert.equal(personBody.items.length, 1);
    assert.equal(personBody.items[0].actorName, 'Mekdes Finance');

    // Search + Date range filter
    const febRes = await fetch(
      `${baseUrl}/history/money-settings?from=2026-02-01&to=2026-02-28&search=Q1`,
      { headers: { Authorization: `Bearer ${ceoToken}` } },
    );
    const febBody = (await febRes.json()) as any;
    assert.equal(febBody.items.length, 1);
    assert.match(febBody.items[0].summaryEn, /4\.00% to 5\.00%/);

    // Pagination
    const page1Res = await fetch(
      `${baseUrl}/history/money-settings?page=1&pageSize=1`,
      { headers: { Authorization: `Bearer ${finToken}` } },
    );
    const page1 = (await page1Res.json()) as any;
    assert.equal(page1.items.length, 1);
    assert.equal(page1.totalPages, 2);
    assert.equal(page1.items[0].actorName, 'Hanna Finance');

    const page2Res = await fetch(
      `${baseUrl}/history/money-settings?page=2&pageSize=1`,
      { headers: { Authorization: `Bearer ${finToken}` } },
    );
    const page2 = (await page2Res.json()) as any;
    assert.equal(page2.items.length, 1);
    assert.equal(page2.items[0].actorName, 'Mekdes Finance');
  } finally {
    server.close();
    for (const [k, orig] of Object.entries(originalPrisma)) {
      (prismaMod.prisma as any)[k] = orig;
    }
  }
});
