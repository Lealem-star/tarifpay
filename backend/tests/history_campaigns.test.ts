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

function createCampaignHistoryHarness() {
  let idSeq = 1;
  const nextId = (prefix: string) => `${prefix}_${idSeq++}`;

  const state: Record<string, RecordMap[]> = {
    adminAccount: [],
    auditLog: [],
    campaign: [],
    campaignAuditLog: [],
    campaignDraw: [],
    campaignWinner: [],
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

  function pickSelect(row: RecordMap, select?: RecordMap, include?: RecordMap) {
    if (!select) {
      const out = { ...row };
      if (include?.draws) {
        out.draws = state.campaignDraw.filter((d) => d.campaignId === row.id);
      }
      if (include?.winners) {
        out.winners = state.campaignWinner.filter((w) => w.campaignId === row.id);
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
        };
        state[table].push(row);
        return pickSelect(row, select, include);
      },
    };
  }

  const fakePrisma: Record<string, any> = {
    adminAccount: makeDelegate('adminAccount'),
    auditLog: makeDelegate('auditLog'),
    campaign: makeDelegate('campaign'),
    campaignAuditLog: makeDelegate('campaignAuditLog'),
    campaignDraw: makeDelegate('campaignDraw'),
    campaignWinner: makeDelegate('campaignWinner'),
    driver: makeDelegate('driver'),
    passenger: makeDelegate('passenger'),
    async $transaction<T>(fn: (tx: any) => Promise<T>): Promise<T> {
      return fn(fakePrisma);
    },
  };

  return { state, fakePrisma };
}

