import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import { Prisma } from '@prisma/client';
import bcrypt from 'bcryptjs';

// Guard against ever running tests against production DATABASE_URL
if (process.env.TEST_DATABASE_URL) {
  if (
    process.env.PRODUCTION_DATABASE_URL &&
    process.env.TEST_DATABASE_URL === process.env.PRODUCTION_DATABASE_URL
  ) {
    throw new Error('Refusing to run tests against production database.');
  }
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
} else {
  // Ensure env.ts validates without touching any remote database when running isolated tests
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL =
    process.env.DATABASE_URL || 'mysql://test:test@127.0.0.1:3306/tarifpay_test';
}

type RecordMap = Record<string, any>;

/**
 * Concurrency-aware transactional Prisma test double that models MySQL/InnoDB
 * row-level write serialization, rollback on error, conditional updateMany guards,
 * Decimal arithmetic, and unique idempotencyKey constraint (P2002).
 * Also verifies the compiled backend routes/services end-to-end without touching production TiDB.
 */
function createTransactionalPrismaHarness() {
  let idSeq = 1;
  const nextId = (prefix: string) => `${prefix}_${idSeq++}_${crypto.randomBytes(2).toString('hex')}`;

  const state: Record<string, RecordMap[]> = {
    commissionConfig: [],
    driver: [],
    passenger: [],
    trip: [],
    paymentOrder: [],
    transaction: [],
    campaign: [],
    campaignEntry: [],
    campaignEntryEvent: [],
    campaignAuditLog: [],
    refundRequest: [],
    auditLog: [],
    adminAccount: [],
  };

  let lockChain: Promise<void> = Promise.resolve();

  function cloneState(src: typeof state): typeof state {
    return Object.fromEntries(
      Object.entries(src).map(([k, rows]) => [
        k,
        rows.map((r) => ({ ...r })),
      ]),
    );
  }

  function toNum(v: unknown): number {
    if (v instanceof Prisma.Decimal) return Number(v.toFixed(2));
    if (typeof v === 'number') return v;
    if (typeof v === 'string') return Number(v);
    return 0;
  }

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
      if (typeof cond === 'object' && !(cond instanceof Date) && !(cond instanceof Prisma.Decimal)) {
        if ('in' in cond && Array.isArray(cond.in)) {
          if (!cond.in.includes(val)) return false;
        }
        if ('not' in cond) {
          if (val === cond.not) return false;
        }
        if ('gte' in cond) {
          const lhs = val instanceof Date ? val.getTime() : toNum(val);
          const rhs = cond.gte instanceof Date ? cond.gte.getTime() : toNum(cond.gte);
          if (lhs < rhs) return false;
        }
        if ('lte' in cond) {
          const lhs = val instanceof Date ? val.getTime() : toNum(val);
          const rhs = cond.lte instanceof Date ? cond.lte.getTime() : toNum(cond.lte);
          if (lhs > rhs) return false;
        }
        if ('gt' in cond) {
          const lhs = val instanceof Date ? val.getTime() : toNum(val);
          const rhs = cond.gt instanceof Date ? cond.gt.getTime() : toNum(cond.gt);
          if (lhs <= rhs) return false;
        }
      } else {
        if (cond instanceof Prisma.Decimal) {
          if (toNum(val) !== toNum(cond)) return false;
        } else if (val !== cond) {
          return false;
        }
      }
    }
    return true;
  }

  function applyData(row: RecordMap, data: RecordMap): RecordMap {
    const next = { ...row };
    for (const [k, v] of Object.entries(data)) {
      if (v === undefined) continue;
      if (v && typeof v === 'object' && !(v instanceof Date) && !(v instanceof Prisma.Decimal)) {
        if ('increment' in v) {
          const cur = toNum(next[k]);
          const delta = toNum(v.increment);
          next[k] = next[k] instanceof Prisma.Decimal
            ? new Prisma.Decimal((cur + delta).toFixed(2))
            : cur + delta;
          continue;
        }
        if ('decrement' in v) {
          const cur = toNum(next[k]);
          const delta = toNum(v.decrement);
          next[k] = next[k] instanceof Prisma.Decimal
            ? new Prisma.Decimal((cur - delta).toFixed(2))
            : cur - delta;
          continue;
        }
      }
      next[k] = v;
    }
    next.updatedAt = new Date();
    return next;
  }

  function buildDelegates(db: typeof state) {
    function makeDelegate(table: keyof typeof state, uniqueFields: string[] = ['id']) {
      return {
        async findUnique({ where, include, select }: any) {
          const row = db[table].find((r) => matchesWhere(r, where));
          if (!row) return null;
          return attachRelations(table, row, db, include, select);
        },
        async findUniqueOrThrow(args: any) {
          const row = await this.findUnique(args);
          if (!row) throw new Error(`${String(table)} not found`);
          return row;
        },
        async findFirst({ where, orderBy, include, select }: any = {}) {
          let rows = db[table].filter((r) => matchesWhere(r, where));
          if (orderBy) {
            rows = sortRows(rows, orderBy);
          }
          const row = rows[0];
          if (!row) return null;
          return attachRelations(table, row, db, include, select);
        },
        async findMany({ where, orderBy, include, select, take }: any = {}) {
          let rows = db[table].filter((r) => matchesWhere(r, where));
          if (orderBy) rows = sortRows(rows, orderBy);
          if (typeof take === 'number') rows = rows.slice(0, take);
          return rows.map((r) => attachRelations(table, r, db, include, select));
        },
        async count({ where }: any = {}) {
          return db[table].filter((r) => matchesWhere(r, where)).length;
        },
        async aggregate({ where, _sum }: any = {}) {
          const rows = db[table].filter((r) => matchesWhere(r, where));
          const sumOut: Record<string, Prisma.Decimal | null> = {};
          if (_sum) {
            for (const field of Object.keys(_sum)) {
              if (_sum[field]) {
                const total = rows.reduce((acc, r) => acc + toNum(r[field] ?? 0), 0);
                sumOut[field] = new Prisma.Decimal(total.toFixed(2));
              }
            }
          }
          return { _sum: sumOut };
        },
        async create({ data, include, select }: any) {
          for (const uf of uniqueFields) {
            if (data[uf] !== undefined && data[uf] !== null) {
              const dup = db[table].find((r) => r[uf] === data[uf]);
              if (dup) {
                throw new Prisma.PrismaClientKnownRequestError(
                  `Unique constraint failed on ${uf}`,
                  { code: 'P2002', clientVersion: '6.19.3' },
                );
              }
            }
          }
          const now = new Date();
          const row: RecordMap = {
            id: nextId(String(table)),
            createdAt: now,
            updatedAt: now,
            ...(table === 'transaction'
              ? {
                  balanceRestoredAt: null,
                  processedAt: null,
                  completedAt: null,
                  failureReason: null,
                  reference: null,
                }
              : {}),
            ...data,
          };
          // Normalize numeric defaults matching schema
          if (table === 'driver' && row.balance !== undefined && !(row.balance instanceof Prisma.Decimal)) {
            row.balance = new Prisma.Decimal(Number(row.balance).toFixed(2));
          }
          if (table === 'driver' && row.totalIncome !== undefined && !(row.totalIncome instanceof Prisma.Decimal)) {
            row.totalIncome = new Prisma.Decimal(Number(row.totalIncome).toFixed(2));
          }
          db[table].push(row);
          return attachRelations(table, row, db, include, select);
        },
        async update({ where, data, include, select }: any) {
          const idx = db[table].findIndex((r) => matchesWhere(r, where));
          if (idx === -1) throw new Error(`Record not found in ${String(table)}`);
          const updated = applyData(db[table][idx], data);
          db[table][idx] = updated;
          return attachRelations(table, updated, db, include, select);
        },
        async updateMany({ where, data }: any) {
          let count = 0;
          db[table] = db[table].map((r) => {
            if (matchesWhere(r, where)) {
              count += 1;
              return applyData(r, data);
            }
            return r;
          });
          return { count };
        },
      };
    }

    return {
      commissionConfig: makeDelegate('commissionConfig', ['id']),
      driver: makeDelegate('driver', ['id', 'driverCode', 'phone']),
      passenger: makeDelegate('passenger', ['id', 'externalId']),
      trip: makeDelegate('trip', ['id']),
      paymentOrder: makeDelegate('paymentOrder', ['id', 'merchOrderId']),
      transaction: makeDelegate('transaction', ['id', 'idempotencyKey']),
      campaign: makeDelegate('campaign', ['id', 'code']),
      campaignEntry: makeDelegate('campaignEntry', ['id']),
      campaignEntryEvent: makeDelegate('campaignEntryEvent', ['id']),
      campaignAuditLog: makeDelegate('campaignAuditLog', ['id']),
      refundRequest: makeDelegate('refundRequest', ['id']),
      auditLog: makeDelegate('auditLog', ['id']),
      adminAccount: makeDelegate('adminAccount', ['id', 'phone', 'email']),
    };
  }

  function sortRows(rows: RecordMap[], orderBy: any): RecordMap[] {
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

  function attachRelations(
    table: keyof typeof state,
    row: RecordMap,
    db: typeof state,
    include?: RecordMap,
    select?: RecordMap,
  ) {
    const out: RecordMap = { ...row };
    if (include) {
      if (include.driver && row.driverId) {
        out.driver = db.driver.find((d) => d.id === row.driverId) ?? null;
      }
      if (include.passenger && row.passengerId) {
        out.passenger = db.passenger.find((p) => p.id === row.passengerId) ?? null;
      }
      if (include.route) out.route = null;
      if (include.updatedBy && row.updatedById) {
        out.updatedBy = db.adminAccount.find((a) => a.id === row.updatedById) ?? null;
      }
      if (include.requestedBy && row.requestedById) {
        out.requestedBy = db.adminAccount.find((a) => a.id === row.requestedById) ?? null;
      }
      if (include.reviewedBy && row.reviewedById) {
        out.reviewedBy = db.adminAccount.find((a) => a.id === row.reviewedById) ?? null;
      }
      if (include.completedBy && row.completedById) {
        out.completedBy = db.adminAccount.find((a) => a.id === row.completedById) ?? null;
      }
    }
    if (select) {
      const picked: RecordMap = {};
      for (const k of Object.keys(select)) {
        if (select[k]) picked[k] = out[k];
      }
      return picked;
    }
    return out;
  }

  const rootDelegates = buildDelegates(state);

  const client: any = {
    ...rootDelegates,
    state,
    async $transaction<T>(fn: (tx: any) => Promise<T>): Promise<T> {
      // Queue transactions sequentially to model InnoDB row locks across concurrent Promise.all
      const prev = lockChain;
      let release!: () => void;
      lockChain = new Promise<void>((r) => {
        release = r;
      });
      await prev;
      const snapshot = cloneState(state);
      try {
        const txDelegates = buildDelegates(state);
        const result = await fn(txDelegates);
        return result;
      } catch (err) {
        // Atomic rollback on error
        for (const key of Object.keys(state)) {
          state[key] = snapshot[key];
        }
        throw err;
      } finally {
        release();
      }
    },
  };

  return client;
}

