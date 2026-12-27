import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { asyncHandler, HttpError } from '../middleware/error';
import { getCommissionConfigRecord } from '../services/commission.service';
import { requestDriverWithdrawal } from '../services/withdrawal.service';
import { serializeTransaction } from '../utils/driverSerializer';

export const walletRouter = Router();

walletRouter.use(requireAuth);

const withdrawSchema = z.object({
  amount: z.coerce.number().positive('Enter an amount above 0.'),
  pin: z.string().regex(/^\d{6}$/, 'Enter your 6-digit PIN to confirm withdrawal.'),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
});

walletRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const [driver, transactions, commissionConfig] = await Promise.all([
      prisma.driver.findUnique({ where: { id: req.driverId! } }),
      prisma.transaction.findMany({
        where: { driverId: req.driverId! },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      getCommissionConfigRecord(),
    ]);

    if (!driver) {
      throw new HttpError(404, 'Driver not found');
    }

    res.json({
      balance: Number(driver.balance),
      totalIncome: Number(driver.totalIncome),
      payoutAccount: {
        type: driver.payoutAccountType,
        number: driver.payoutAccountNumber,
        name: driver.payoutAccountName,
        updatedAt: driver.payoutUpdatedAt
          ? driver.payoutUpdatedAt.toISOString()
          : null,
      },
      withdrawalConfig: {
        enabled: Boolean(
          commissionConfig?.isConfigured && commissionConfig.withdrawalsEnabled,
        ),
        minBirr: commissionConfig ? Number(commissionConfig.minWithdrawalBirr) : 50,
        maxBirr: commissionConfig ? Number(commissionConfig.maxWithdrawalBirr) : 25000,
        dailyLimitBirr: commissionConfig
          ? Number(commissionConfig.dailyWithdrawalLimitBirr)
          : 50000,
      },
      transactions: transactions.map(serializeTransaction),
    });
  }),
);

walletRouter.post(
  '/withdraw',
  asyncHandler(async (req, res) => {
    const parsed = withdrawSchema.parse(req.body);
    const headerKey = req.header('idempotency-key')?.trim();
    const idempotencyKey = parsed.idempotencyKey || headerKey;
    if (!idempotencyKey || idempotencyKey.length < 8) {
      throw new HttpError(
        400,
        'An idempotencyKey (body or Idempotency-Key header, min 8 characters) is required.',
      );
    }

    const result = await requestDriverWithdrawal({
      driverId: req.driverId!,
      amount: parsed.amount,
      pin: parsed.pin,
      idempotencyKey,
      req,
    });

    res.status(result.idempotentReplay ? 200 : 201).json({
      idempotentReplay: result.idempotentReplay,
      driver: result.driver,
      transaction: result.transaction,
    });
  }),
);
