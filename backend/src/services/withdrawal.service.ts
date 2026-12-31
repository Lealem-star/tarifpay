import { Prisma, TransactionStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { Request } from 'express';
import { prisma } from '../lib/prisma';
import { HttpError } from '../middleware/error';
import {
  diffAuditValues,
  maskAccountNumber,
  recordAuditLog,
  recordSensitiveAuditLog,
} from './auditLog.service';
import {
  formatScaledDecimal,
  getCommissionConfigRecord,
  parseScaledDecimal,
} from './commission.service';
import { serializeDriver, serializeTransaction } from '../utils/driverSerializer';

export function getStartOfAddisDay(now = new Date()): Date {
  const addisOffsetMs = 3 * 60 * 60 * 1000;
  const addisNow = new Date(now.getTime() + addisOffsetMs);
  return new Date(
    Date.UTC(
      addisNow.getUTCFullYear(),
      addisNow.getUTCMonth(),
      addisNow.getUTCDate(),
    ) - addisOffsetMs,
  );
}

export async function requestDriverWithdrawal(params: {
  driverId: string;
  amount: number | string;
  pin: string;
  idempotencyKey: string;
  req?: Request;
}) {
  const cleanKey = params.idempotencyKey.trim();
  if (cleanKey.length < 8 || cleanKey.length > 128) {
    throw new HttpError(
      400,
      'Valid idempotencyKey (8-128 characters) is required.',
    );
  }
  if (!/^\d{6}$/.test(params.pin)) {
    throw new HttpError(400, 'Enter your 6-digit PIN to confirm withdrawal.');
  }

  // Fast idempotency replay check before checking balance or caps
  const preExisting = await prisma.transaction.findUnique({
    where: { idempotencyKey: cleanKey },
  });
  if (preExisting) {
    if (preExisting.driverId !== params.driverId || preExisting.type !== 'WITHDRAWAL') {
      throw new HttpError(409, 'Idempotency key is already in use.');
    }
    const existingDriver = await prisma.driver.findUnique({
      where: { id: params.driverId },
    });
    if (!existingDriver) {
      throw new HttpError(404, 'Driver not found.');
    }
    return {
      idempotentReplay: true,
      driver: serializeDriver(existingDriver),
      transaction: serializeTransaction(preExisting),
    };
  }

  const commissionConfig = await getCommissionConfigRecord();
  if (!commissionConfig || !commissionConfig.isConfigured) {
    throw new HttpError(
      503,
      'Withdrawals are unavailable until platform financial settings are configured.',
    );
  }
  if (!commissionConfig.withdrawalsEnabled) {
    throw new HttpError(
      503,
      'Withdrawals are currently paused by TarifPay administration.',
    );
  }

  const amountCents = parseScaledDecimal(params.amount, 2);
  if (amountCents <= 0n) {
    throw new HttpError(400, 'Enter a withdrawal amount above 0.');
  }

  const minCents = parseScaledDecimal(commissionConfig.minWithdrawalBirr, 2);
  const maxCents = parseScaledDecimal(commissionConfig.maxWithdrawalBirr, 2);
  const dailyCents = parseScaledDecimal(
    commissionConfig.dailyWithdrawalLimitBirr,
    2,
  );

  if (amountCents < minCents) {
    throw new HttpError(
      400,
      `Minimum withdrawal amount is ${Number(commissionConfig.minWithdrawalBirr).toFixed(2)} Birr.`,
    );
  }
  if (amountCents > maxCents) {
    throw new HttpError(
      400,
      `Maximum single withdrawal amount is ${Number(commissionConfig.maxWithdrawalBirr).toFixed(2)} Birr.`,
    );
  }

  const driver = await prisma.driver.findUnique({
    where: { id: params.driverId },
  });
  if (!driver) {
    throw new HttpError(404, 'Driver not found.');
  }
  if (driver.isSuspended) {
    throw new HttpError(
      403,
      'Suspended drivers cannot request withdrawals.',
    );
  }
  if (!driver.isVerified) {
    throw new HttpError(
      403,
      'Only verified drivers can request withdrawals.',
    );
  }
  if (!driver.payoutAccountType || !driver.payoutAccountNumber) {
    throw new HttpError(
      400,
      'Set up your verified payout account before requesting a withdrawal.',
    );
  }

  const pinOk = await bcrypt.compare(params.pin, driver.pinHash);
  if (!pinOk) {
    recordAuditLog({
      actorType: 'DRIVER',
      actorId: driver.driverCode,
      action: 'WITHDRAWAL_PIN_FAILED',
      status: 'FAILURE',
      req: params.req,
    });
    throw new HttpError(401, 'Incorrect PIN.');
  }

  const amountDecimal = formatScaledDecimal(amountCents, 2);
  const startOfAddisDay = getStartOfAddisDay();
  const payoutRef = `${driver.payoutAccountType}:${driver.payoutAccountNumber}`.slice(
    0,
    64,
  );

  try {
    const result = await prisma.$transaction(
      async (tx) => {
        // Re-check global switch inside transaction
        const cfg = await getCommissionConfigRecord(tx);
        if (!cfg || !cfg.isConfigured || !cfg.withdrawalsEnabled) {
          throw new HttpError(
            503,
            'Withdrawals are currently paused by TarifPay administration.',
          );
        }

        // Row-locked conditional balance decrement prevents simultaneous overdraft races
        const debited = await tx.driver.updateMany({
          where: {
            id: driver.id,
            isSuspended: false,
            isVerified: true,
            balance: { gte: amountDecimal },
          },
          data: {
            balance: { decrement: amountDecimal },
          },
        });

        if (debited.count !== 1) {
          throw new HttpError(
            409,
            'Insufficient available balance or account ineligible for withdrawal.',
          );
        }

        // Daily cumulative limit check under the driver row lock
        const dailyAgg = await tx.transaction.aggregate({
          where: {
            driverId: driver.id,
            type: 'WITHDRAWAL',
            status: { in: ['PENDING', 'PROCESSING', 'COMPLETED'] },
            createdAt: { gte: startOfAddisDay },
          },
          _sum: { amount: true },
        });
        const usedTodayCents = parseScaledDecimal(
          dailyAgg._sum.amount ?? new Prisma.Decimal('0.00'),
          2,
        );
        if (usedTodayCents + amountCents > dailyCents) {
          throw new HttpError(
            400,
            `Daily withdrawal limit (${Number(cfg.dailyWithdrawalLimitBirr).toFixed(2)} Birr) exceeded.`,
          );
        }

        // Live automated B2C AddisPay payouts are disabled unless explicitly integrated & verified;
        // never auto-mark COMPLETED and never simulate gateway payout success.
        const transaction = await tx.transaction.create({
          data: {
            driverId: driver.id,
            type: 'WITHDRAWAL',
            status: TransactionStatus.PENDING,
            amount: amountDecimal,
            idempotencyKey: cleanKey,
            reference: payoutRef,
          },
        });

        const updatedDriver = await tx.driver.findUnique({
          where: { id: driver.id },
        });
        if (!updatedDriver) {
          throw new HttpError(404, 'Driver not found.');
        }

        await recordSensitiveAuditLog(tx, {
          actorType: 'DRIVER',
          actorId: driver.driverCode,
          action: 'WITHDRAWAL_REQUESTED',
          status: 'SUCCESS',
          targetType: 'WITHDRAWAL',
          targetId: transaction.id,
          previousValues: {
            driverBalance: driver.balance,
          },
          newValues: {
            status: TransactionStatus.PENDING,
            amount: amountDecimal,
            payoutAccount: payoutRef,
            driverBalance: updatedDriver.balance,
          },
          req: params.req,
          details: `tx=${transaction.id} amount=${amountDecimal.toFixed(2)} status=PENDING payout=${maskAccountNumber(payoutRef)}`,
        });

        return { updatedDriver, transaction };
      },
      { maxWait: 15000, timeout: 20000 },
    );

    return {
      idempotentReplay: false,
      driver: serializeDriver(result.updatedDriver),
      transaction: serializeTransaction(result.transaction),
    };
  } catch (err) {
    // Handle concurrent duplicate idempotencyKey insert (P2002 rolls back tx decrement safely)
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === 'P2002'
    ) {
      const existing = await prisma.transaction.findUnique({
        where: { idempotencyKey: cleanKey },
      });
      if (existing && existing.driverId === params.driverId && existing.type === 'WITHDRAWAL') {
        const currentDriver = await prisma.driver.findUnique({
          where: { id: params.driverId },
        });
        if (!currentDriver) {
          throw new HttpError(404, 'Driver not found.');
        }
        return {
          idempotentReplay: true,
          driver: serializeDriver(currentDriver),
          transaction: serializeTransaction(existing),
        };
      }
      throw new HttpError(409, 'Idempotency key conflict.');
    }
    throw err;
  }
}

