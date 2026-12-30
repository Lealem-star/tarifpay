import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { optionalPassenger, signPassengerToken } from '../middleware/auth';
import { asyncHandler, HttpError } from '../middleware/error';
import { recordAuditLog } from '../services/auditLog.service';
import {
  createAddisPayOrder,
  isAddisPayLiveConfigured,
} from '../services/addispay.service';
import { invalidateEntriesForPaymentOrder } from '../services/campaign.service';
import {
  assertLivePaymentsCommissionConfigured,
  calculateOrderTotalFromFare,
  getCommissionConfigRecord,
} from '../services/commission.service';
import { settlePaymentOrder } from '../services/paymentSettlement.service';
import {
  decodeOrderSeatsAndStop,
  encodeOrderSeatsAndStop,
  normalizePhone,
  parseSeatsJson,
} from '../utils/driverSerializer';

export const addispayRouter = Router();

const passengerPhoneSchema = z
  .string()
  .transform(normalizePhone)
  .refine((v) => /^[97]\d{8}$/.test(v), {
    message: 'Enter a valid phone number (09xxxxxxxx or 07xxxxxxxx).',
  });

const preOrderSchema = z.object({
  driverCode: z.string().trim().min(4),
  seatNumber: z.coerce.number().int().min(1).max(60).optional(),
  seatNumbers: z.array(z.coerce.number().int().min(1).max(60)).max(60).optional(),
  amount: z.coerce.number().positive('Enter an amount above 0.').optional(),
  stopId: z.string().trim().optional(),
  phone: passengerPhoneSchema.optional(),
  fullName: z.string().trim().max(120).optional(),
  redirectUrl: z.string().url().optional(),
});

const sandboxConfirmSchema = z.object({
  merchOrderId: z.string().trim().min(4),
});

function cleanDriverCode(raw: string): string {
  return raw.trim().replace(/^(?:TP|LK)-/i, '').replace(/\s+/g, '');
}

function appendOrderParamToRedirect(
  rawUrl: string | undefined,
  merchOrderId: string,
): string | undefined {
  if (!rawUrl) return undefined;
  if (rawUrl.includes('merchOrderId=')) return rawUrl;
  const separator = rawUrl.includes('?') ? '&' : '?';
  return `${rawUrl}${separator}merchOrderId=${encodeURIComponent(merchOrderId)}`;
}

/**
 * Creates a pending PaymentOrder in TiDB and initializes an AddisPay Checkout API v2 order.
 * If the passenger provides their phone number during checkout, links/creates their Passenger profile
 * and returns a session JWT so they don't need a separate login screen before choosing a seat.
 */
