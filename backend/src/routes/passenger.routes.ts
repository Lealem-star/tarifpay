import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { asyncHandler, HttpError } from '../middleware/error';
import {
  getSeatCountForCarModel,
  parseSeatsJson,
  serializeRoute,
  serializeTransaction,
  serializeTrip,
} from '../utils/driverSerializer';

export const passengerRouter = Router();

function cleanDriverCode(raw: string): string {
  return raw.trim().replace(/^LK-/i, '').replace(/\s+/g, '');
}

const passengerPaySchema = z.object({
  driverCode: z.string().trim().min(4),
  seatNumber: z.coerce.number().int().min(1).max(40).optional(),
  amount: z.coerce.number().positive('Enter an amount above 0.').optional(),
  stopId: z.string().trim().optional(),
  reference: z.string().trim().max(64).optional(),
});

const nextStopSchema = z.object({
  driverCode: z.string().trim().min(4),
  seatNumber: z.coerce.number().int().min(1).max(40).optional(),
});

/**
 * Lookup driver, active route, and live seat occupancy for the Telebirr Mini App.
 */
passengerRouter.get(
  '/driver/:code',
  asyncHandler(async (req, res) => {
    const driverCode = cleanDriverCode(String(req.params.code));
    const driver = await prisma.driver.findUnique({
      where: { driverCode },
      include: {
        routes: { include: { stops: true }, orderBy: { createdAt: 'asc' } },
      },
    });

    if (!driver || !driver.isVerified) {
      throw new HttpError(404, 'Driver not found or not verified.');
    }

    const activeRoute =
      driver.routes.find((r) => r.id === driver.activeRouteId) ??
      driver.routes[0] ??
      null;

    const activeTrip = await prisma.trip.findFirst({
      where: { driverId: driver.id, status: 'ACTIVE' },
      orderBy: { startedAt: 'desc' },
    });

    res.json({
      driver: {
        driverCode: driver.driverCode,
        fullName: driver.fullName,
        carModel: driver.carModel,
        plateNumber: driver.plateNumber,
        paymentMode: driver.paymentMode,
        seatCount: activeTrip?.seatCount ?? getSeatCountForCarModel(driver.carModel),
      },
      activeRoute: activeRoute ? serializeRoute(activeRoute) : null,
      activeTrip: activeTrip ? serializeTrip(activeTrip) : null,
    });
  }),
);

/**
 * Records a passenger fare payment initiated via Telebirr Mini App scan/seat selection.
 */
passengerRouter.post(
  '/pay',
  asyncHandler(async (req, res) => {
    const input = passengerPaySchema.parse(req.body);
    const driverCode = cleanDriverCode(input.driverCode);

    const result = await prisma.$transaction(
      async (tx) => {
        const driver = await tx.driver.findUnique({
          where: { driverCode },
        });
        if (!driver || !driver.isVerified) {
          throw new HttpError(404, 'Driver not found or not verified.');
        }

        const active = await tx.trip.findFirst({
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
              `Seat ${input.seatNumber} is not valid for ${driver.carModel} (${active.seatCount} seats).`,
            );
          }
          const idx = input.seatNumber - 1;
          if (seats[idx]) {
            throw new HttpError(409, `Seat ${input.seatNumber} is already paid.`);
          }
          seats[idx] = true;
        } else if (driver.paymentMode === 'ADVANCED') {
          throw new HttpError(400, 'Please select a seat number.');
        }

        let fareAmount = input.amount;
        if (fareAmount === undefined) {
          const routeId = active.routeId ?? driver.activeRouteId;
          const route = routeId
            ? await tx.route.findUnique({
                where: { id: routeId },
                include: { stops: true },
              })
            : null;
          if (input.stopId && route) {
            const stop = route.stops.find((s) => s.id === input.stopId);
            if (!stop) {
              throw new HttpError(404, 'Selected stop not found.');
            }
            fareAmount = Number(stop.fare);
          } else {
            fareAmount = route ? Number(route.fare) : 50;
          }
        }

        const [updatedTrip, transaction] = await Promise.all([
          tx.trip.update({
            where: { id: active.id },
            data: {
              seatsJson: JSON.stringify(seats),
              totalPaid: { increment: fareAmount },
              ridersCount: { increment: 1 },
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
              reference: input.reference ?? null,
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
        ]);

        return { updatedTrip, transaction };
      },
      { maxWait: 15000, timeout: 20000 },
    );

    res.status(201).json({
      ok: true,
      activeTrip: serializeTrip(result.updatedTrip),
      transaction: serializeTransaction(result.transaction),
      coinsEarned: 10,
    });
  }),
);

/**
 * Passenger next-stop request ("ጫፍ ወራጅ አለ") from Telebirr Mini App.
 */
passengerRouter.post(
  '/next-stop',
  asyncHandler(async (req, res) => {
    const input = nextStopSchema.parse(req.body);
    const driverCode = cleanDriverCode(input.driverCode);

    const driver = await prisma.driver.findUnique({ where: { driverCode } });
    if (!driver) {
      throw new HttpError(404, 'Driver not found.');
    }

    const active = await prisma.trip.findFirst({
      where: { driverId: driver.id, status: 'ACTIVE' },
    });
    if (!active) {
      throw new HttpError(400, 'No active trip.');
    }

    res.json({
      ok: true,
      announcement: 'ጫፍ ወራጅ አለ',
      voiceEnabled: driver.nextStopEnabled,
      seatNumber: input.seatNumber ?? null,
    });
  }),
);
