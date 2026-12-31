import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { Prisma } from '@prisma/client';
import bcrypt from 'bcryptjs';
import express from 'express';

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
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL =
    process.env.DATABASE_URL || 'mysql://test:test@127.0.0.1:3306/tarifpay_test';
}

type RecordMap = Record<string, any>;

function createAuditTestHarness() {
  let idSeq = 1;
  const nextId = (prefix: string) =>
    `${prefix}_${idSeq++}_${crypto.randomBytes(2).toString('hex')}`;

  const state: Record<string, RecordMap[]> = {
    adminAccount: [],
    systemSetting: [],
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
  };

  let failNextTxAuditWrite = false;
  let failRootAuditWrite = false;
  let lockChain: Promise<void> = Promise.resolve();

  function cloneState(src: typeof state): typeof state {
    return Object.fromEntries(
      Object.entries(src).map(([k, rows]) => [k, rows.map((r) => ({ ...r }))]),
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
      if (
        typeof cond === 'object' &&
        !(cond instanceof Date) &&
        !(cond instanceof Prisma.Decimal)
      ) {
        if ('in' in cond && Array.isArray(cond.in) && !cond.in.includes(val)) {
          return false;
        }
        if ('not' in cond && val === cond.not) return false;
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
        continue;
      }
      if (val !== cond) return false;
    }
    return true;
  }

  function applyData(row: RecordMap, data: RecordMap): RecordMap {
    const next = { ...row, updatedAt: new Date() };
    for (const [k, v] of Object.entries(data)) {
      if (v === undefined) continue;
      if (
        v &&
        typeof v === 'object' &&
        !(v instanceof Date) &&
        !(v instanceof Prisma.Decimal)
      ) {
        if ('increment' in v) {
          next[k] = new Prisma.Decimal(
            (toNum(next[k] ?? 0) + toNum(v.increment)).toFixed(2),
          );
          continue;
        }
        if ('decrement' in v) {
          next[k] = new Prisma.Decimal(
            (toNum(next[k] ?? 0) - toNum(v.decrement)).toFixed(2),
          );
          continue;
        }
      }
      next[k] = v;
    }
    return next;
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

  function buildDelegates(db: typeof state, inTx: boolean) {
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
        async findFirst({ where, include, select }: any = {}) {
          const row = db[table].find((r) => matchesWhere(r, where));
          if (!row) return null;
          return attachRelations(table, row, db, include, select);
        },
        async findMany({ where, include, select, take }: any = {}) {
          let rows = db[table].filter((r) => matchesWhere(r, where));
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
          if (table === 'auditLog') {
            if (inTx && failNextTxAuditWrite) {
              failNextTxAuditWrite = false;
              throw new Error('Simulated transactional auditLog failure');
            }
            if (!inTx && failRootAuditWrite) {
              throw new Error('Simulated root auditLog failure');
            }
          }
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
            id: data.id ?? nextId(String(table)),
            createdAt: now,
            updatedAt: now,
            ...data,
          };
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
        async upsert({ where, create, update, include, select }: any) {
          const idx = db[table].findIndex((r) => matchesWhere(r, where));
          if (idx === -1) {
            return this.create({ data: create, include, select });
          }
          const updated = applyData(db[table][idx], update);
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
      adminAccount: makeDelegate('adminAccount', ['id', 'phone', 'email']),
      systemSetting: makeDelegate('systemSetting', ['id']),
      commissionConfig: makeDelegate('commissionConfig', ['id']),
      driver: makeDelegate('driver', ['id', 'driverCode', 'phone']),
      passenger: makeDelegate('passenger', ['id']),
      trip: makeDelegate('trip', ['id']),
      paymentOrder: makeDelegate('paymentOrder', ['id', 'merchOrderId']),
      transaction: makeDelegate('transaction', ['id', 'idempotencyKey']),
      campaign: makeDelegate('campaign', ['id', 'code']),
      campaignEntry: makeDelegate('campaignEntry', ['id']),
      campaignEntryEvent: makeDelegate('campaignEntryEvent', ['id']),
      campaignAuditLog: makeDelegate('campaignAuditLog', ['id']),
      refundRequest: makeDelegate('refundRequest', ['id']),
      auditLog: makeDelegate('auditLog', ['id']),
    };
  }

  const rootDelegates = buildDelegates(state, false);

  return {
    ...rootDelegates,
    state,
    setFailNextTxAuditWrite(val: boolean) {
      failNextTxAuditWrite = val;
    },
    setFailRootAuditWrite(val: boolean) {
      failRootAuditWrite = val;
    },
    async $transaction<T>(fn: (tx: any) => Promise<T>): Promise<T> {
      const prev = lockChain;
      let release!: () => void;
      lockChain = new Promise<void>((r) => {
        release = r;
      });
      await prev;
      const snapshot = cloneState(state);
      try {
        const txDelegates = buildDelegates(state, true);
        return await fn(txDelegates);
      } catch (err) {
        for (const key of Object.keys(state)) {
          state[key] = snapshot[key];
        }
        throw err;
      } finally {
        release();
      }
    },
  };
}

const harness = createAuditTestHarness();

test('Sensitive audit logging: masking, redaction, diffing, atomicity & non-blocking telemetry', async (t) => {
  const prismaModule = await import('../src/lib/prisma');
  const originalDelegates: Record<string, any> = {};
  const keys = [
    '$transaction',
    'adminAccount',
    'systemSetting',
    'commissionConfig',
    'driver',
    'passenger',
    'trip',
    'paymentOrder',
    'transaction',
    'campaign',
    'campaignEntry',
    'campaignEntryEvent',
    'campaignAuditLog',
    'refundRequest',
    'auditLog',
  ];
  for (const k of keys) {
    originalDelegates[k] = (prismaModule.prisma as any)[k];
    (prismaModule.prisma as any)[k] = (harness as any)[k];
  }

  t.after(() => {
    for (const k of keys) {
      (prismaModule.prisma as any)[k] = originalDelegates[k];
    }
  });

  const auditService = await import('../src/services/auditLog.service');
  const withdrawalService = await import('../src/services/withdrawal.service');
  const refundService = await import('../src/services/refund.service');
  const { signAdminToken } = await import('../src/middleware/auth');
  const { errorHandler } = await import('../src/middleware/error');
  const { adminRouter } = await import('../src/routes/admin.routes');
  const { addispayRouter } = await import('../src/routes/addispay.routes');

  const app = express();
  app.use(express.json());
  app.use('/api/v1/admin', adminRouter);
  app.use('/api/v1/addispay', addispayRouter);
  app.use(errorHandler);

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  t.after(() => {
    server.close();
  });
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}/api/v1`;

  await t.test('diffAuditValues masks phones & accounts, drops secrets, and keeps only changed fields', () => {
    const diff = auditService.diffAuditValues(
      {
        fullName: 'Abebe',
        phone: '+251911223344',
        payoutAccountNumber: '1000123456789',
        role: 'OPERATIONS',
        password: 'OldPassword123',
        pin: '1234',
        apiKey: 'secret-key-old',
        otp: '998877',
      },
      {
        fullName: 'Abebe',
        phone: '+251934551781',
        payoutAccountNumber: '1000999988887',
        role: 'FINANCE',
        password: 'NewPassword456',
        pin: '5678',
        apiKey: 'secret-key-new',
        otp: '112233',
      },
    );

    assert.equal(diff.previousValues?.fullName, undefined, 'Unchanged field omitted');
    assert.equal(diff.newValues?.fullName, undefined, 'Unchanged field omitted');
    assert.equal(diff.previousValues?.role, 'OPERATIONS');
    assert.equal(diff.newValues?.role, 'FINANCE');
    assert.equal(diff.previousValues?.phone, '+25191****344');
    assert.equal(diff.newValues?.phone, '+25193****781');
    assert.equal(diff.previousValues?.payoutAccountNumber, '*********6789');
    assert.equal(diff.newValues?.payoutAccountNumber, '*********8887');

    const serialized = JSON.stringify(diff);
    assert.equal(/password|pin|apikey|secret|otp|123456789|934551781/i.test(serialized), false);
  });

  // Seed admin accounts & fixtures
  const adminPasswordHash = await bcrypt.hash('SuperSecret123!', 10);
  const superAdmin = await harness.adminAccount.create({
    data: {
      id: 'admin_sa_1',
      userType: 'STAFF',
      fullName: 'System Admin',
      email: 'sa@tarifpay.et',
      phone: '+251934551781',
      passwordHash: adminPasswordHash,
      role: 'SUPER_ADMIN',
      isActive: true,
    },
  });
  const financeAdmin = await harness.adminAccount.create({
    data: {
      id: 'admin_fin_1',
      userType: 'STAFF',
      fullName: 'Finance Officer',
      email: 'fin@tarifpay.et',
      phone: '+251912345678',
      passwordHash: adminPasswordHash,
      role: 'FINANCE',
      isActive: true,
    },
  });
  const opsAdmin = await harness.adminAccount.create({
    data: {
      id: 'admin_ops_1',
      userType: 'STAFF',
      fullName: 'Operations Officer',
      email: 'ops@tarifpay.et',
      phone: '+251922334455',
      passwordHash: adminPasswordHash,
      role: 'OPERATIONS',
      isActive: true,
    },
  });

  const saToken = signAdminToken(superAdmin.email, 'SUPER_ADMIN', superAdmin.id, superAdmin.phone);
  const finToken = signAdminToken(financeAdmin.email, 'FINANCE', financeAdmin.id, financeAdmin.phone);

  await t.test('Staff role change writes atomic permissions diff + masks phone and rolls back if audit fails', async () => {
    harness.setFailNextTxAuditWrite(true);
    const failedRes = await fetch(`${baseUrl}/admin/staff/${opsAdmin.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${saToken}`,
      },
      body: JSON.stringify({ role: 'FINANCE', newPassword: 'TempPassword123!' }),
    });
    assert.equal(failedRes.status, 500);
    const unchanged = await harness.adminAccount.findUnique({ where: { id: opsAdmin.id } });
    assert.equal(unchanged.role, 'OPERATIONS', 'Staff role change rolled back when audit write failed');

    const okRes = await fetch(`${baseUrl}/admin/staff/${opsAdmin.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${saToken}`,
      },
      body: JSON.stringify({
        role: 'FINANCE',
        phone: '+251977889900',
        newPassword: 'TempPassword123!',
      }),
    });
    assert.equal(okRes.status, 200);
    const updated = await harness.adminAccount.findUnique({ where: { id: opsAdmin.id } });
    assert.equal(updated.role, 'FINANCE');

    const audit = harness.state.auditLog.find(
      (a) => a.action === 'STAFF_ACCOUNT_UPDATED' && a.targetId === opsAdmin.id,
    );
    assert.ok(audit);
    assert.equal(audit.actorId, '+25193****781', 'Actor phone masked');
    assert.equal(audit.previousValues.includes('TempPassword123'), false);
    assert.equal(audit.newValues.includes('TempPassword123'), false);
    assert.equal(audit.newValues.includes('977889900'), false, 'Target phone masked');
    const prevObj = JSON.parse(audit.previousValues);
    const newObj = JSON.parse(audit.newValues);
    assert.equal(prevObj.role, 'OPERATIONS');
    assert.equal(newObj.role, 'FINANCE');
    assert.ok(Array.isArray(prevObj.permissions));
    assert.ok(Array.isArray(newObj.permissions));
  });

  await t.test('System settings change logs old/new diff without confirmPassword and rolls back on audit failure', async () => {
    harness.setFailNextTxAuditWrite(true);
    const failRes = await fetch(`${baseUrl}/admin/system-settings`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${saToken}`,
      },
      body: JSON.stringify({
        appName: 'TarifPay',
        supportEmail: 'support@tarifpay.et',
        defaultLanguage: 'AM',
        maintenanceMode: true,
        requireMfaForStaff: false,
        minPasswordLength: 8,
        maxFailedLoginAttempts: 5,
        sessionTimeoutMinutes: 480,
        confirmPassword: 'SuperSecret123!',
      }),
    });
    assert.equal(failRes.status, 500);
    assert.equal(harness.state.systemSetting.length, 0, 'SystemSetting rolled back on audit failure');

    const okRes = await fetch(`${baseUrl}/admin/system-settings`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${saToken}`,
      },
      body: JSON.stringify({
        appName: 'TarifPay Pro',
        supportEmail: 'support@tarifpay.et',
        defaultLanguage: 'EN',
        maintenanceMode: true,
        requireMfaForStaff: true,
        minPasswordLength: 10,
        maxFailedLoginAttempts: 5,
        sessionTimeoutMinutes: 480,
        confirmPassword: 'SuperSecret123!',
      }),
    });
    assert.equal(okRes.status, 200);

    const audit = harness.state.auditLog.find((a) => a.action === 'SYSTEM_SETTINGS_UPDATED');
    assert.ok(audit);
    assert.equal(audit.newValues.includes('SuperSecret123'), false, 'Confirm password never logged');
    const newObj = JSON.parse(audit.newValues);
    assert.equal(newObj.maintenanceMode, true);
    assert.equal(newObj.requireMfaForStaff, true);
    assert.equal(newObj.minPasswordLength, 10);
  });

  await t.test('Commission update preserves long reason (> 1,000 chars) without truncation and rolls back on audit failure', async () => {
    const longReason = `${'Board approved rate adjustment for Q1 rollout — '.repeat(25)}END_MARKER`;
    assert.ok(longReason.length > 1000);

    harness.setFailNextTxAuditWrite(true);
    const failRes = await fetch(`${baseUrl}/admin/commission-config`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${finToken}`,
      },
      body: JSON.stringify({
        commissionPercent: '2.50',
        addispaySharePercent: '0.00',
        tarifpaySharePercent: '100.00',
        withdrawalsEnabled: true,
        minWithdrawalBirr: '50.00',
        maxWithdrawalBirr: '25000.00',
        dailyWithdrawalLimitBirr: '50000.00',
        reason: longReason.slice(0, 200),
      }),
    });
    assert.equal(failRes.status, 500);
    assert.equal(harness.state.commissionConfig.length, 0, 'CommissionConfig rolled back when audit write failed');

    // Direct call to recordSensitiveAuditLog to verify zero truncation even > 1,200 chars
    await harness.$transaction(async (tx) => {
      await auditService.recordSensitiveAuditLog(tx, {
        actorType: 'ADMIN',
        actorId: '+251912345678',
        action: 'COMMISSION_CONFIG_UPDATED',
        status: 'SUCCESS',
        targetType: 'COMMISSION_CONFIG',
        targetId: 'cfg_long_test',
        previousValues: { commissionPercent: '0.00' },
        newValues: { commissionPercent: '2.50', reason: longReason },
        details: `Commission details: ${longReason}`,
      });
    });

    const longAudit = harness.state.auditLog.find((a) => a.targetId === 'cfg_long_test');
    assert.ok(longAudit);
    assert.ok(longAudit.details.length > 1100, 'Long details not silently truncated');
    assert.ok(longAudit.details.endsWith('END_MARKER'));
    assert.ok(longAudit.newValues.includes('END_MARKER'));
  });

  await t.test('Withdrawal & Refund transitions roll back completely if audit write fails, and mask payout accounts', async () => {
    const pinHash = await bcrypt.hash('432100', 10);
    const driver = await harness.driver.create({
      data: {
        id: 'drv_aud_1',
        driverCode: '777111',
        fullName: 'Audit Driver',
        phone: '+251911000111',
        pinHash,
        carModel: 'Taxi',
        plateNumber: '3AM777',
        isVerified: true,
        isSuspended: false,
        balance: new Prisma.Decimal('500.00'),
        totalIncome: new Prisma.Decimal('500.00'),
        payoutAccountType: 'CBE',
        payoutAccountNumber: '1000123456789',
        payoutAccountName: 'Audit Driver',
      },
    });
    await harness.commissionConfig.create({
      data: {
        id: 'cfg_live_1',
        isConfigured: true,
        commissionPercent: new Prisma.Decimal('1.00'),
        addispaySharePercent: new Prisma.Decimal('0.00'),
        tarifpaySharePercent: new Prisma.Decimal('100.00'),
        withdrawalsEnabled: true,
        minWithdrawalBirr: new Prisma.Decimal('50.00'),
        maxWithdrawalBirr: new Prisma.Decimal('25000.00'),
        dailyWithdrawalLimitBirr: new Prisma.Decimal('50000.00'),
      },
    });

    // Rollback on withdrawal request when audit fails
    harness.setFailNextTxAuditWrite(true);
    await assert.rejects(() =>
      withdrawalService.requestDriverWithdrawal({
        driverId: driver.id,
        amount: 100,
        pin: '432100',
        idempotencyKey: 'idem_audit_rollback_1',
      }),
    );
    const drvAfterFail = await harness.driver.findUnique({ where: { id: driver.id } });
    assert.equal(Number(drvAfterFail.balance), 500, 'Driver balance rolled back on audit error');
    assert.equal(harness.state.transaction.length, 0, 'Withdrawal transaction rolled back');

    // Successful withdrawal request records masked account number
    const wd = await withdrawalService.requestDriverWithdrawal({
      driverId: driver.id,
      amount: 100,
      pin: '432100',
      idempotencyKey: 'idem_audit_ok_1',
    });
    const wdAudit = harness.state.auditLog.find(
      (a) => a.action === 'WITHDRAWAL_REQUESTED' && a.targetId === wd.transaction.id,
    );
    assert.ok(wdAudit);
    assert.equal(wdAudit.newValues.includes('1000123456789'), false, 'Account number must be masked');
    assert.equal(wdAudit.newValues.includes('CBE:*********6789'), true);
    assert.equal(wdAudit.newValues.includes('432100'), false, 'Driver PIN never logged');

    // Rollback on withdrawal status -> FAILED when audit fails (balance restore must roll back too)
    harness.setFailNextTxAuditWrite(true);
    await assert.rejects(() =>
      withdrawalService.transitionWithdrawalStatus({
        transactionId: wd.transaction.id,
        status: 'FAILED',
        reason: 'Payout rejected by bank',
        adminActor: financeAdmin.phone,
      }),
    );
    const txAfterStatusFail = await harness.transaction.findUnique({
      where: { id: wd.transaction.id },
    });
    const drvAfterStatusFail = await harness.driver.findUnique({ where: { id: driver.id } });
    assert.equal(txAfterStatusFail.status, 'PENDING', 'Withdrawal status rolled back');
    assert.equal(Number(drvAfterStatusFail.balance), 400, 'Driver balance restore rolled back');

    // Refund approval rollback on audit failure
    const trip = await harness.trip.create({
      data: {
        id: 'trip_aud_1',
        driverId: driver.id,
        status: 'ACTIVE',
        seatCount: 4,
        seatsJson: '[true,false,false,false]',
        totalPaid: new Prisma.Decimal('101.00'),
        ridersCount: 1,
      },
    });
    const order = await harness.paymentOrder.create({
      data: {
        id: 'ord_aud_1',
        merchOrderId: 'AP_AUDIT_001',
        driverId: driver.id,
        tripId: trip.id,
        seatNumber: 1,
        amount: new Prisma.Decimal('101.00'),
        refundedAmount: new Prisma.Decimal('0.00'),
        status: 'PAID',
      },
    });
    await harness.transaction.create({
      data: {
        id: 'tx_fare_aud_1',
        driverId: driver.id,
        tripId: trip.id,
        type: 'FARE',
        status: 'COMPLETED',
        amount: new Prisma.Decimal('100.00'),
        grossAmount: new Prisma.Decimal('101.00'),
        commissionAmount: new Prisma.Decimal('1.00'),
        addispayShareAmount: new Prisma.Decimal('0.00'),
        tarifpayShareAmount: new Prisma.Decimal('1.00'),
        reference: order.merchOrderId,
      },
    });

    const createdRefund = await refundService.createRefundRequest({
      merchOrderId: order.merchOrderId,
      reason: 'Customer requested cancellation',
      requestedById: opsAdmin.id,
      actorLabel: opsAdmin.phone,
    });

    const driverBalanceBeforeApprove = Number(
      (await harness.driver.findUnique({ where: { id: driver.id } })).balance,
    );

    harness.setFailNextTxAuditWrite(true);
    await assert.rejects(() =>
      refundService.approveRefundRequest({
        requestId: createdRefund.id,
        reviewerId: financeAdmin.id,
        reviewerLabel: financeAdmin.phone,
        reviewNote: 'Verified refund',
      }),
    );

    const refAfterFail = await harness.refundRequest.findUnique({
      where: { id: createdRefund.id },
    });
    const drvAfterRefFail = await harness.driver.findUnique({ where: { id: driver.id } });
    assert.equal(refAfterFail.status, 'PENDING', 'Refund status rolled back on audit failure');
    assert.equal(
      Number(drvAfterRefFail.balance),
      driverBalanceBeforeApprove,
      'Driver balance decrement rolled back on audit failure',
    );
  });

  await t.test('Failed login & webhook audit failures stay non-blocking', async () => {
    harness.setFailRootAuditWrite(true);

    const loginRes = await fetch(`${baseUrl}/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '+251934551781', password: 'WrongPassword!' }),
    });
    assert.equal(loginRes.status, 401, 'Failed login still returns 401 cleanly');

    const webhookRes = await fetch(`${baseUrl}/addispay/notify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tx_ref: 'AP_NON_EXISTENT', status: 'UNKNOWN' }),
    });
    assert.equal(webhookRes.status, 200, 'Webhook ack still succeeds when audit write rejects');

    // Allow pending void promise rejection handler tick
    await new Promise((r) => setTimeout(r, 20));
    harness.setFailRootAuditWrite(false);
  });
});