const mockPrisma = createTransactionalPrismaHarness();
(globalThis as any).__prisma__ = mockPrisma;

// Synchronous require after binding global.__prisma__ (CJS compatible)
/* eslint-disable @typescript-eslint/no-require-imports */
const { calculateCommissionBreakdown, validateCommissionInput } = require(
  '../src/services/commission.service',
);
const {
  requestDriverWithdrawal,
  transitionWithdrawalStatus,
  markWithdrawalGatewayTimeout,
} = require('../src/services/withdrawal.service');
const {
  createRefundRequest,
  approveRefundRequest,
  completeRefundRequest,
} = require('../src/services/refund.service');
const { adminCampaignsRouter } = require(
  '../src/routes/adminCampaigns.routes',
);

async function seedDriverAndConfig(balanceAmount: number) {
  mockPrisma.state.commissionConfig = [];
  mockPrisma.state.driver = [];
  mockPrisma.state.passenger = [];
  mockPrisma.state.trip = [];
  mockPrisma.state.paymentOrder = [];
  mockPrisma.state.transaction = [];
  mockPrisma.state.campaign = [];
  mockPrisma.state.campaignEntry = [];
  mockPrisma.state.campaignEntryEvent = [];
  mockPrisma.state.campaignAuditLog = [];
  mockPrisma.state.refundRequest = [];
  mockPrisma.state.adminAccount = [];

  await mockPrisma.commissionConfig.create({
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

  const pinHash = await bcrypt.hash('123456', 4);
  const driver = await mockPrisma.driver.create({
    data: {
      driverCode: '380058',
      fullName: 'Abebe Bikila',
      phone: '911223344',
      pinHash,
      carModel: 'Minibus',
      plateNumber: '3AM12345',
      isVerified: true,
      isSuspended: false,
      balance: new Prisma.Decimal(balanceAmount.toFixed(2)),
      totalIncome: new Prisma.Decimal(balanceAmount.toFixed(2)),
      payoutAccountType: 'TELEBIRR',
      payoutAccountNumber: '0911223344',
      payoutAccountName: 'Abebe Bikila',
      payoutUpdatedAt: new Date(),
    },
  });

  return driver;
}

test('Stage (b): HALF_UP Decimal commission arithmetic and 100% share validation', () => {
  const b1 = calculateCommissionBreakdown(100, {
    isConfigured: true,
    commissionPercent: 5,
    addispaySharePercent: 40,
    tarifpaySharePercent: 60,
  });
  assert.equal(b1.grossAmount.toFixed(2), '100.00');
  assert.equal(b1.commissionAmount.toFixed(2), '5.00');
  assert.equal(b1.addispayShareAmount.toFixed(2), '2.00');
  assert.equal(b1.tarifpayShareAmount.toFixed(2), '3.00');
  assert.equal(b1.driverNet.toFixed(2), '95.00');

  assert.throws(() =>
    validateCommissionInput({
      commissionPercent: 5,
      addispaySharePercent: 45,
      tarifpaySharePercent: 54.99,
      withdrawalsEnabled: true,
      minWithdrawalBirr: 50,
      maxWithdrawalBirr: 500,
      dailyWithdrawalLimitBirr: 1000,
    }),
  );
});

test('Stage (c) #1: Two simultaneous withdrawals cannot overdraw balance', async () => {
  const driver = await seedDriverAndConfig(1000);

  const [r1, r2] = await Promise.allSettled([
    requestDriverWithdrawal({
      driverId: driver.id,
      amount: 600,
      pin: '123456',
      idempotencyKey: 'sim-withdraw-key-0001',
    }),
    requestDriverWithdrawal({
      driverId: driver.id,
      amount: 600,
      pin: '123456',
      idempotencyKey: 'sim-withdraw-key-0002',
    }),
  ]);

  const fulfilled = [r1, r2].filter((r) => r.status === 'fulfilled');
  const rejected = [r1, r2].filter((r) => r.status === 'rejected');

  assert.equal(fulfilled.length, 1);
  assert.equal(rejected.length, 1);
  assert.equal(mockPrisma.state.transaction.length, 1);

  const freshDriver = await mockPrisma.driver.findUnique({ where: { id: driver.id } });
  assert.equal(Number(freshDriver.balance), 400);
});

test('Stage (c) #2: Repeated idempotencyKey returns replay and debits only once', async () => {
  const driver = await seedDriverAndConfig(1000);

  const first = await requestDriverWithdrawal({
    driverId: driver.id,
    amount: 250,
    pin: '123456',
    idempotencyKey: 'repeat-idem-key-0001',
  });
  const second = await requestDriverWithdrawal({
    driverId: driver.id,
    amount: 250,
    pin: '123456',
    idempotencyKey: 'repeat-idem-key-0001',
  });

  assert.equal(first.idempotentReplay, false);
  assert.equal(second.idempotentReplay, true);
  assert.equal(first.transaction.id, second.transaction.id);
  assert.equal(mockPrisma.state.transaction.length, 1);

  const freshDriver = await mockPrisma.driver.findUnique({ where: { id: driver.id } });
  assert.equal(Number(freshDriver.balance), 750);
});

test('Stage (c) #3: Payout timeout holds PROCESSING without restoring balance; FAILED restores only once', async () => {
  const driver = await seedDriverAndConfig(1000);

  const wd = await requestDriverWithdrawal({
    driverId: driver.id,
    amount: 300,
    pin: '123456',
    idempotencyKey: 'timeout-key-0001',
  });

  const timedOut = await markWithdrawalGatewayTimeout({
    transactionId: wd.transaction.id,
    timeoutNote: 'AddisPay gateway timeout 504',
  });
  assert.equal(timedOut.status, 'PROCESSING');
  assert.equal(timedOut.balanceRestoredAt, null);

  const afterTimeoutDriver = await mockPrisma.driver.findUnique({ where: { id: driver.id } });
  assert.equal(Number(afterTimeoutDriver.balance), 700);

  // Marking COMPLETED without transfer reference is rejected
  await assert.rejects(
    () =>
      transitionWithdrawalStatus({
        transactionId: wd.transaction.id,
        status: 'COMPLETED',
        reference: '',
      }),
    /reference/i,
  );

  // Verify two concurrent FAILED transitions restore balance only ONCE
  const [f1, f2] = await Promise.allSettled([
    transitionWithdrawalStatus({
      transactionId: wd.transaction.id,
      status: 'FAILED',
      reason: 'Confirmed gateway rejection',
    }),
    transitionWithdrawalStatus({
      transactionId: wd.transaction.id,
      status: 'FAILED',
      reason: 'Duplicate failure webhook',
    }),
  ]);

  assert.equal([f1, f2].filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal([f1, f2].filter((r) => r.status === 'rejected').length, 1);

  const restoredDriver = await mockPrisma.driver.findUnique({ where: { id: driver.id } });
  assert.equal(Number(restoredDriver.balance), 1000);
});

test('Stage (d) #4: Direct campaign refund endpoint removed; self-approval blocked & double refund approval rejected', async () => {
  const driver = await seedDriverAndConfig(95);

  // Ensure legacy direct refund endpoint is completely absent
  const legacyRefundRoute = adminCampaignsRouter.stack.find(
    (layer: any) => layer.route?.path === '/orders/:merchOrderId/refund',
  );
  assert.equal(legacyRefundRoute, undefined);

  const opsRequester = await mockPrisma.adminAccount.create({
    data: { fullName: 'Operational Officer', phone: '+251911000001', passwordHash: 'x', role: 'OPERATIONS' },
  });
  const finance1 = await mockPrisma.adminAccount.create({
    data: { fullName: 'Finance Officer One', phone: '+251911000002', passwordHash: 'x', role: 'FINANCE' },
  });
  const finance2 = await mockPrisma.adminAccount.create({
    data: { fullName: 'CEO Reviewer', phone: '+251911000003', passwordHash: 'x', role: 'CEO' },
  });

  const passenger = await mockPrisma.passenger.create({
    data: { externalId: 'web_911998877', fullName: 'Hana Tesfaye', phone: '911998877', totalSpent: new Prisma.Decimal('100.00') },
  });
  const trip = await mockPrisma.trip.create({
    data: { driverId: driver.id, status: 'ACTIVE', seatCount: 5, totalPaid: new Prisma.Decimal('100.00'), ridersCount: 1 },
  });
  const order = await mockPrisma.paymentOrder.create({
    data: {
      merchOrderId: 'AP_REFUND_TEST_01',
      driverId: driver.id,
      tripId: trip.id,
      passengerId: passenger.id,
      seatNumber: 1,
      amount: new Prisma.Decimal('100.00'),
      status: 'PAID',
      refundedAmount: new Prisma.Decimal('0.00'),
    },
  });
  await mockPrisma.transaction.create({
    data: {
      driverId: driver.id,
      tripId: trip.id,
      passengerId: passenger.id,
      type: 'FARE',
      status: 'COMPLETED',
      amount: new Prisma.Decimal('95.00'),
      grossAmount: new Prisma.Decimal('100.00'),
      commissionAmount: new Prisma.Decimal('5.00'),
      addispayShareAmount: new Prisma.Decimal('2.00'),
      tarifpayShareAmount: new Prisma.Decimal('3.00'),
      reference: order.merchOrderId,
    },
  });

  const reqCreated = await createRefundRequest({
    merchOrderId: order.merchOrderId,
    reason: 'Passenger double-charged on seat 1',
    requestedById: opsRequester.id,
  });

  // Self-approval must fail
  await assert.rejects(
    () => approveRefundRequest({ requestId: reqCreated.id, reviewerId: opsRequester.id }),
    /cannot approve your own/i,
  );

  // Concurrent double approval must succeed exactly once
  const [a1, a2] = await Promise.allSettled([
    approveRefundRequest({ requestId: reqCreated.id, reviewerId: finance1.id }),
    approveRefundRequest({ requestId: reqCreated.id, reviewerId: finance2.id }),
  ]);

  assert.equal([a1, a2].filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal([a1, a2].filter((r) => r.status === 'rejected').length, 1);

  const freshDriver = await mockPrisma.driver.findUnique({ where: { id: driver.id } });
  assert.equal(Number(freshDriver.balance), 0);
});

test('Stage (d) #5: Refund after driver already withdrew records negative shortfall, blocks withdrawals, invalidates entries, and requires transferReference', async () => {
  const driver = await seedDriverAndConfig(95);

  const opsRequester = await mockPrisma.adminAccount.create({
    data: { fullName: 'Operational Officer', phone: '+251911000011', passwordHash: 'x', role: 'OPERATIONS' },
  });
  const finance = await mockPrisma.adminAccount.create({
    data: { fullName: 'Finance Officer', phone: '+251911000012', passwordHash: 'x', role: 'FINANCE' },
  });
  const passenger = await mockPrisma.passenger.create({
    data: { externalId: 'web_922334455', fullName: 'Dawit Abebe', phone: '922334455', totalSpent: new Prisma.Decimal('100.00') },
  });
  const trip = await mockPrisma.trip.create({
    data: { driverId: driver.id, status: 'ACTIVE', seatCount: 5, totalPaid: new Prisma.Decimal('100.00'), ridersCount: 1 },
  });
  const order = await mockPrisma.paymentOrder.create({
    data: {
      merchOrderId: 'AP_WITHDRAWN_REFUND_01',
      driverId: driver.id,
      tripId: trip.id,
      passengerId: passenger.id,
      seatNumber: 2,
      amount: new Prisma.Decimal('100.00'),
      status: 'PAID',
      refundedAmount: new Prisma.Decimal('0.00'),
    },
  });
  await mockPrisma.transaction.create({
    data: {
      driverId: driver.id,
      tripId: trip.id,
      passengerId: passenger.id,
      type: 'FARE',
      status: 'COMPLETED',
      amount: new Prisma.Decimal('95.00'),
      grossAmount: new Prisma.Decimal('100.00'),
      commissionAmount: new Prisma.Decimal('5.00'),
      addispayShareAmount: new Prisma.Decimal('2.00'),
      tarifpayShareAmount: new Prisma.Decimal('3.00'),
      reference: order.merchOrderId,
    },
  });

  const campaign = await mockPrisma.campaign.create({
    data: { name: 'Launch Draw', code: 'TP27', startDate: new Date(), endDate: new Date(), status: 'ACTIVE', createdBy: 'admin' },
  });
  const entry = await mockPrisma.campaignEntry.create({
    data: {
      campaignId: campaign.id,
      publicEntryNumber: 'TP27-P-000001',
      sequenceNumber: 1,
      participantType: 'PASSENGER',
      passengerId: passenger.id,
      paymentOrderId: order.id,
      seatNumber: 2,
      seatSequence: 1,
      status: 'VALID',
    },
  });

  // Driver withdraws 80 Birr before refund happens (leaving 15 Birr balance)
  await requestDriverWithdrawal({
    driverId: driver.id,
    amount: 80,
    pin: '123456',
    idempotencyKey: 'pre-refund-wd-0001',
  });

  const refundReq = await createRefundRequest({
    merchOrderId: order.merchOrderId,
    reason: 'Trip cancelled before departure',
    requestedById: opsRequester.id,
  });

  const approved = await approveRefundRequest({
    requestId: refundReq.id,
    reviewerId: finance.id,
    reviewNote: 'Approved despite prior driver payout',
  });

  assert.equal(Number(approved.refundRequest.driverBalanceShortfall), 80);
  assert.deepEqual(approved.invalidatedEntryNumbers, ['TP27-P-000001']);

  const freshDriver = await mockPrisma.driver.findUnique({ where: { id: driver.id } });
  assert.equal(Number(freshDriver.balance), -80);

  const freshEntry = await mockPrisma.campaignEntry.findUnique({ where: { id: entry.id } });
  assert.equal(freshEntry.status, 'INVALIDATED');

  const refundLedger = mockPrisma.state.transaction.find((t) => t.type === 'REFUND');
  assert.ok(refundLedger);
  assert.equal(Number(refundLedger.amount), -95);
  assert.equal(Number(refundLedger.commissionAmount), -5);

  // Driver with negative recovery balance cannot withdraw
  await assert.rejects(
    () =>
      requestDriverWithdrawal({
        driverId: driver.id,
        amount: 20,
        pin: '123456',
        idempotencyKey: 'blocked-negative-wd-0001',
      }),
    /insufficient/i,
  );

  // Completing refund requires manual transferReference
  await assert.rejects(
    () =>
      completeRefundRequest({
        requestId: refundReq.id,
        completedById: finance.id,
        transferReference: 'x',
      }),
    /transfer reference/i,
  );

  const completed = await completeRefundRequest({
    requestId: refundReq.id,
    completedById: finance.id,
    transferReference: 'TELEBIRR-REF-884422',
  });
  assert.equal(completed.status, 'COMPLETED');
  assert.equal(completed.transferReference, 'TELEBIRR-REF-884422');
});