addispayRouter.post(
  '/pre-order',
  optionalPassenger,
  asyncHandler(async (req, res) => {
    const input = preOrderSchema.parse(req.body);
    const driverCode = cleanDriverCode(input.driverCode);

    await assertLivePaymentsCommissionConfigured();

    const driver = await prisma.driver.findUnique({ where: { driverCode } });
    if (!driver || !driver.isVerified || driver.isSuspended) {
      throw new HttpError(404, 'Driver not found or not verified.');
    }

    const active = await prisma.trip.findFirst({
      where: { driverId: driver.id, status: 'ACTIVE' },
      orderBy: { startedAt: 'desc' },
    });
    if (!active) {
      throw new HttpError(400, 'Driver has no active trip right now.');
    }

    const selectedSeats = Array.from(
      new Set([
        ...(input.seatNumbers ?? []),
        ...(input.seatNumber !== undefined ? [input.seatNumber] : []),
      ]),
    ).sort((a, b) => a - b);

    const seats = parseSeatsJson(active.seatsJson, active.seatCount);
    if (selectedSeats.length > 0) {
      for (const seatNum of selectedSeats) {
        if (seatNum > active.seatCount) {
          throw new HttpError(
            400,
            `Seat ${seatNum} is out of range for ${driver.carModel} (${active.seatCount} seats).`,
          );
        }
        if (seats[seatNum - 1]) {
          throw new HttpError(409, `Seat ${seatNum} is already paid.`);
        }
      }
    } else if (driver.paymentMode === 'ADVANCED') {
      throw new HttpError(400, 'Please select at least one seat.');
    }

    let passengerId = req.passengerId ?? null;
    let issuedToken: string | undefined;
    let passengerRecord: {
      id: string;
      fullName: string;
      phone: string | null;
      coinsBalance: number;
      lifetimeCoins: number;
      totalTrips: number;
      totalSpent: number;
    } | null = null;

    if (!passengerId && input.phone) {
      const webOpenId = `web_${input.phone}`;
      const existingPassenger = await prisma.passenger.findFirst({
        where: {
          OR: [{ externalId: webOpenId }, { phone: input.phone }],
        },
      });

      const cleanName = input.fullName?.trim();
      if (!existingPassenger && (!cleanName || cleanName.length < 2)) {
        throw new HttpError(
          400,
          'Enter your full name and phone number to continue.',
        );
      }

      const upserted = existingPassenger
        ? await prisma.passenger.update({
            where: { id: existingPassenger.id },
            data: {
              ...(cleanName && cleanName.length >= 2
                ? { fullName: cleanName }
                : {}),
              phone: input.phone,
            },
          })
        : await prisma.passenger.create({
            data: {
              externalId: webOpenId,
              fullName: cleanName!,
              phone: input.phone,
            },
          });

      passengerId = upserted.id;
      issuedToken = signPassengerToken(upserted.id);
      passengerRecord = {
        id: upserted.id,
        fullName: upserted.fullName,
        phone: upserted.phone,
        coinsBalance: upserted.coinsBalance,
        lifetimeCoins: upserted.lifetimeCoins,
        totalTrips: upserted.totalTrips,
        totalSpent: Number(upserted.totalSpent),
      };
    }

    const seatMultiplier = Math.max(1, selectedSeats.length);
    let fareAmount = input.amount;
    if (fareAmount === undefined) {
      const routeId = active.routeId ?? driver.activeRouteId;
      const route = routeId
        ? await prisma.route.findUnique({
            where: { id: routeId },
            include: { stops: true },
          })
        : null;
      let unitFare: number;
      if (input.stopId && route) {
        const stop = route.stops.find((s) => s.id === input.stopId);
        if (!stop) throw new HttpError(404, 'Selected stop not found.');
        unitFare = Number(stop.fare);
      } else {
        unitFare = route ? Number(route.fare) : 50;
      }
      fareAmount = Number((unitFare * seatMultiplier).toFixed(2));
    }

    const { seatNumber: storedSeatNumber, encodedStopId } =
      encodeOrderSeatsAndStop(selectedSeats, input.stopId);

    const commissionConfig = await getCommissionConfigRecord();
    const orderTotals = calculateOrderTotalFromFare(fareAmount, commissionConfig);
    const totalPayableAmount = Number(orderTotals.grossAmount);
    const commissionAmount = Number(orderTotals.commissionAmount);
    const commissionPercent = Number(orderTotals.commissionPercentApplied);

    const seatLabel =
      selectedSeats.length > 1
        ? ` Seats ${selectedSeats.join(',')}`
        : selectedSeats.length === 1
          ? ` Seat ${selectedSeats[0]}`
          : '';

    const merchOrderId = `AP${Date.now()}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const created = await createAddisPayOrder({
      txRef: merchOrderId,
      title: `TarifPay ${driver.fullName}${seatLabel}`,
      amount: totalPayableAmount,
      phone: input.phone ?? '911000000',
      fullName: input.fullName,
      redirectUrl: appendOrderParamToRedirect(input.redirectUrl, merchOrderId),
    });

    const order = await prisma.paymentOrder.create({
      data: {
        merchOrderId,
        prepayId: created.uuid,
        driverId: driver.id,
        tripId: active.id,
        passengerId,
        seatNumber: storedSeatNumber,
        stopId: encodedStopId,
        amount: orderTotals.grossAmount,
        status: 'PENDING',
      },
    });

    res.status(201).json({
      mode: created.mode,
      orderId: order.id,
      merchOrderId: order.merchOrderId,
      uuid: created.uuid,
      checkoutUrl: created.checkoutUrl,
      baseFare: fareAmount,
      commissionAmount,
      commissionPercent,
      amount: totalPayableAmount,
      seatNumber: order.seatNumber,
      seatNumbers: selectedSeats,
      ...(issuedToken ? { token: issuedToken } : {}),
      ...(passengerRecord ? { passenger: passengerRecord } : {}),
      driver: {
        driverCode: driver.driverCode,
        fullName: driver.fullName,
        carModel: driver.carModel,
        plateNumber: driver.plateNumber,
      },
    });
  }),
);

/**
 * AddisPay server-to-server payment callback webhook (`success_callback_url` / `error_callback_url`).
 */
addispayRouter.post(
  '/notify',
  asyncHandler(async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const dataObj =
      body.data && typeof body.data === 'object'
        ? (body.data as Record<string, unknown>)
        : body;

    const merchOrderId = String(
      dataObj.tx_ref ??
        body.tx_ref ??
        dataObj.merch_order_id ??
        body.merch_order_id ??
        '',
    ).trim();

    const outcomeHint = String(req.query.outcome ?? '')
      .trim()
      .toLowerCase();

    const rawStatusField =
      dataObj.status ??
      body.status ??
      dataObj.payment_status ??
      body.payment_status;
    const statusRaw = rawStatusField
      ? String(rawStatusField).trim().toLowerCase()
      : '';

    const transId =
      typeof dataObj.uuid === 'string'
        ? dataObj.uuid
        : typeof dataObj.transaction_id === 'string'
          ? dataObj.transaction_id
          : undefined;

    if (!merchOrderId) {
      throw new HttpError(400, 'Missing tx_ref / merchOrderId.');
    }

    const isRefundStatus =
      statusRaw === 'refunded' ||
      statusRaw === 'reversed' ||
      statusRaw === 'chargeback';

    const isFailureStatus =
      outcomeHint === 'error' ||
      statusRaw === 'failed' ||
      statusRaw === 'error' ||
      statusRaw === 'cancelled' ||
      statusRaw === 'canceled' ||
      statusRaw === 'expired';

    const isSuccessStatus =
      !isFailureStatus &&
      !isRefundStatus &&
      (statusRaw === 'success' ||
        statusRaw === 'completed' ||
        statusRaw === 'paid' ||
        statusRaw === 'pay_success' ||
        (outcomeHint === 'success' && statusRaw === ''));

    if (isRefundStatus) {
      await invalidateEntriesForPaymentOrder({
        merchOrderId,
        reason: `Gateway webhook status: ${statusRaw}`,
        adminEmail: 'SYSTEM',
        ip: req.ip ?? null,
      }).catch(() => undefined);
    } else if (isFailureStatus) {
      await prisma.paymentOrder.updateMany({
        where: { merchOrderId, status: 'PENDING' },
        data: { status: 'FAILED' },
      });
      recordAuditLog({
        actorType: 'SYSTEM',
        action: 'ADDISPAY_NOTIFY_FAILED',
        status: 'FAILURE',
        req,
        details: `${merchOrderId} (${statusRaw || outcomeHint})`,
      });
    } else if (isSuccessStatus) {
      await settlePaymentOrder(merchOrderId, transId);
      recordAuditLog({
        actorType: 'SYSTEM',
        action: 'ADDISPAY_NOTIFY_SETTLED',
        status: 'SUCCESS',
        req,
        details: merchOrderId,
      });
    } else {
      recordAuditLog({
        actorType: 'SYSTEM',
        action: 'ADDISPAY_NOTIFY_IGNORED',
        status: 'FAILURE',
        req,
        details: `${merchOrderId} (unrecognized status: ${statusRaw || 'empty'})`,
      });
    }

    res.json({ ok: true, status: 'received' });
  }),
);

/**
 * Sandbox simulator confirmation endpoint (disabled when ADDISPAY_MODE=live).
 */
addispayRouter.post(
  '/sandbox-confirm',
  asyncHandler(async (req, res) => {
    if (isAddisPayLiveConfigured()) {
      throw new HttpError(
        403,
        'Sandbox confirmation is disabled while ADDISPAY_MODE=live.',
      );
    }

    const { merchOrderId } = sandboxConfirmSchema.parse(req.body);
    const settled = await settlePaymentOrder(
      merchOrderId,
      `AP_SBX_${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    );

    res.json({
      ok: true,
      ...settled,
    });
  }),
);

