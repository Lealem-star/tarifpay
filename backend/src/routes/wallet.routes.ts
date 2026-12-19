import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { asyncHandler, HttpError } from '../middleware/error';
import { serializeDriver, serializeTransaction } from '../utils/driverSerializer';

export const walletRouter = Router();

walletRouter.use(requireAuth);

const withdrawSchema = z.object({
  amount: z.coerce.number().positive('Enter an amount above 0.'),
});

walletRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const [driver, transactions] = await Promise.all([
      prisma.driver.findUnique({ where: { id: req.driverId! } }),
      prisma.transaction.findMany({
        where: { driverId: req.driverId! },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    ]);

    if (!driver) {
      throw new HttpError(404, 'Driver not found');
    }

    res.json({
      balance: Number(driver.balance),
      totalIncome: Number(driver.totalIncome),
      transactions: transactions.map(serializeTransaction),
    });
  }),
);

walletRouter.post(
  '/withdraw',
  asyncHandler(async (req, res) => {
    const { amount } = withdrawSchema.parse(req.body);

    const result = await prisma.$transaction(
      async (tx) => {
        const driver = await tx.driver.findUnique({ where: { id: req.driverId! } });
        if (!driver) {
          throw new HttpError(404, 'Driver not found');
        }

        const currentBalance = Number(driver.balance);
        if (amount > currentBalance) {
          throw new HttpError(
            400,
            `You can withdraw up to ${currentBalance.toLocaleString('en', { maximumFractionDigits: 2 })} Birr.`,
          );
        }

        const [updatedDriver, transaction] = await Promise.all([
          tx.driver.update({
            where: { id: driver.id },
            data: {
              balance: { decrement: amount },
            },
          }),
          tx.transaction.create({
            data: {
              driverId: driver.id,
              type: 'WITHDRAWAL',
              status: 'COMPLETED',
              amount,
            },
          }),
        ]);

        return { updatedDriver, transaction };
      },
      { maxWait: 15000, timeout: 20000 },
    );

    res.status(201).json({
      driver: serializeDriver(result.updatedDriver),
      transaction: serializeTransaction(result.transaction),
    });
  }),
);
