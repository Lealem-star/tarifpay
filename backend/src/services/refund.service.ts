import {
  AdminRole,
  Prisma,
  RefundRequestStatus,
  TransactionStatus,
  TransactionType,
} from '@prisma/client';
import { Request } from 'express';
import { maskPhoneForRole } from '../auth/permissions';
import { prisma } from '../lib/prisma';
import { HttpError } from '../middleware/error';
import { decodeOrderSeatsAndStop } from '../utils/driverSerializer';
import {
  diffAuditValues,
  recordSensitiveAuditLog,
} from './auditLog.service';
import { invalidateEntriesForPaymentOrderInTx } from './campaign.service';
import {
  formatScaledDecimal,
  parseScaledDecimal,
  roundDivHalfUp,
} from './commission.service';

export function serializeRefundRequest(
  reqItem: {
    id: string;
    merchOrderId: string;
    paymentOrderId: string;
    transactionId: string | null;
    driverId: string;
    passengerId: string | null;
    seatNumbersJson: string | null;
    grossAmount: Prisma.Decimal;
    driverNetReversal: Prisma.Decimal;
    commissionReversal: Prisma.Decimal;
    addispayShareReversal: Prisma.Decimal;
    tarifpayShareReversal: Prisma.Decimal;
    driverBalanceShortfall: Prisma.Decimal;
    reason: string;
    status: RefundRequestStatus;
    requestedById: string;
    reviewedById: string | null;
    reviewedAt: Date | null;
    reviewNote: string | null;
    transferReference: string | null;
    completedById: string | null;
    completedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    driver?: {
      id: string;
      fullName: string;
      phone: string;
      driverCode: string;
      plateNumber: string;
      balance?: Prisma.Decimal;
    } | null;
    passenger?: {
      id: string;
      fullName: string;
      phone: string | null;
    } | null;
    requestedBy?: {
      id: string;
      fullName: string;
      role: AdminRole;
    } | null;
    reviewedBy?: {
      id: string;
      fullName: string;
      role: AdminRole;
    } | null;
    completedBy?: {
      id: string;
      fullName: string;
      role: AdminRole;
    } | null;
  },
  viewerRole?: AdminRole | null,
) {
  let seatNumbers: number[] = [];
  if (reqItem.seatNumbersJson) {
    try {
      const parsed = JSON.parse(reqItem.seatNumbersJson);
      if (Array.isArray(parsed)) {
        seatNumbers = parsed.map(Number).filter(Number.isFinite);
      }
    } catch {
      seatNumbers = [];
    }
  }

  return {
    id: reqItem.id,
    merchOrderId: reqItem.merchOrderId,
    paymentOrderId: reqItem.paymentOrderId,
    transactionId: reqItem.transactionId,
    driverId: reqItem.driverId,
    passengerId: reqItem.passengerId,
    seatNumbers,
    grossAmount: Number(reqItem.grossAmount),
    driverNetReversal: Number(reqItem.driverNetReversal),
    commissionReversal: Number(reqItem.commissionReversal),
    addispayShareReversal: Number(reqItem.addispayShareReversal),
    tarifpayShareReversal: Number(reqItem.tarifpayShareReversal),
    driverBalanceShortfall: Number(reqItem.driverBalanceShortfall),
    reason: reqItem.reason,
    status: reqItem.status,
    requestedById: reqItem.requestedById,
    reviewedById: reqItem.reviewedById,
    reviewedAt: reqItem.reviewedAt ? reqItem.reviewedAt.toISOString() : null,
    reviewNote: reqItem.reviewNote,
    transferReference: reqItem.transferReference,
    completedById: reqItem.completedById,
    completedAt: reqItem.completedAt ? reqItem.completedAt.toISOString() : null,
    createdAt: reqItem.createdAt.toISOString(),
    updatedAt: reqItem.updatedAt.toISOString(),
    driver: reqItem.driver
      ? {
          id: reqItem.driver.id,
          fullName: reqItem.driver.fullName,
          phone: maskPhoneForRole(reqItem.driver.phone, viewerRole) ?? '',
          driverCode: reqItem.driver.driverCode,
          plateNumber: reqItem.driver.plateNumber,
          ...(reqItem.driver.balance !== undefined
            ? { balance: Number(reqItem.driver.balance) }
            : {}),
        }
      : null,
    passenger: reqItem.passenger
      ? {
          id: reqItem.passenger.id,
          fullName: reqItem.passenger.fullName,
          phone: maskPhoneForRole(reqItem.passenger.phone, viewerRole),
        }
      : null,
    requestedBy: reqItem.requestedBy ?? null,
    reviewedBy: reqItem.reviewedBy ?? null,
    completedBy: reqItem.completedBy ?? null,
  };
}