/**
 * Transitions a withdrawal through PENDING -> PROCESSING -> COMPLETED | FAILED.
 * - COMPLETED requires a verified external transfer/payout reference.
 * - FAILED executes an atomic single-restore guard (`balanceRestoredAt IS NULL`) so balance is restored at most once.
 * - Finalized withdrawals (COMPLETED or FAILED) cannot be re-opened.
 */
export async function transitionWithdrawalStatus(params: {
  transactionId: string;
  status: TransactionStatus;
  reference?: string;
  reason?: string;
  adminActor?: string;
  req?: Request;
}) {
  const { transactionId, status, reference, reason, adminActor, req } = params;

  const updated = await prisma.$transaction(
    async (tx) => {
      const existing = await tx.transaction.findUnique({
        where: { id: transactionId },
      });
      if (!existing) {
        throw new HttpError(404, 'Transaction not found.');
      }
      if (existing.type !== 'WITHDRAWAL') {
        throw new HttpError(
          400,
          'Only WITHDRAWAL transactions follow the payout state machine.',
        );
      }

      if (existing.status === 'COMPLETED' || existing.status === 'FAILED') {
        throw new HttpError(
          409,
          `Withdrawal ${existing.id} is already finalized (${existing.status}) and cannot be modified.`,
        );
      }

      if (status === 'PENDING') {
        throw new HttpError(
          400,
          'Withdrawals cannot transition backwards to PENDING.',
        );
      }

      let driverBalanceBefore: Prisma.Decimal | null = null;
      let driverBalanceAfter: Prisma.Decimal | null = null;

      if (status === 'PROCESSING') {
        const claimed = await tx.transaction.updateMany({
          where: {
            id: existing.id,
            type: 'WITHDRAWAL',
            status: 'PENDING',
          },
          data: {
            status: 'PROCESSING',
            processedAt: new Date(),
            ...(reference?.trim() ? { reference: reference.trim().slice(0, 64) } : {}),
          },
        });
        if (claimed.count !== 1) {
          throw new HttpError(
            409,
            'Withdrawal must be PENDING to enter PROCESSING.',
          );
        }
      } else if (status === 'COMPLETED') {
        const verifiedRef = reference?.trim();
        if (!verifiedRef || verifiedRef.length < 3) {
          throw new HttpError(
            400,
            'Verified payout transfer reference (min 3 characters) is required to mark withdrawal COMPLETED.',
          );
        }
        const now = new Date();
        const completed = await tx.transaction.updateMany({
          where: {
            id: existing.id,
            type: 'WITHDRAWAL',
            status: { in: ['PENDING', 'PROCESSING'] },
          },
          data: {
            status: 'COMPLETED',
            reference: verifiedRef.slice(0, 64),
            processedAt: existing.processedAt ?? now,
            completedAt: now,
          },
        });
        if (completed.count !== 1) {
          throw new HttpError(
            409,
            'Withdrawal could not be marked COMPLETED because its state changed concurrently.',
          );
        }
      } else if (status === 'FAILED') {
        const driverBefore = await tx.driver.findUnique({
          where: { id: existing.driverId },
          select: { balance: true },
        });
        driverBalanceBefore = driverBefore?.balance ?? null;

        const now = new Date();
        const cleanReason =
          reason?.trim() || 'Payout failed — verified reversal';
        // Single-restore atomic guard: balanceRestoredAt MUST be NULL
        const restored = await tx.transaction.updateMany({
          where: {
            id: existing.id,
            type: 'WITHDRAWAL',
            status: { in: ['PENDING', 'PROCESSING'] },
            balanceRestoredAt: null,
          },
          data: {
            status: 'FAILED',
            failureReason: cleanReason.slice(0, 300),
            processedAt: existing.processedAt ?? now,
            balanceRestoredAt: now,
          },
        });
        if (restored.count !== 1) {
          throw new HttpError(
            409,
            'Withdrawal already finalized or balance already restored.',
          );
        }
        const driverAfter = await tx.driver.update({
          where: { id: existing.driverId },
          data: {
            balance: { increment: existing.amount },
          },
          select: { balance: true },
        });
        driverBalanceAfter = driverAfter.balance;
      }

      const fresh = await tx.transaction.findUnique({
        where: { id: existing.id },
        include: {
          driver: {
            select: {
              id: true,
              fullName: true,
              phone: true,
              driverCode: true,
              plateNumber: true,
            },
          },
        },
      });
      if (!fresh) {
        throw new HttpError(404, 'Withdrawal not found after update.');
      }

      const diff = diffAuditValues(
        {
          status: existing.status,
          reference: existing.reference,
          failureReason: existing.failureReason,
          balanceRestoredAt: existing.balanceRestoredAt,
          ...(driverBalanceBefore !== null
            ? { driverBalance: driverBalanceBefore }
            : {}),
        },
        {
          status: fresh.status,
          reference: fresh.reference,
          failureReason: fresh.failureReason,
          balanceRestoredAt: fresh.balanceRestoredAt,
          ...(driverBalanceAfter !== null
            ? { driverBalance: driverBalanceAfter }
            : {}),
        },
      );

      await recordSensitiveAuditLog(tx, {
        actorType: 'ADMIN',
        actorId: adminActor ?? 'STAFF',
        action: 'WITHDRAWAL_STATUS_UPDATED',
        status: 'SUCCESS',
        targetType: 'WITHDRAWAL',
        targetId: fresh.id,
        previousValues: diff.previousValues,
        newValues: diff.newValues,
        req,
        details: `tx=${fresh.id} ${existing.status} -> ${fresh.status}${fresh.reference ? ` ref=${maskAccountNumber(fresh.reference)}` : ''}${fresh.failureReason ? ` reason=${fresh.failureReason}` : ''}`,
      });

      return fresh;
    },
    { maxWait: 15000, timeout: 20000 },
  );

  return updated;
}

