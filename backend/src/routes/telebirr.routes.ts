import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { optionalPassenger, signPassengerToken } from '../middleware/auth';
import { asyncHandler, HttpError } from '../middleware/error';
import { recordAuditLog } from '../services/auditLog.service';
import { settlePaymentOrder } from '../services/paymentSettlement.service';
import {
  createTelebirrPreOrder,
  isTelebirrLiveConfigured,
  resolveMiniAppIdentity,
  verifyTelebirrSignature,
} from '../services/telebirr.service';
import { parseSeatsJson } from '../utils/driverSerializer';

export const telebirrRouter = Router();

const authSchema = z.object({
  authCode: z.string().trim().min(1).default('sandbox_auth_code'),
  demoName: z.string().trim().max(120).optional(),
  demoPhone: z.string().trim().max(20).optional(),
});

const preOrderSchema = z.object({
  driverCode: z.string().trim().min(4),
  seatNumber: z.coerce.number().int().min(1).max(40).optional(),
  amount: z.coerce.number().positive('Enter an amount above 0.').optional(),
  stopId: z.string().trim().optional(),
});

const sandboxConfirmSchema = z.object({
  merchOrderId: z.string().trim().min(4),
});

function cleanDriverCode(raw: string): string {
  return raw.trim().replace(/^(?:TP|LK)-/i, '').replace(/\s+/g, '');
}

/**
 * Exchanges Macle Mini App auth token for a TarifPay passenger session.
 */
telebirrRouter.post(
  '/auth',
  asyncHandler(async (req, res) => {
    const input = authSchema.parse(req.body);
    const identity = await resolveMiniAppIdentity(input);

    const passenger = await prisma.passenger.upsert({
      where: { telebirrOpenId: identity.openId },
      update: {
        ...(input.demoName ? { fullName: identity.fullName } : {}),
        ...(identity.phone ? { phone: identity.phone } : {}),
      },
      create: {
        telebirrOpenId: identity.openId,
        fullName: identity.fullName,
        phone: identity.phone ?? null,
      },
    });

    const token = signPassengerToken(passenger.id);

    res.json({
      mode: identity.mode,
      token,
      passenger: {
        id: passenger.id,
        fullName: passenger.fullName,
        phone: passenger.phone,
        coinsBalance: passenger.coinsBalance,
        lifetimeCoins: passenger.lifetimeCoins,
        totalTrips: passenger.totalTrips,
        totalSpent: Number(passenger.totalSpent),
      },
    });
  }),
);

/**
 * Creates a pending PaymentOrder in TiDB and requests a Telebirr preOrder (`prepay_id` + `rawRequest`).
 */