function parseSeatArray(raw?: string | null): number[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(Number).filter(Number.isFinite) : [];
  } catch {
    return [];
  }
}

export async function createRefundRequest(params: {
  merchOrderId: string;
  seatNumbers?: number[];
  reason: string;
  requestedById: string;
  actorLabel?: string;
  req?: Request;
}) {
  const cleanOrderRef = params.merchOrderId.trim();
  const cleanReason = params.reason.trim();
  if (cleanReason.length < 5) {
    throw new HttpError(400, 'Enter a refund reason of at least 5 characters.');
  }

  const created = await prisma.$transaction(
    async (tx) => {
      const order = await tx.paymentOrder.findFirst({
        where: {
          OR: [{ merchOrderId: cleanOrderRef }, { gatewayTransId: cleanOrderRef }],
        },
      });
      if (!order) {
        throw new HttpError(404, `Payment order ${cleanOrderRef} not found.`);
      }
      if (order.status !== 'PAID' && order.status !== 'PARTIALLY_REFUNDED') {
        throw new HttpError(
          400,
          `Cannot request refund for order in status ${order.status}.`,
        );
      }

      // Prevent concurrent or duplicate open refund requests on the same order
      const openExisting = await tx.refundRequest.findFirst({
        where: {
          paymentOrderId: order.id,
          status: { in: ['PENDING', 'APPROVED'] },
        },
      });
      if (openExisting) {
        throw new HttpError(
          409,
          `An active refund request (${openExisting.id}, status=${openExisting.status}) already exists for order ${order.merchOrderId}.`,
        );
      }

      const { seatNumbers: orderSeats } = decodeOrderSeatsAndStop(
        order.seatNumber,
        order.stopId,
      );
      const alreadyRefundedSeats = parseSeatArray(order.refundedSeatsJson);
      const requestedSeats =
        params.seatNumbers && params.seatNumbers.length > 0
          ? Array.from(new Set(params.seatNumbers)).sort((a, b) => a - b)
          : null;

      let targetSeats: number[] = [];
      if (requestedSeats) {
        for (const s of requestedSeats) {
          if (orderSeats.length > 0 && !orderSeats.includes(s)) {
            throw new HttpError(
              400,
              `Seat ${s} does not belong to order ${order.merchOrderId}.`,
            );
          }
          if (alreadyRefundedSeats.includes(s)) {
            throw new HttpError(
              409,
              `Seat ${s} on order ${order.merchOrderId} has already been refunded.`,
            );
          }
        }
        targetSeats = requestedSeats;
      } else {
        targetSeats = orderSeats.filter((s) => !alreadyRefundedSeats.includes(s));
      }

      // Locate original FARE transaction for exact commission split snapshot
      const fareRefs = [order.merchOrderId, order.gatewayTransId].filter(
        (r): r is string => Boolean(r && r.trim().length > 0),
      );
      const originalTx = await tx.transaction.findFirst({
        where: {
          driverId: order.driverId,
          type: TransactionType.FARE,
          status: TransactionStatus.COMPLETED,
          ...(fareRefs.length > 0 ? { reference: { in: fareRefs } } : { tripId: order.tripId }),
        },
        orderBy: { createdAt: 'desc' },
      });

      const orderGrossCents = parseScaledDecimal(
        originalTx?.grossAmount ?? order.amount,
        2,
      );
      const orderCommissionCents = parseScaledDecimal(
        originalTx?.commissionAmount ?? new Prisma.Decimal('0.00'),
        2,
      );
      const orderAddisCents = parseScaledDecimal(
        originalTx?.addispayShareAmount ?? new Prisma.Decimal('0.00'),
        2,
      );
      const orderTarifCents = orderCommissionCents - orderAddisCents;
      const orderDriverNetCents = orderGrossCents - orderCommissionCents;

      // Subtract amounts already reversed by prior APPROVED/COMPLETED requests on this order
      const priorReversed = await tx.refundRequest.aggregate({
        where: {
          paymentOrderId: order.id,
          status: { in: ['APPROVED', 'COMPLETED'] },
        },
        _sum: {
          grossAmount: true,
          driverNetReversal: true,
          commissionReversal: true,
          addispayShareReversal: true,
          tarifpayShareReversal: true,
        },
      });

      const remainingGrossCents =
        orderGrossCents -
        parseScaledDecimal(priorReversed._sum.grossAmount ?? '0.00', 2);
      const remainingDriverNetCents =
        orderDriverNetCents -
        parseScaledDecimal(priorReversed._sum.driverNetReversal ?? '0.00', 2);
      const remainingCommissionCents =
        orderCommissionCents -
        parseScaledDecimal(priorReversed._sum.commissionReversal ?? '0.00', 2);
      const remainingAddisCents =
        orderAddisCents -
        parseScaledDecimal(priorReversed._sum.addispayShareReversal ?? '0.00', 2);
      const remainingTarifCents = remainingCommissionCents - remainingAddisCents;

      if (remainingGrossCents <= 0n) {
        throw new HttpError(409, `Order ${order.merchOrderId} has no refundable balance left.`);
      }

      const totalSeatsCount = BigInt(Math.max(1, orderSeats.length));
      const remainingSeatsCount = Math.max(
        1,
        orderSeats.length - alreadyRefundedSeats.length,
      );
      const isFullRemainder =
        !requestedSeats ||
        orderSeats.length <= 1 ||
        targetSeats.length >= remainingSeatsCount;

      let grossReversalCents: bigint;
      let commissionReversalCents: bigint;
      let addisReversalCents: bigint;
      let tarifReversalCents: bigint;
      let driverNetReversalCents: bigint;

      if (isFullRemainder) {
        grossReversalCents = remainingGrossCents;
        commissionReversalCents = remainingCommissionCents;
        addisReversalCents = remainingAddisCents;
        tarifReversalCents = remainingTarifCents;
        driverNetReversalCents = remainingDriverNetCents;
      } else {
        const seatsCount = BigInt(targetSeats.length);
        grossReversalCents = roundDivHalfUp(
          orderGrossCents * seatsCount,
          totalSeatsCount,
        );
        if (grossReversalCents > remainingGrossCents) {
          grossReversalCents = remainingGrossCents;
        }
        commissionReversalCents = roundDivHalfUp(
          orderCommissionCents * seatsCount,
          totalSeatsCount,
        );
        if (commissionReversalCents > remainingCommissionCents) {
          commissionReversalCents = remainingCommissionCents;
        }
        addisReversalCents = roundDivHalfUp(
          orderAddisCents * seatsCount,
          totalSeatsCount,
        );
        if (addisReversalCents > commissionReversalCents) {
          addisReversalCents = commissionReversalCents;
        }
        tarifReversalCents = commissionReversalCents - addisReversalCents;
        driverNetReversalCents = grossReversalCents - commissionReversalCents;
      }

      const createdRow = await tx.refundRequest.create({
        data: {
          merchOrderId: order.merchOrderId,
          paymentOrderId: order.id,
          transactionId: originalTx?.id ?? null,
          driverId: order.driverId,
          passengerId: order.passengerId,
          seatNumbersJson:
            targetSeats.length > 0 ? JSON.stringify(targetSeats) : null,
          grossAmount: formatScaledDecimal(grossReversalCents, 2),
          driverNetReversal: formatScaledDecimal(driverNetReversalCents, 2),
          commissionReversal: formatScaledDecimal(commissionReversalCents, 2),
          addispayShareReversal: formatScaledDecimal(addisReversalCents, 2),
          tarifpayShareReversal: formatScaledDecimal(tarifReversalCents, 2),
          reason: cleanReason.slice(0, 300),
          status: RefundRequestStatus.PENDING,
          requestedById: params.requestedById,
        },
        include: {
          driver: {
            select: {
              id: true,
              fullName: true,
              phone: true,
              driverCode: true,
              plateNumber: true,
              balance: true,
            },
          },
          passenger: {
            select: { id: true, fullName: true, phone: true },
          },
          requestedBy: {
            select: { id: true, fullName: true, role: true },
          },
          reviewedBy: {
            select: { id: true, fullName: true, role: true },
          },
          completedBy: {
            select: { id: true, fullName: true, role: true },
          },
        },
      });

      await recordSensitiveAuditLog(tx, {
        actorType: 'ADMIN',
        actorId: params.actorLabel ?? params.requestedById,
        action: 'REFUND_REQUEST_CREATED',
        status: 'SUCCESS',
        targetType: 'REFUND_REQUEST',
        targetId: createdRow.id,
        previousValues: null,
        newValues: {
          merchOrderId: createdRow.merchOrderId,
          status: createdRow.status,
          seatNumbers: targetSeats,
          grossAmount: createdRow.grossAmount,
          driverNetReversal: createdRow.driverNetReversal,
          commissionReversal: createdRow.commissionReversal,
          reason: cleanReason,
        },
        req: params.req,
        details: `req=${createdRow.id} order=${createdRow.merchOrderId} gross=${Number(createdRow.grossAmount).toFixed(2)} reason=${cleanReason}`,
      });

      return createdRow;
    },
    { maxWait: 15000, timeout: 25000 },
  );

  return created;
}

