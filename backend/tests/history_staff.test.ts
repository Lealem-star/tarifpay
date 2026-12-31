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

function createStaffHistoryHarness() {
  let idSeq = 1;
  const nextId = (prefix: string) => `${prefix}_${idSeq++}`;

  const state: Record<string, RecordMap[]> = {
    adminAccount: [],
    auditLog: [],
    driver: [],
    passenger: [],
  };

  function matchesWhere(row: RecordMap, where?: RecordMap): boolean {
    if (!where) return true;
    for (const [k, cond] of Object.entries(where)) {
      if (cond === undefined) continue;
      if (k === 'OR' && Array.isArray(cond)) {
        if (!cond.some((c) => matchesWhere(row, c))) return false;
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
      async findUnique({ where, select }: any) {
        const row = dbFind(where);
        return row ? pickSelect(row, select) : null;
      },
      async findFirst({ where, orderBy, select }: any = {}) {
        const rows = sortRows(state[table].filter((r) => matchesWhere(r, where)), orderBy);
        return rows[0] ? pickSelect(rows[0], select) : null;
      },
      async findMany({ where, orderBy, select, take }: any = {}) {
        let rows = sortRows(state[table].filter((r) => matchesWhere(r, where)), orderBy);
        if (typeof take === 'number') rows = rows.slice(0, take);
        return rows.map((r) => pickSelect(r, select));
      },
      async count({ where }: any = {}) {
        return state[table].filter((r) => matchesWhere(r, where)).length;
      },
      async create({ data, select }: any) {
        const now = data.createdAt ?? new Date();
        const row: RecordMap = {
          id: data.id ?? nextId(String(table)),
          createdAt: now,
          updatedAt: now,
          ...data,
        };
        state[table].push(row);
        return pickSelect(row, select);
      },
      async update({ where, data, select }: any) {
        const idx = state[table].findIndex((r) => matchesWhere(r, where));
        if (idx === -1) throw new Error(`Not found in ${String(table)}`);
        state[table][idx] = { ...state[table][idx], ...data, updatedAt: new Date() };
        return pickSelect(state[table][idx], select);
      },
    };

    function dbFind(where: RecordMap) {
      return state[table].find((r) => matchesWhere(r, where)) ?? null;
    }
  }

  const delegates = {
    adminAccount: makeDelegate('adminAccount'),
    auditLog: makeDelegate('auditLog'),
    driver: makeDelegate('driver'),
    passenger: makeDelegate('passenger'),
  };

  return {
    ...delegates,
    state,
    async $transaction<T>(fn: (tx: typeof delegates) => Promise<T>): Promise<T> {
      return fn(delegates);
    },
  };
}

const harness = createStaffHistoryHarness();

test('Phase 1 Staff History: role access enforcement, readable EN/AM timeline, masking, & filters', async (t) => {
  const prismaModule = await import('../src/lib/prisma');
  const originalDelegates: Record<string, any> = {};
  for (const k of ['adminAccount', 'auditLog', 'driver', 'passenger', '$transaction']) {
    originalDelegates[k] = (prismaModule.prisma as any)[k];
    (prismaModule.prisma as any)[k] = (harness as any)[k];
  }
  t.after(() => {
    for (const k of Object.keys(originalDelegates)) {
      (prismaModule.prisma as any)[k] = originalDelegates[k];
    }
  });

  const {
    signAdminToken,
    signDriverToken,
    signPassengerToken,
  } = await import('../src/middleware/auth');
  const { errorHandler } = await import('../src/middleware/error');
  const { adminRouter } = await import('../src/routes/admin.routes');

  const app = express();
  app.use(express.json());
  app.use('/api/v1/admin', adminRouter);
  app.use(errorHandler);

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  t.after(() => server.close());
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}/api/v1/admin`;

  const pwHash = await bcrypt.hash('Password123!', 10);
  const t1 = new Date('2026-01-10T08:00:00Z');
  const t2 = new Date('2026-03-15T09:30:00Z');
  const t3 = new Date('2026-05-20T11:00:00Z');

  const superAdmin = await harness.adminAccount.create({
    data: {
      id: 'st_sa',
      userType: 'STAFF',
      fullName: 'Lealem SA',
      phone: '+251934551781',
      email: 'sa@tarifpay.et',
      passwordHash: pwHash,
      role: 'SUPER_ADMIN',
      isActive: true,
      createdAt: t1,
    },
  });
  const ceoUser = await harness.adminAccount.create({
    data: {
      id: 'st_ceo',
      userType: 'STAFF',
      fullName: 'Dawit CEO',
      phone: '+251911223344',
      email: 'ceo@tarifpay.et',
      passwordHash: pwHash,
      role: 'CEO',
      isActive: true,
      createdAt: t2,
    },
  });
  const finUser = await harness.adminAccount.create({
    data: {
      id: 'st_fin',
      userType: 'STAFF',
      fullName: 'Hanna Finance',
      phone: '+251922334455',
      email: 'fin@tarifpay.et',
      passwordHash: pwHash,
      role: 'FINANCE',
      isActive: true,
      createdAt: t2,
    },
  });
  const opsUser = await harness.adminAccount.create({
    data: {
      id: 'st_ops',
      userType: 'STAFF',
      fullName: 'Kebede Ops',
      phone: '+251933445566',
      email: 'ops@tarifpay.et',
      passwordHash: pwHash,
      role: 'OPERATIONS',
      isActive: true,
      createdAt: t1,
    },
  });

  // Legacy script log that replaced an unknown earlier System Admin
  await harness.auditLog.create({
    data: {
      id: 'aud_script',
      actorType: 'SYSTEM',
      actorId: '+25193****781',
      action: 'SUPER_ADMIN_CREATED_BY_SCRIPT',
      status: 'SUCCESS',
      targetType: 'STAFF',
      targetId: superAdmin.id,
      details: 'Created SUPER_ADMIN (Lealem SA); removed 1 previous account(s)',
      createdAt: t1,
    },
  });
  // CEO creation log
  await harness.auditLog.create({
    data: {
      id: 'aud_ceo_create',
      actorType: 'ADMIN',
      actorId: '+25193****781',
      action: 'STAFF_ACCOUNT_CREATED',
      status: 'SUCCESS',
      targetType: 'STAFF',
      targetId: ceoUser.id,
      previousValues: null,
      newValues: JSON.stringify({
        fullName: 'Dawit CEO',
        phone: '+25191****344',
        role: 'CEO',
        isActive: true,
      }),
      createdAt: t2,
    },
  });
  // Role promotion log: Kebede Ops -> Finance -> Deactivated
  await harness.auditLog.create({
    data: {
      id: 'aud_role_chg',
      actorType: 'ADMIN',
      actorId: '+25193****781',
      action: 'STAFF_ACCOUNT_UPDATED',
      status: 'SUCCESS',
      targetType: 'STAFF',
      targetId: opsUser.id,
      previousValues: JSON.stringify({
        role: 'OPERATIONS',
        permissions: ['DASHBOARD_VIEW', 'DRIVERS_VIEW'],
      }),
      newValues: JSON.stringify({
        role: 'FINANCE',
        permissions: ['DASHBOARD_VIEW', 'WITHDRAWALS_RECONCILE'],
      }),
      createdAt: t3,
    },
  });

  // Also seed a money audit row to ensure it NEVER leaks into staff history
  await harness.auditLog.create({
    data: {
      id: 'aud_money_leak_check',
      actorType: 'ADMIN',
      actorId: '+25192****455',
      action: 'COMMISSION_CONFIG_UPDATED',
      status: 'SUCCESS',
      targetType: 'COMMISSION_CONFIG',
      targetId: 'cfg_1',
      details: 'rate=1.00% -> rate=5.00% amount=9999.00',
      createdAt: t3,
    },
  });

  const saToken = signAdminToken(superAdmin.email, 'SUPER_ADMIN', superAdmin.id, superAdmin.phone);
  const ceoToken = signAdminToken(ceoUser.email, 'CEO', ceoUser.id, ceoUser.phone);
  const finToken = signAdminToken(finUser.email, 'FINANCE', finUser.id, finUser.phone);
  const opsToken = signAdminToken(opsUser.email, 'OPERATIONS', opsUser.id, opsUser.phone);
  const driverToken = signDriverToken('drv_1');
  const passengerToken = signPassengerToken('pax_1');

  await t.test('Enforces role access strictly on /history/staff', async () => {
    const unauth = await fetch(`${baseUrl}/history/staff`);
    assert.equal(unauth.status, 401);

    const paxRes = await fetch(`${baseUrl}/history/staff`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    assert.equal(paxRes.status, 403);

    const drvRes = await fetch(`${baseUrl}/history/staff`, {
      headers: { Authorization: `Bearer ${driverToken}` },
    });
    assert.equal(drvRes.status, 403);

    const finRes = await fetch(`${baseUrl}/history/staff`, {
      headers: { Authorization: `Bearer ${finToken}` },
    });
    assert.equal(finRes.status, 403, 'Finance Officer must not read staff history');

    const opsRes = await fetch(`${baseUrl}/history/staff`, {
      headers: { Authorization: `Bearer ${opsToken}` },
    });
    assert.equal(opsRes.status, 403, 'Operational Officer must not read staff history');

    const ceoRes = await fetch(`${baseUrl}/history/staff`, {
      headers: { Authorization: `Bearer ${ceoToken}` },
    });
    assert.equal(ceoRes.status, 200, 'CEO can read staff history');

    const saRes = await fetch(`${baseUrl}/history/staff`, {
      headers: { Authorization: `Bearer ${saToken}` },
    });
    assert.equal(saRes.status, 200, 'System Admin can read staff history');
  });

  await t.test('Returns plain EN/AM sentences, role tenure intervals, "Not recorded" gaps, masked phones, and zero money rows', async () => {
    const res = await fetch(`${baseUrl}/history/staff`, {
      headers: { Authorization: `Bearer ${ceoToken}` },
    });
    const body = await res.json();
    const serialized = JSON.stringify(body);

    assert.equal(serialized.includes('COMMISSION_CONFIG_UPDATED'), false, 'No money audit rows');
    assert.equal(serialized.includes('9999.00'), false, 'No money values');
    assert.equal(serialized.includes('934551781'), false, 'Phones masked');
    assert.equal(serialized.includes('911223344'), false, 'Phones masked');

    // Verify newest-first ordering on items
    const timestamps = body.items.map((i: any) => new Date(i.createdAt).getTime());
    for (let i = 1; i < timestamps.length; i++) {
      assert.ok(timestamps[i - 1] >= timestamps[i], 'Items ordered newest first');
    }

    // Check plain English & Amharic sentences on role change
    const roleItem = body.items.find((i: any) => i.action === 'STAFF_ACCOUNT_UPDATED');
    assert.ok(roleItem);
    assert.ok(roleItem.summaryEn.includes('Operational Officer to Finance Officer'));
    assert.ok(roleItem.summaryEn.includes('Lealem SA'));
    assert.ok(roleItem.summaryAm.includes('የኦፕሬሽን ባለሙያ'));

    // Check role holder tenure records including "Not recorded" replaced System Admin
    const unknownHolder = body.roleHolders.find((h: any) => h.fullName === 'Not recorded');
    assert.ok(unknownHolder, 'Missing pre-script holder explicitly marked Not recorded');
    assert.equal(unknownHolder.startedAt, null);
    assert.equal(unknownHolder.startedAtRecorded, false);

    const ceoHolder = body.roleHolders.find((h: any) => h.role === 'CEO');
    assert.ok(ceoHolder);
    assert.equal(ceoHolder.fullName, 'Dawit CEO');
    assert.equal(ceoHolder.status, 'CURRENT');
    assert.equal(ceoHolder.endedAt, null);

    // Search + role filter + pagination check
    const filteredRes = await fetch(
      `${baseUrl}/history/staff?role=FINANCE&search=Kebede&page=1&pageSize=5`,
      { headers: { Authorization: `Bearer ${saToken}` } },
    );
    const filtered = await filteredRes.json();
    assert.equal(filtered.items.length, 1);
    assert.equal(filtered.items[0].id, 'aud_role_chg');
  });

  await t.test('Mutation endpoints stay blocked for CEO / Finance / Operations (read-only history)', async () => {
    const ceoCreateRes = await fetch(`${baseUrl}/staff`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ceoToken}`,
      },
      body: JSON.stringify({
        fullName: 'Blocked',
        phone: '+251944556677',
        role: 'OPERATIONS',
        password: 'Password123!',
      }),
    });
    assert.equal(ceoCreateRes.status, 403, 'CEO remains strictly read-only on staff');
  });
});
