import { prisma } from '../lib/prisma';
import { HttpError } from '../middleware/error';
import { isAddisPayLiveConfigured } from './addispay.service';
import {
  calculateCommissionBreakdown,
  getCommissionConfigRecord,
} from './commission.service';
import { emitDriverEvent } from './driverEvents.service';
import { issuePassengerCampaignEntriesInTx } from './campaign.service';
import {
  decodeOrderSeatsAndStop,
  parseSeatsJson,
  serializeDriver,
  serializeTransaction,
  serializeTrip,
} from '../utils/driverSerializer';

export async function settlePaymentOrder(
  merchOrderId: string,
  gatewayTransId?: string,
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
        const [trip, passenger, existingEntries] = await Promise.all([
          tx.trip.findUnique({ where: { id: order.tripId } }),
          order.passengerId
            ? tx.passenger.findUnique({ where: { id: order.passengerId } })
            : Promise.resolve(null),
          tx.campaignEntry.findMany({
            where: { paymentOrderId: order.id },
            orderBy: { sequenceNumber: 'asc' },
            select: { publicEntryNumber: true, status: true, seatNumber: true },
          }),
        ]);
        return {
          alreadyPaid: true,
          activeTrip: trip ? serializeTrip(trip) : null,
          transaction: null,
          passenger,
          coinsEarned: 0,
          campaignEntries: existingEntries,
        };
      }

      if (order.status === 'REFUNDED' || order.status === 'PARTIALLY_REFUNDED') {
        throw new HttpError(
          409,
          `Payment order ${merchOrderId} is already ${order.status}.`,
        );
      }

      const active = await tx.trip.findUnique({
        where: { id: order.tripId },
        include: { route: true, driver: true },
      });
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
      const commissionConfig = await getCommissionConfigRecord(tx);
      if (isAddisPayLiveConfigured() && (!commissionConfig || !commissionConfig.isConfigured)) {
        throw new HttpError(
          503,
          'Live payments cannot settle until platform commission agreement is configured by Super Admin.',
        );
      }

      const breakdown = calculateCommissionBreakdown(
        order.amount,
        commissionConfig,
      );
      const grossAmount = Number(breakdown.grossAmount);
      const driverNetAmount = Number(breakdown.driverNet);
      const paidAt = new Date();

      const [, updatedTrip, transaction, updatedPassenger, updatedDriver] =
        await Promise.all([
          tx.paymentOrder.update({
            where: { id: order.id },
            data: {
              status: 'PAID',
              paidAt,
              ...(gatewayTransId ? { gatewayTransId } : {}),
            },
          }),
          tx.trip.update({
            where: { id: active.id },
            data: {
              seatsJson: JSON.stringify(seats),
              totalPaid: { increment: breakdown.grossAmount },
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
              amount: breakdown.driverNet,
              grossAmount: breakdown.grossAmount,
              commissionAmount: breakdown.commissionAmount,
              addispayShareAmount: breakdown.addispayShareAmount,
              tarifpayShareAmount: breakdown.tarifpayShareAmount,
              commissionPercentApplied: breakdown.commissionPercentApplied,
              addispaySharePercentApplied: breakdown.addispaySharePercentApplied,
              tarifpaySharePercentApplied: breakdown.tarifpaySharePercentApplied,
              seatNumber: order.seatNumber,
              // Coins reward program replaced by Campaign & Lottery entries; preserve field at 0 for new payments
              coinsEarned: 0,
              reference: gatewayTransId ?? order.merchOrderId,
            },
          }),
          order.passengerId
            ? tx.passenger.update({
                where: { id: order.passengerId },
                data: {
                  totalTrips: { increment: 1 },
                  totalSpent: { increment: breakdown.grossAmount },
                },
              })
            : Promise.resolve(null),
          tx.driver.update({
            where: { id: order.driverId },
            data: {
              balance: { increment: breakdown.driverNet },
              totalIncome: { increment: breakdown.driverNet },
              totalPassengers: { increment: riderIncrement },
            },
          }),
        ]);

      const routeReference = active.route
        ? `${active.route.fromName} → ${active.route.toName}`
        : null;
      const vehicleReference = `${active.driver.carModel} · ${active.driver.plateNumber}`;

      const entryResult = await issuePassengerCampaignEntriesInTx(tx, {
        paymentOrderId: order.id,
        merchOrderId: order.merchOrderId,
        passengerId: order.passengerId,
        seatNumbers,
        paidAt,
        routeReference,
        vehicleReference,
      });

      return {
        alreadyPaid: false,
        driverId: order.driverId,
        amount: driverNetAmount,
        grossAmount,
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
        coinsEarned: 0,
        campaignEntries: entryResult.entryNumbers.map((num, idx) => ({
          publicEntryNumber: num,
          status: 'VALID',
          seatNumber: seatNumbers[idx] ?? null,
        })),
      };
    },
    { maxWait: 20000, timeout: 45000 },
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