test('Phase 6: Campaigns History RBAC, lifecycle stages (created/approved/frozen/drawn/winner verified), EN/AM sentences & filters', async () => {
  const { fakePrisma } = createCampaignHistoryHarness();

  const prismaMod = await import('../src/lib/prisma');
  const originalPrisma: Record<string, any> = {};
  for (const k of [
    'adminAccount',
    'auditLog',
    'campaign',
    'campaignAuditLog',
    'campaignDraw',
    'campaignWinner',
    'driver',
    'passenger',
    '$transaction',
  ]) {
    originalPrisma[k] = (prismaMod.prisma as any)[k];
    (prismaMod.prisma as any)[k] = fakePrisma[k];
  }

  const [{ adminRouter }, { errorHandler }, authMod] = await Promise.all([
    import('../src/routes/admin.routes'),
    import('../src/middleware/error'),
    import('../src/middleware/auth'),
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

    await fakePrisma.driver.create({
      data: {
        id: 'drv_1',
        fullName: 'Kebede Driver',
        phone: '+251911111111',
        driverCode: '111111',
        plateNumber: '3AM11111',
        carModel: 'Bajaji',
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
    const finToken = mkStaffToken(fin);
    const driverToken = authMod.signDriverToken('drv_1');
    const passengerToken = authMod.signPassengerToken('pax_1');

    // Campaign 1 with full audited lifecycle + draw + winner verified + handover
    const camp1 = await fakePrisma.campaign.create({
      data: {
        id: 'camp_1',
        name: 'Pay, Win a Car! Q1',
        code: 'CAR2026Q1',
        status: 'COMPLETED',
        startDate: new Date('2026-02-01T00:00:00Z'),
        endDate: new Date('2026-02-28T23:59:59Z'),
        createdBy: ops.email,
        approvedBy: ceo.email,
        approvedAt: new Date('2026-01-25T10:00:00Z'),
        approvalReference: 'NLA-2026-009',
        approvingAuthority: 'National Lottery Administration',
        createdAt: new Date('2026-01-20T09:00:00Z'),
      },
    });
    await fakePrisma.campaignDraw.create({
      data: {
        id: 'draw_1',
        campaignId: camp1.id,
        participantType: 'PASSENGER',
        drawStatus: 'COMPLETED',
      },
    });
    await fakePrisma.campaignWinner.create({
      data: {
        id: 'win_1',
        campaignId: camp1.id,
        verificationStatus: 'VERIFIED',
        awardStatus: 'HANDED_OVER',
      },
    });

    // Legacy Campaign 2 created/approved without CampaignAuditLog rows
    await fakePrisma.campaign.create({
      data: {
        id: 'camp_legacy',
        name: 'Early Bird Promo',
        code: 'EARLY2025',
        status: 'CLOSED',
        startDate: new Date('2025-12-01T00:00:00Z'),
        endDate: new Date('2025-12-31T23:59:59Z'),
        createdBy: 'legacy-unknown@tarifpay.et',
        approvedBy: null,
        approvedAt: new Date('2025-11-28T10:00:00Z'),
        approvalReference: 'REG-2025-01',
        createdAt: new Date('2025-11-25T09:00:00Z'),
      },
    });

    const auditSeed = [
      {
        id: 'ca_1',
        campaignId: camp1.id,
        adminEmail: ops.email,
        action: 'CAMPAIGN_CREATED',
        entityType: 'Campaign',
        entityId: camp1.id,
        previousValue: null,
        newValue: JSON.stringify({ name: camp1.name, code: camp1.code }),
        createdAt: new Date('2026-01-20T09:00:00Z'),
      },
      {
        id: 'ca_2',
        campaignId: camp1.id,
        adminEmail: ops.email,
        action: 'CAMPAIGN_SUBMITTED_FOR_APPROVAL',
        entityType: 'Campaign',
        entityId: camp1.id,
        previousValue: JSON.stringify({ status: 'DRAFT' }),
        newValue: JSON.stringify({ status: 'PENDING_APPROVAL' }),
        createdAt: new Date('2026-01-21T11:00:00Z'),
      },
      {
        id: 'ca_3',
        campaignId: camp1.id,
        adminEmail: ceo.email,
        action: 'CAMPAIGN_APPROVED',
        entityType: 'Campaign',
        entityId: camp1.id,
        previousValue: JSON.stringify({ status: 'PENDING_APPROVAL' }),
        newValue: JSON.stringify({
          status: 'ACTIVE',
          approvalReference: 'NLA-2026-009',
          approvingAuthority: 'National Lottery Administration',
        }),
        createdAt: new Date('2026-01-25T10:00:00Z'),
      },
      {
        id: 'ca_4',
        campaignId: camp1.id,
        adminEmail: ceo.email,
        action: 'DRAW_POOL_FROZEN',
        entityType: 'CampaignDraw',
        entityId: 'draw_1',
        previousValue: null,
        newValue: JSON.stringify({
          participantType: 'PASSENGER',
          eligibleEntryCount: 1450,
          reserveCount: 2,
        }),
        createdAt: new Date('2026-03-01T09:00:00Z'),
      },
      {
        id: 'ca_5',
        campaignId: camp1.id,
        adminEmail: ceo.email,
        action: 'DRAW_EXECUTED',
        entityType: 'CampaignDraw',
        entityId: 'draw_1',
        previousValue: null,
        newValue: JSON.stringify({
          participantType: 'PASSENGER',
          eligibleEntryCount: 1450,
          selectedEntries: [{ rank: 1, isReserve: false, publicEntryNumber: 'TP-P-0042' }],
        }),
        createdAt: new Date('2026-03-01T14:00:00Z'),
      },
      {
        id: 'ca_6',
        campaignId: camp1.id,
        adminEmail: ceo.email,
        action: 'WINNER_VERIFICATION_UPDATED',
        entityType: 'CampaignWinner',
        entityId: 'win_1',
        previousValue: JSON.stringify({ verificationStatus: 'PENDING_VERIFICATION' }),
        newValue: JSON.stringify({
          verificationStatus: 'VERIFIED',
          publicEntryNumber: 'TP-P-0042',
        }),
        reason: 'National ID verified in person',
        createdAt: new Date('2026-03-02T10:30:00Z'),
      },
      // Automated anti-duplication log should NOT spam lifecycle timeline
      {
        id: 'ca_noise',
        campaignId: camp1.id,
        adminEmail: 'SYSTEM',
        action: 'DUPLICATE_PASSENGER_ENTRY_PREVENTED',
        entityType: 'CampaignEntry',
        entityId: 'tx_dup',
        createdAt: new Date('2026-02-15T12:00:00Z'),
      },
    ];
    for (const row of auditSeed) {
      await fakePrisma.campaignAuditLog.create({ data: row });
    }

    // 1. Strict RBAC on GET /admin/history/campaigns
    for (const [label, headers, expectedStatus] of [
      ['Unauthenticated', {}, 401],
      ['Driver', { Authorization: `Bearer ${driverToken}` }, 403],
      ['Passenger', { Authorization: `Bearer ${passengerToken}` }, 403],
      ['System Admin', { Authorization: `Bearer ${superToken}` }, 403],
      ['Finance', { Authorization: `Bearer ${finToken}` }, 403],
      ['CEO', { Authorization: `Bearer ${ceoToken}` }, 200],
      ['Operations', { Authorization: `Bearer ${opsToken}` }, 200],
    ] as const) {
      const res = await fetch(`${baseUrl}/history/campaigns`, {
        headers: headers as Record<string, string>,
      });
      assert.equal(res.status, expectedStatus, `${label} expected HTTP ${expectedStatus}`);
    }

    // 2. Verify campaign summaries, readable EN/AM sentences, legacy fallback, and no automated entry noise
    const allRes = await fetch(`${baseUrl}/history/campaigns`, {
      headers: { Authorization: `Bearer ${opsToken}` },
    });
    assert.equal(allRes.status, 200);
    const body = (await allRes.json()) as any;

    assert.equal(body.campaigns.length, 2);
    const c1 = body.campaigns.find((c: RecordMap) => c.campaignId === camp1.id);
    assert.equal(c1.createdByName, 'Dawit Ops');
    assert.equal(c1.approvedByName, 'Selam CEO');
    assert.equal(c1.frozenCount, 1);
    assert.equal(c1.drawnCount, 1);
    assert.equal(c1.verifiedWinnersCount, 1);
    assert.equal(c1.awardedWinnersCount, 1);

    const legacyCamp = body.campaigns.find((c: RecordMap) => c.campaignId === 'camp_legacy');
    assert.equal(legacyCamp.approvedByName, 'Not recorded');

    assert.ok(
      !body.items.some((x: RecordMap) => x.action === 'DUPLICATE_PASSENGER_ENTRY_PREVENTED'),
      'Entry deduplication noise must not clutter campaign history',
    );

    const summariesEn = body.items.map((x: RecordMap) => x.summaryEn);
    assert.ok(summariesEn.some((s: string) => /created \(Draft\) by Dawit Ops/.test(s)));
    assert.ok(summariesEn.some((s: string) => /approved.*by Selam CEO.*NLA-2026-009/.test(s)));
    assert.ok(summariesEn.some((s: string) => /Draw pool frozen.*1450 eligible entries/.test(s)));
    assert.ok(summariesEn.some((s: string) => /Draw executed.*TP-P-0042.*by Selam CEO/.test(s)));
    assert.ok(
      summariesEn.some(
        (s: string) =>
          /Winner verification for ticket TP-P-0042.*Pending Verification to Verified by Selam CEO/.test(s) &&
          /National ID verified in person/.test(s),
      ),
    );

    // Amharic sentence check
    assert.match(body.items[0].summaryAm, /TP-P-0042/);
    assert.match(body.items[0].summaryAm, /Selam CEO/);

    // 3. Filters: eventType=DRAW, campaignId, person, date range, pagination
    const drawRes = await fetch(`${baseUrl}/history/campaigns?eventType=DRAW`, {
      headers: { Authorization: `Bearer ${ceoToken}` },
    });
    const drawBody = (await drawRes.json()) as any;
    assert.equal(drawBody.items.length, 2);

    const opsOnly = await fetch(
      `${baseUrl}/history/campaigns?campaignId=${camp1.id}&person=${ops.id}&from=2026-01-20&to=2026-01-22`,
      { headers: { Authorization: `Bearer ${ceoToken}` } },
    );
    const opsBody = (await opsOnly.json()) as any;
    assert.equal(opsBody.items.length, 2);

    const p1 = (await (
      await fetch(`${baseUrl}/history/campaigns?campaignId=${camp1.id}&page=1&pageSize=2`, {
        headers: { Authorization: `Bearer ${opsToken}` },
      })
    ).json()) as any;
    assert.equal(p1.items.length, 2);
    assert.equal(p1.totalPages, 3);
  } finally {
    server.close();
    for (const [k, orig] of Object.entries(originalPrisma)) {
      (prismaMod.prisma as any)[k] = orig;
    }
  }
});