/**
 * Records a payout gateway timeout without restoring driver balance.
 * The withdrawal stays in PROCESSING until an authoritative status check confirms FAILED or COMPLETED.
 */
export async function markWithdrawalGatewayTimeout(params: {
  transactionId: string;
  timeoutNote?: string;
  actorId?: string;
  req?: Request;
}) {
  const updated = await prisma.$transaction(
    async (tx) => {
      const existing = await tx.transaction.findUnique({
        where: { id: params.transactionId },
      });
      if (!existing || existing.type !== 'WITHDRAWAL') {
        throw new HttpError(404, 'Withdrawal transaction not found.');
      }
      if (existing.status === 'COMPLETED' || existing.status === 'FAILED') {
        return existing;
      }
      const note =
        params.timeoutNote?.trim() ||
        'Gateway timeout — balance held in PROCESSING pending verification';
      await tx.transaction.updateMany({
        where: {
          id: existing.id,
          type: 'WITHDRAWAL',
          status: { in: ['PENDING', 'PROCESSING'] },
        },
        data: {
          status: 'PROCESSING',
          processedAt: existing.processedAt ?? new Date(),
          failureReason: note.slice(0, 300),
        },
      });
      const fresh = await tx.transaction.findUniqueOrThrow({
        where: { id: existing.id },
      });

      const diff = diffAuditValues(
        {
          status: existing.status,
          processedAt: existing.processedAt,
          failureReason: existing.failureReason,
        },
        {
          status: fresh.status,
          processedAt: fresh.processedAt,
          failureReason: fresh.failureReason,
        },
      );

      await recordSensitiveAuditLog(tx, {
        actorType: 'SYSTEM',
        actorId: params.actorId ?? 'GATEWAY_TIMEOUT',
        action: 'WITHDRAWAL_GATEWAY_TIMEOUT',
        status: 'FAILURE',
        targetType: 'WITHDRAWAL',
        targetId: fresh.id,
        previousValues: diff.previousValues,
        newValues: diff.newValues,
        req: params.req,
        details: `tx=${fresh.id} held in PROCESSING; balance not restored${note ? ` (${note})` : ''}`,
      });

      return fresh;
    },
    { maxWait: 15000, timeout: 20000 },
  );

  return updated;
}