telebirrRouter.post(
  '/pre-order',
  optionalPassenger,
  asyncHandler(async (req, res) => {
    const input = preOrderSchema.parse(req.body);
    const driverCode = cleanDriverCode(input.driverCode);

    const driver = await prisma.driver.findUnique({ where: { driverCode } });
    if (!driver || !driver.isVerified) {
      throw new HttpError(404, 'Driver not found or not verified.');
    }

    const active = await prisma.trip.findFirst({
      where: { driverId: driver.id, status: 'ACTIVE' },
      orderBy: { startedAt: 'desc' },
    });
    if (!active) {
      throw new HttpError(400, 'Driver has no active trip right now.');
    }

    const seats = parseSeatsJson(active.seatsJson, active.seatCount);
    if (input.seatNumber !== undefined) {
      if (input.seatNumber > active.seatCount) {
        throw new HttpError(
          400,
          `Seat ${input.seatNumber} is out of range for ${driver.carModel} (${active.seatCount} seats).`,
        );
      }
      if (seats[input.seatNumber - 1]) {
        throw new HttpError(409, `Seat ${input.seatNumber} is already paid.`);
      }
    } else if (driver.paymentMode === 'ADVANCED') {
      throw new HttpError(400, 'Please select a seat number.');
    }

    let fareAmount = input.amount;
    if (fareAmount === undefined) {
      const routeId = active.routeId ?? driver.activeRouteId;
      const route = routeId
        ? await prisma.route.findUnique({
            where: { id: routeId },
            include: { stops: true },
          })
        : null;
      if (input.stopId && route) {
        const stop = route.stops.find((s) => s.id === input.stopId);
        if (!stop) throw new HttpError(404, 'Selected stop not found.');
        fareAmount = Number(stop.fare);
      } else {
        fareAmount = route ? Number(route.fare) : 50;
      }
    }

    const merchOrderId = `TP${Date.now()}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const preOrder = await createTelebirrPreOrder({
      merchOrderId,
      title: `TarifPay ${driver.fullName}${input.seatNumber ? ` Seat ${input.seatNumber}` : ''}`,
      amount: fareAmount,
    });

    const order = await prisma.paymentOrder.create({
      data: {
        merchOrderId,
        prepayId: preOrder.prepayId,
        driverId: driver.id,
        tripId: active.id,
        passengerId: req.passengerId ?? null,
        seatNumber: input.seatNumber ?? null,
        stopId: input.stopId ?? null,
        amount: fareAmount,
        status: 'PENDING',
      },
    });

    res.status(201).json({
      mode: preOrder.mode,
      orderId: order.id,
      merchOrderId: order.merchOrderId,
      prepayId: preOrder.prepayId,
      rawRequest: preOrder.rawRequest,
      amount: fareAmount,
      seatNumber: order.seatNumber,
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
 * Telebirr server-to-server payment notification webhook.
 */
telebirrRouter.post(
  '/notify',
  asyncHandler(async (req, res) => {
    const body = req.body as Record<string, unknown>;

    if (isTelebirrLiveConfigured()) {
      const valid = verifyTelebirrSignature(body);
      if (!valid) {
        recordAuditLog({
          actorType: 'SYSTEM',
          action: 'TELEBIRR_NOTIFY_INVALID_SIG',
          status: 'FAILURE',
          req,
        });
        throw new HttpError(401, 'Invalid Telebirr webhook signature.');
      }
    }

    const merchOrderId = String(body.merch_order_id ?? '').trim();
    const tradeStatus = String(body.trade_status ?? 'Completed');
    const telebirrTransId =
      typeof body.payment_order_id === 'string'
        ? body.payment_order_id
        : typeof body.trans_id === 'string'
          ? body.trans_id
          : undefined;

    if (!merchOrderId) {
      throw new HttpError(400, 'Missing merch_order_id.');
    }

    if (tradeStatus.toLowerCase() === 'completed' || tradeStatus.toLowerCase() === 'pay_success') {
      await settlePaymentOrder(merchOrderId, telebirrTransId);
      recordAuditLog({
        actorType: 'SYSTEM',
        action: 'TELEBIRR_NOTIFY_SETTLED',
        status: 'SUCCESS',
        req,
        details: merchOrderId,
      });
    } else {
      await prisma.paymentOrder.updateMany({
        where: { merchOrderId, status: 'PENDING' },
        data: { status: 'FAILED' },
      });
    }

    res.json({ code: '0', msg: 'success' });
  }),
);

/**
 * Sandbox simulator confirmation endpoint (disabled when TELEBIRR_MODE=live).
 */
telebirrRouter.post(
  '/sandbox-confirm',
  asyncHandler(async (req, res) => {
    if (isTelebirrLiveConfigured()) {
      throw new HttpError(
        403,
        'Sandbox confirmation is disabled while TELEBIRR_MODE=live.',
      );
    }

    const { merchOrderId } = sandboxConfirmSchema.parse(req.body);
    const settled = await settlePaymentOrder(
      merchOrderId,
      `SBX_${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    );

    res.json({
      ok: true,
      ...settled,
    });
  }),
);

/**
 * Verifies current backend settlement state of a Telebirr PaymentOrder.
 * Frontend must poll/check this endpoint rather than trusting client-side SDK callbacks alone.
 */
telebirrRouter.get(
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
        merchOrderId: true,
        status: true,
        amount: true,
        seatNumber: true,
        passengerId: true,
        paidAt: true,
        createdAt: true,
      },
    });

    if (!order) {
      throw new HttpError(404, 'Payment order not found.');
    }

    res.json({
      merchOrderId: order.merchOrderId,
      status: order.status,
      amount: Number(order.amount),
      seatNumber: order.seatNumber,
      coinsEarned: order.status === 'PAID' && order.passengerId ? 10 : 0,
      paidAt: order.paidAt ? order.paidAt.toISOString() : null,
      createdAt: order.createdAt.toISOString(),
    });
  }),
);