/**
 * Verifies current backend settlement state of an AddisPay PaymentOrder.
 */
addispayRouter.get(
  '/orders/:merchOrderId',
  optionalPassenger,
  asyncHandler(async (req, res) => {
    const merchOrderId = String(req.params.merchOrderId ?? '').trim();
    if (!merchOrderId || merchOrderId.length < 4) {
      throw new HttpError(400, 'Invalid merchOrderId.');
    }

    const order = await prisma.paymentOrder.findUnique({
      where: { merchOrderId },
      select: {
        id: true,
        merchOrderId: true,
        status: true,
        amount: true,
        seatNumber: true,
        stopId: true,
        passengerId: true,
        paidAt: true,
        createdAt: true,
        campaignEntries: {
          orderBy: { sequenceNumber: 'asc' },
          select: {
            publicEntryNumber: true,
            status: true,
            seatNumber: true,
          },
        },
      },
    });

    if (!order) {
      throw new HttpError(404, 'Payment order not found.');
    }

    const { seatNumbers } = decodeOrderSeatsAndStop(
      order.seatNumber,
      order.stopId,
    );

    res.json({
      merchOrderId: order.merchOrderId,
      status: order.status,
      amount: Number(order.amount),
      seatNumber: order.seatNumber,
      seatNumbers,
      coinsEarned: 0,
      campaignEntries: order.campaignEntries,
      paidAt: order.paidAt ? order.paidAt.toISOString() : null,
      createdAt: order.createdAt.toISOString(),
    });
  }),
);