/**
 * Approves a PENDING refund request inside an atomic transaction:
 * - Enforces separation of duties: requester cannot approve their own refund request.
 * - Uses conditional updateMany (`status: PENDING`) to block concurrent double-approval.
 * - Reverses driver balance (tracking any negative shortfall if already withdrawn),
 *   writes a negative REFUND ledger entry with commission split reversals, updates trip/passenger totals,
 *   and invalidates affected campaign entries.
 */
export async function approveRefundRequest(params: {
  requestId: string;
  reviewerId: string;
  reviewerLabel?: string;
  reviewNote?: string;
  req?: Request;
}) {
  const { requestId, reviewerId, reviewerLabel, reviewNote, req } = params;

  const result = await prisma.$transaction(
    async (tx) => {
      const existing = await tx.refundRequest.findUnique({
        where: { id: requestId },
      });
      if (!existing) {
        throw new HttpError(404, 'Refund request not found.');
      }
      if (existing.requestedById === reviewerId) {
        throw new HttpError(
          403,
          'You cannot approve your own refund request. Another Finance or Super Admin reviewer must approve it.',
        );
      }
      if (existing.status !== 'PENDING') {
        throw new HttpError(
          409,
          `Refund request is already ${existing.status} and cannot be approved again.`,
        );
      }

      const now = new Date();
      // Atomic conditional claim blocks simultaneous double-approval races
      const claimed = await tx.refundRequest.updateMany({
        where: {
          id: existing.id,
          status: RefundRequestStatus.PENDING,
          requestedById: { not: reviewerId },
        },
        data: {
          status: RefundRequestStatus.APPROVED,
          reviewedById: reviewerId,
          reviewedAt: now,
          reviewNote: reviewNote?.trim().slice(0, 300) || null,
        },
      });
      if (claimed.count !== 1) {
        throw new HttpError(
          409,
          'Refund request was already processed concurrently.',
        );
      }

      const [driver, order] = await Promise.all([
        tx.driver.findUnique({ where: { id: existing.driverId } }),
        tx.paymentOrder.findUnique({ where: { id: existing.paymentOrderId } }),
      ]);
      if (!driver || !order) {
        throw new HttpError(404, 'Associated driver or payment order missing.');
      }

      const driverNetCents = parseScaledDecimal(existing.driverNetReversal, 2);
      const currentBalanceCents = parseScaledDecimal(driver.balance, 2);

      // Compute shortfall if driver has already withdrawn part/all of the fare;
      // driver balance is allowed to go negative so future earnings/withdrawals settle debt.
      let shortfallCents = 0n;
      if (currentBalanceCents < driverNetCents) {
        shortfallCents =
          currentBalanceCents >= 0n
            ? driverNetCents - currentBalanceCents
            : driverNetCents;
      }

      await tx.driver.update({
        where: { id: driver.id },
        data: {
          balance: { decrement: existing.driverNetReversal },
          totalIncome: { decrement: existing.driverNetReversal },
        },
      });

      const updatedReq = await tx.refundRequest.update({
        where: { id: existing.id },
        data: {
          driverBalanceShortfall: formatScaledDecimal(shortfallCents, 2),
        },
        include: {
          driver: {
            select: {
              id: true,
              fullName: true,
              phone: true,
              driverCode: true,
              plateNumber: true,
              balance: true,
            },
          },
          passenger: {
            select: { id: true, fullName: true, phone: true },
          },
          requestedBy: {
            select: { id: true, fullName: true, role: true },
          },
          reviewedBy: {
            select: { id: true, fullName: true, role: true },
          },
          completedBy: {
            select: { id: true, fullName: true, role: true },
          },
        },
      });

      // Record negative REFUND accounting ledger entry
      await tx.transaction.create({
        data: {
          driverId: driver.id,
          tripId: order.tripId,
          passengerId: existing.passengerId,
          type: TransactionType.REFUND,
          status: TransactionStatus.COMPLETED,
          amount: existing.driverNetReversal.negated(),
          grossAmount: existing.grossAmount.negated(),
          commissionAmount: existing.commissionReversal.negated(),
          addispayShareAmount: existing.addispayShareReversal.negated(),
          tarifpayShareAmount: existing.tarifpayShareReversal.negated(),
          reference: order.merchOrderId,
          failureReason: `Refund approved (${existing.reason})`.slice(0, 300),
          completedAt: now,
        },
      });

      await tx.trip.update({
        where: { id: order.tripId },
        data: {
          totalPaid: { decrement: existing.grossAmount },
        },
      });

      if (existing.passengerId) {
        await tx.passenger.update({
          where: { id: existing.passengerId },
          data: {
            totalSpent: { decrement: existing.grossAmount },
          },
        });
      }

      const seats = parseSeatArray(existing.seatNumbersJson);
      const invalidation = await invalidateEntriesForPaymentOrderInTx(tx, {
        merchOrderId: order.merchOrderId,
        seatNumbers: seats.length > 0 ? seats : undefined,
        reason: existing.reason,
        adminEmail: reviewerLabel ?? reviewerId,
        ip: req?.ip ?? null,
        refundedAmountOverride: new Prisma.Decimal(
          Number(order.refundedAmount) + Number(existing.grossAmount),
        ),
      });

      const diff = diffAuditValues(
        {
          status: existing.status,
          reviewedById: existing.reviewedById,
          reviewNote: existing.reviewNote,
          driverBalanceShortfall: existing.driverBalanceShortfall,
          driverBalance: driver.balance,
        },
        {
          status: updatedReq.status,
          reviewedById: updatedReq.reviewedById,
          reviewNote: updatedReq.reviewNote,
          driverBalanceShortfall: updatedReq.driverBalanceShortfall,
          driverBalance: updatedReq.driver?.balance ?? driver.balance,
          invalidatedEntries: invalidation.invalidatedEntryNumbers,
        },
      );

      await recordSensitiveAuditLog(tx, {
        actorType: 'ADMIN',
        actorId: reviewerLabel ?? reviewerId,
        action: 'REFUND_REQUEST_APPROVED',
        status: 'SUCCESS',
        targetType: 'REFUND_REQUEST',
        targetId: updatedReq.id,
        previousValues: diff.previousValues,
        newValues: diff.newValues,
        req,
        details: `req=${updatedReq.id} order=${updatedReq.merchOrderId} gross=${Number(updatedReq.grossAmount).toFixed(2)} shortfall=${Number(updatedReq.driverBalanceShortfall).toFixed(2)}`,
      });

      return {
        refundRequest: updatedReq,
        invalidatedEntryNumbers: invalidation.invalidatedEntryNumbers,
      };
    },
    { maxWait: 20000, timeout: 45000 },
  );

  return result;
}

