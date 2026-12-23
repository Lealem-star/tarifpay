import { prisma } from '../lib/prisma';
import { HttpError } from '../middleware/error';
import { emitDriverEvent } from './driverEvents.service';
import {
  decodeOrderSeatsAndStop,
  parseSeatsJson,
  serializeDriver,
  serializeTransaction,
  serializeTrip,
} from '../utils/driverSerializer';

export async function settlePaymentOrder(
  merchOrderId: string,
  telebirrTransId?: string,
) {
  const settled = await prisma.$transaction(
    async (tx) => {
      const order = await tx.paymentOrder.findUnique({
        where: { merchOrderId },
      });

      if (!order) {
        throw new HttpError(404, 'Payment order not found.');
      }

      if (order.status === 'PAID') {
        const [trip, passenger] = await Promise.all([
          tx.trip.findUnique({ where: { id: order.tripId } }),
          order.passengerId
            ? tx.passenger.findUnique({ where: { id: order.passengerId } })
            : Promise.resolve(null),
        ]);
        return {
          alreadyPaid: true,
          activeTrip: trip ? serializeTrip(trip) : null,
          transaction: null,
          passenger,
          coinsEarned: 0,
        };
      }

      const active = await tx.trip.findUnique({ where: { id: order.tripId } });
      if (!active) {
        throw new HttpError(404, 'Trip not found for payment order.');
      }

      const seats = parseSeatsJson(active.seatsJson, active.seatCount);
      const { seatNumbers } = decodeOrderSeatsAndStop(
        order.seatNumber,
        order.stopId,
      );

      for (const sNum of seatNumbers) {
        const idx = sNum - 1;
        if (idx < 0 || idx >= active.seatCount) {
          throw new HttpError(400, 'Invalid seat number on payment order.');
        }
        if (seats[idx]) {
          throw new HttpError(409, `Seat ${sNum} was already paid.`);
        }
        seats[idx] = true;
      }

      const riderIncrement = Math.max(1, seatNumbers.length);
      const amount = Number(order.amount);
      const coinsEarned = 10 * riderIncrement;

      const [, updatedTrip, transaction, updatedPassenger, updatedDriver] =
        await Promise.all([
          tx.paymentOrder.update({
            where: { id: order.id },
            data: {
              status: 'PAID',
              paidAt: new Date(),
              ...(telebirrTransId ? { telebirrTransId } : {}),
            },
          }),
          tx.trip.update({
            where: { id: active.id },
            data: {
              seatsJson: JSON.stringify(seats),
              totalPaid: { increment: amount },
              ridersCount: { increment: riderIncrement },
            },
          }),
          tx.transaction.create({
            data: {
              driverId: order.driverId,
              tripId: active.id,
              passengerId: order.passengerId,
              type: 'FARE',
              status: 'COMPLETED',
              amount,
              seatNumber: order.seatNumber,
              coinsEarned: order.passengerId ? coinsEarned : 0,
              reference: telebirrTransId ?? order.merchOrderId,
            },
          }),
          order.passengerId
            ? tx.passenger.update({
                where: { id: order.passengerId },
                data: {
                  coinsBalance: { increment: coinsEarned },
                  lifetimeCoins: { increment: coinsEarned },
                  totalTrips: { increment: 1 },
                  totalSpent: { increment: amount },
                },
              })
            : Promise.resolve(null),
          tx.driver.update({
            where: { id: order.driverId },
            data: {
              balance: { increment: amount },
              totalIncome: { increment: amount },
              totalPassengers: { increment: riderIncrement },
            },
          }),
        ]);

      return {
        alreadyPaid: false,
        driverId: order.driverId,
        amount,
        seatNumber: order.seatNumber,
        driver: serializeDriver(updatedDriver),
        activeTrip: serializeTrip(updatedTrip),
        transaction: serializeTransaction(transaction),
        passenger: updatedPassenger
          ? {
              id: updatedPassenger.id,
              fullName: updatedPassenger.fullName,
              phone: updatedPassenger.phone,
              coinsBalance: updatedPassenger.coinsBalance,
              lifetimeCoins: updatedPassenger.lifetimeCoins,
              totalTrips: updatedPassenger.totalTrips,
              totalSpent: Number(updatedPassenger.totalSpent),
            }
          : null,
        coinsEarned: order.passengerId ? coinsEarned : 0,
      };
    },
    { maxWait: 15000, timeout: 20000 },
  );

  if (!settled.alreadyPaid && 'driverId' in settled && settled.driverId) {
    emitDriverEvent(settled.driverId, 'fare_paid', {
      amount: settled.amount,
      seatNumber: settled.seatNumber,
      driver: settled.driver,
      activeTrip: settled.activeTrip,
      transaction: settled.transaction,
    });
  }

  return settled;
}
