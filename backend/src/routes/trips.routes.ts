import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { asyncHandler, HttpError } from '../middleware/error';
import { evaluateAndIssueDriverTripEntryInTx } from '../services/campaign.service';
import {
  createEmptySeatsJson,
  getSeatCountForCarModel,
  parseSeatsJson,
  serializeDriver,
  serializeTransaction,
  serializeTrip,
} from '../utils/driverSerializer';

export const tripsRouter = Router();

tripsRouter.use(requireAuth);

const paySchema = z
  .object({
    seatNumber: z.coerce.number().int().min(1).max(60).optional(),
    amount: z.coerce.number().positive('Enter an amount above 0.').optional(),
  })
  .refine((v) => v.seatNumber !== undefined || v.amount !== undefined, {
    message: 'Provide either a seatNumber or an amount.',
  });

tripsRouter.post(
  '/start',
  asyncHandler(async (req, res) => {
    const driver = await prisma.driver.findUnique({ where: { id: req.driverId! } });
    if (!driver) {
      throw new HttpError(404, 'Driver not found');
    }

    const existing = await prisma.trip.findFirst({
      where: { driverId: driver.id, status: 'ACTIVE' },
      orderBy: { startedAt: 'desc' },
    });

    if (existing) {
      res.json({ activeTrip: serializeTrip(existing) });
      return;
    }

    const seatCount = getSeatCountForCarModel(driver.carModel, driver.seatCount);
    const created = await prisma.trip.create({
      data: {
        driverId: driver.id,
        routeId: driver.activeRouteId,
        status: 'ACTIVE',
        seatCount,
        seatsJson: createEmptySeatsJson(seatCount),
      },
    });

    res.status(201).json({ activeTrip: serializeTrip(created) });
  }),
);

tripsRouter.post(
  '/active/finish',
  asyncHandler(async (req, res) => {
    const { updatedDriver, campaignVerification } = await prisma.$transaction(
      async (tx) => {
        const active = await tx.trip.findFirst({
          where: { driverId: req.driverId!, status: 'ACTIVE' },
          orderBy: { startedAt: 'desc' },
        });

        if (!active) {
          throw new HttpError(400, 'No active trip to finish.');
        }

        const [, driver] = await Promise.all([
          tx.trip.update({
            where: { id: active.id },
            data: {
              status: 'FINISHED',
              finishedAt: new Date(),
            },
          }),
          tx.driver.update({
            where: { id: req.driverId! },
            data: {
              totalTrips: { increment: 1 },
            },
          }),
        ]);

        const verification = await evaluateAndIssueDriverTripEntryInTx(
          tx,
          active.id,
        );

        return { updatedDriver: driver, campaignVerification: verification };
      },
      { maxWait: 20000, timeout: 45000 },
    );

    res.json({
      driver: serializeDriver(updatedDriver),
      activeTrip: null,
      campaignEntry: campaignVerification,
    });
  }),
);

tripsRouter.post(
  '/active/cancel',
  asyncHandler(async (req, res) => {
    const active = await prisma.trip.findFirst({
      where: { driverId: req.driverId!, status: 'ACTIVE' },
      orderBy: { startedAt: 'desc' },
    });

    if (!active) {
      throw new HttpError(400, 'No active trip to cancel.');
    }

    await prisma.trip.update({
      where: { id: active.id },
      data: {
        status: 'CANCELLED',
        finishedAt: new Date(),
      },
    });

    res.json({ ok: true, activeTrip: null });
  }),
);

tripsRouter.post(
  '/active/reset',
  asyncHandler(async (req, res) => {
    const active = await prisma.trip.findFirst({
      where: { driverId: req.driverId!, status: 'ACTIVE' },
      orderBy: { startedAt: 'desc' },
    });

    if (!active) {
      throw new HttpError(400, 'No active trip to reset.');
    }

    const updated = await prisma.trip.update({
      where: { id: active.id },
      data: {
        seatsJson: JSON.stringify(Array.from({ length: active.seatCount }, () => false)),
        totalPaid: 0,
        ridersCount: 0,
      },
    });

    res.json({ activeTrip: serializeTrip(updated) });
  }),
);

tripsRouter.post(
  '/active/pay',
  asyncHandler(async (req, res) => {
    const input = paySchema.parse(req.body);

    const result = await prisma.$transaction(
      async (tx) => {
        const [driver, active] = await Promise.all([
          tx.driver.findUnique({ where: { id: req.driverId! } }),
          tx.trip.findFirst({
            where: { driverId: req.driverId!, status: 'ACTIVE' },
            orderBy: { startedAt: 'desc' },
          }),
        ]);
        if (!driver) {
          throw new HttpError(404, 'Driver not found');
        }
        if (!active) {
          throw new HttpError(400, 'Start a trip before recording payments.');
        }

        const seats = parseSeatsJson(active.seatsJson, active.seatCount);

        if (input.seatNumber !== undefined) {
          if (input.seatNumber > active.seatCount) {
            throw new HttpError(
              400,
              `Seat ${input.seatNumber} is out of range for this vehicle (${active.seatCount} seats).`,
            );
          }
          const idx = input.seatNumber - 1;
          if (seats[idx]) {
            throw new HttpError(409, `Seat ${input.seatNumber} is already paid.`);
          }
          seats[idx] = true;
        }

        let fareAmount = input.amount;
        if (fareAmount === undefined) {
          const routeId = active.routeId ?? driver.activeRouteId;
          const route = routeId ? await tx.route.findUnique({ where: { id: routeId } }) : null;
          fareAmount = route ? Number(route.fare) : 50;
        }

        const [updatedTrip, updatedDriver, transaction] = await Promise.all([
          tx.trip.update({
            where: { id: active.id },
            data: {
              seatsJson: JSON.stringify(seats),
              totalPaid: { increment: fareAmount },
              ridersCount: { increment: 1 },
            },
          }),
          tx.driver.update({
            where: { id: driver.id },
            data: {
              balance: { increment: fareAmount },
              totalIncome: { increment: fareAmount },
              totalPassengers: { increment: 1 },
            },
          }),
          tx.transaction.create({
            data: {
              driverId: driver.id,
              tripId: active.id,
              type: 'FARE',
              status: 'COMPLETED',
              amount: fareAmount,
              seatNumber: input.seatNumber ?? null,
            },
          }),
        ]);

        return { updatedTrip, updatedDriver, transaction };
      },
      { maxWait: 15000, timeout: 20000 },
    );

    res.status(201).json({
      driver: serializeDriver(result.updatedDriver),
      activeTrip: serializeTrip(result.updatedTrip),
      transaction: serializeTransaction(result.transaction),
    });
  }),
);