export async function rejectRefundRequest(params: {
  requestId: string;
  reviewerId: string;
  reviewerLabel?: string;
  reviewNote: string;
  req?: Request;
}) {
  const cleanNote = params.reviewNote.trim();
  if (cleanNote.length < 3) {
    throw new HttpError(400, 'Enter a rejection note (min 3 characters).');
  }

  return prisma.$transaction(
    async (tx) => {
      const existing = await tx.refundRequest.findUnique({
        where: { id: params.requestId },
      });
      if (!existing) {
        throw new HttpError(404, 'Refund request not found.');
      }
      if (existing.requestedById === params.reviewerId) {
        throw new HttpError(
          403,
          'You cannot reject your own refund request.',
        );
      }
      if (existing.status !== 'PENDING') {
        throw new HttpError(
          409,
          `Refund request is already ${existing.status}.`,
        );
      }

      const claimed = await tx.refundRequest.updateMany({
        where: {
          id: existing.id,
          status: RefundRequestStatus.PENDING,
          requestedById: { not: params.reviewerId },
        },
        data: {
          status: RefundRequestStatus.REJECTED,
          reviewedById: params.reviewerId,
          reviewedAt: new Date(),
          reviewNote: cleanNote.slice(0, 300),
        },
      });
      if (claimed.count !== 1) {
        throw new HttpError(409, 'Refund request was already processed concurrently.');
      }

      const updated = await tx.refundRequest.findUniqueOrThrow({
        where: { id: existing.id },
        include: {
          driver: {
            select: {
              id: true,
              fullName: true,
              phone: true,
              driverCode: true,
              plateNumber: true,
              balance: true,
            },
          },
          passenger: {
            select: { id: true, fullName: true, phone: true },
          },
          requestedBy: {
            select: { id: true, fullName: true, role: true },
          },
          reviewedBy: {
            select: { id: true, fullName: true, role: true },
          },
          completedBy: {
            select: { id: true, fullName: true, role: true },
          },
        },
      });

      const diff = diffAuditValues(
        {
          status: existing.status,
          reviewedById: existing.reviewedById,
          reviewNote: existing.reviewNote,
        },
        {
          status: updated.status,
          reviewedById: updated.reviewedById,
          reviewNote: cleanNote,
        },
      );

      await recordSensitiveAuditLog(tx, {
        actorType: 'ADMIN',
        actorId: params.reviewerLabel ?? params.reviewerId,
        action: 'REFUND_REQUEST_REJECTED',
        status: 'SUCCESS',
        targetType: 'REFUND_REQUEST',
        targetId: updated.id,
        previousValues: diff.previousValues,
        newValues: diff.newValues,
        req: params.req,
        details: `req=${updated.id} note=${cleanNote}`,
      });

      return updated;
    },
    { maxWait: 15000, timeout: 20000 },
  );
}

/**
 * Marks an APPROVED refund request COMPLETED once Finance supplies the verified
 * manual transfer reference from sending the refund back to the passenger.
 */
export async function completeRefundRequest(params: {
  requestId: string;
  completedById: string;
  completedByLabel?: string;
  transferReference: string;
  req?: Request;
}) {
  const cleanRef = params.transferReference.trim();
  if (cleanRef.length < 3 || cleanRef.length > 128) {
    throw new HttpError(
      400,
      'Provide a valid manual transfer reference (3-128 characters) to mark refund COMPLETED.',
    );
  }

  return prisma.$transaction(
    async (tx) => {
      const existing = await tx.refundRequest.findUnique({
        where: { id: params.requestId },
      });
      if (!existing) {
        throw new HttpError(404, 'Refund request not found.');
      }
      if (existing.requestedById === params.completedById) {
        throw new HttpError(
          403,
          'Requester cannot mark their own refund request as completed.',
        );
      }
      if (existing.status !== 'APPROVED') {
        throw new HttpError(
          409,
          `Only APPROVED refund requests can be marked COMPLETED (current status: ${existing.status}).`,
        );
      }

      const claimed = await tx.refundRequest.updateMany({
        where: {
          id: existing.id,
          status: RefundRequestStatus.APPROVED,
        },
        data: {
          status: RefundRequestStatus.COMPLETED,
          transferReference: cleanRef,
          completedById: params.completedById,
          completedAt: new Date(),
        },
      });
      if (claimed.count !== 1) {
        throw new HttpError(409, 'Refund request was already completed concurrently.');
      }

      const updated = await tx.refundRequest.findUniqueOrThrow({
        where: { id: existing.id },
        include: {
          driver: {
            select: {
              id: true,
              fullName: true,
              phone: true,
              driverCode: true,
              plateNumber: true,
              balance: true,
            },
          },
          passenger: {
            select: { id: true, fullName: true, phone: true },
          },
          requestedBy: {
            select: { id: true, fullName: true, role: true },
          },
          reviewedBy: {
            select: { id: true, fullName: true, role: true },
          },
          completedBy: {
            select: { id: true, fullName: true, role: true },
          },
        },
      });

      const diff = diffAuditValues(
        {
          status: existing.status,
          transferReference: existing.transferReference,
          completedById: existing.completedById,
        },
        {
          status: updated.status,
          transferReference: updated.transferReference,
          completedById: updated.completedById,
        },
      );

      await recordSensitiveAuditLog(tx, {
        actorType: 'ADMIN',
        actorId: params.completedByLabel ?? params.completedById,
        action: 'REFUND_REQUEST_COMPLETED',
        status: 'SUCCESS',
        targetType: 'REFUND_REQUEST',
        targetId: updated.id,
        previousValues: diff.previousValues,
        newValues: diff.newValues,
        req: params.req,
        details: `req=${updated.id} transferRef=${cleanRef}`,
      });

      return updated;
    },
    { maxWait: 15000, timeout: 20000 },
  );
}
