import { Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { HttpError } from '../middleware/error';
import { isAddisPayLiveConfigured } from './addispay.service';

export type DbClient = PrismaClient | Prisma.TransactionClient;

export const COMMISSION_ROUNDING_POLICY =
  'HALF_UP to 2 decimal places (0.01 ETB); TarifPay share equals commission minus AddisPay share to guarantee zero rounding drift.';

export interface CommissionConfigView {
  id: string | null;
  isConfigured: boolean;
  commissionPercent: number;
  addispaySharePercent: number;
  tarifpaySharePercent: number;
  withdrawalsEnabled: boolean;
  minWithdrawalBirr: number;
  maxWithdrawalBirr: number;
  dailyWithdrawalLimitBirr: number;
  roundingPolicy: string;
  updatedAt: string | null;
  updatedBy: {
    id: string;
    fullName: string;
    phone: string;
  } | null;
}

export interface CommissionBreakdown {
  grossAmount: Prisma.Decimal;
  driverNet: Prisma.Decimal;
  commissionAmount: Prisma.Decimal;
  addispayShareAmount: Prisma.Decimal;
  tarifpayShareAmount: Prisma.Decimal;
  commissionPercentApplied: Prisma.Decimal;
  addispaySharePercentApplied: Prisma.Decimal;
  tarifpaySharePercentApplied: Prisma.Decimal;
}

/**
 * Parses a decimal string, number, or Prisma.Decimal into exact integer scaled units
 * (e.g. 2 decimal places -> 100 units per integer), using HALF_UP if extra fractional digits exist.
 */
export function parseScaledDecimal(
  value: Prisma.Decimal | number | string,
  scale = 2,
): bigint {
  const raw =
    value instanceof Prisma.Decimal ? value.toFixed() : String(value).trim();
  if (!/^-?\d+(?:\.\d+)?$/.test(raw)) {
    throw new HttpError(400, `Invalid decimal number: ${raw}`);
  }
  const negative = raw.startsWith('-');
  const unsigned = negative ? raw.slice(1) : raw;
  const [intPartRaw, fracPartRaw = ''] = unsigned.split('.');
  const paddedFrac = fracPartRaw.padEnd(scale + 1, '0');
  const mainFrac = paddedFrac.slice(0, scale);
  const nextDigit = Number(paddedFrac[scale] ?? '0');

  let scaled = BigInt(intPartRaw) * 10n ** BigInt(scale) + BigInt(mainFrac || '0');
  if (nextDigit >= 5) {
    scaled += 1n;
  }
  return negative ? -scaled : scaled;
}

export function formatScaledDecimal(scaled: bigint, scale = 2): Prisma.Decimal {
  const negative = scaled < 0n;
  const abs = negative ? -scaled : scaled;
  const factor = 10n ** BigInt(scale);
  const whole = abs / factor;
  const frac = (abs % factor).toString().padStart(scale, '0');
  return new Prisma.Decimal(`${negative ? '-' : ''}${whole}.${frac}`);
}

/**
 * Integer HALF_UP division for non-negative numerator and positive denominator.
 */
export function roundDivHalfUp(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= 0n) {
    throw new Error('Denominator must be positive');
  }
  if (numerator < 0n) {
    return -roundDivHalfUp(-numerator, denominator);
  }
  return (numerator * 2n + denominator) / (2n * denominator);
}

export function serializeCommissionConfig(
  row?: {
    id: string;
    isConfigured: boolean;
    commissionPercent: Prisma.Decimal;
    addispaySharePercent: Prisma.Decimal;
    tarifpaySharePercent: Prisma.Decimal;
    withdrawalsEnabled: boolean;
    minWithdrawalBirr: Prisma.Decimal;
    maxWithdrawalBirr: Prisma.Decimal;
    dailyWithdrawalLimitBirr: Prisma.Decimal;
    updatedAt: Date;
    updatedBy?: {
      id: string;
      fullName: string;
      phone: string;
    } | null;
  } | null,
): CommissionConfigView {
  if (!row) {
    return {
      id: null,
      isConfigured: false,
      commissionPercent: 0,
      addispaySharePercent: 50,
      tarifpaySharePercent: 50,
      withdrawalsEnabled: false,
      minWithdrawalBirr: 50,
      maxWithdrawalBirr: 25000,
      dailyWithdrawalLimitBirr: 50000,
      roundingPolicy: COMMISSION_ROUNDING_POLICY,
      updatedAt: null,
      updatedBy: null,
    };
  }

  return {
    id: row.id,
    isConfigured: row.isConfigured,
    commissionPercent: Number(row.commissionPercent),
    addispaySharePercent: Number(row.addispaySharePercent),
    tarifpaySharePercent: Number(row.tarifpaySharePercent),
    withdrawalsEnabled: row.withdrawalsEnabled,
    minWithdrawalBirr: Number(row.minWithdrawalBirr),
    maxWithdrawalBirr: Number(row.maxWithdrawalBirr),
    dailyWithdrawalLimitBirr: Number(row.dailyWithdrawalLimitBirr),
    roundingPolicy: COMMISSION_ROUNDING_POLICY,
    updatedAt: row.updatedAt.toISOString(),
    updatedBy: row.updatedBy ?? null,
  };
}

export async function getCommissionConfigRecord(db: DbClient = prisma) {
  return db.commissionConfig.findFirst({
    orderBy: { updatedAt: 'desc' },
    include: {
      updatedBy: {
        select: {
          id: true,
          fullName: true,
          phone: true,
        },
      },
    },
  });
}

export async function getCommissionConfigView(
  db: DbClient = prisma,
): Promise<CommissionConfigView> {
  const row = await getCommissionConfigRecord(db);
  return serializeCommissionConfig(row);
}

/**
 * Blocks live payment checkout/settlement until Super Admin configures the commission agreement.
 */
export async function assertLivePaymentsCommissionConfigured(
  db: DbClient = prisma,
) {
  if (!isAddisPayLiveConfigured()) {
    return;
  }
  const cfg = await getCommissionConfigRecord(db);
  if (!cfg || !cfg.isConfigured) {
    throw new HttpError(
      503,
      'Live payments are blocked until the platform commission agreement is configured by a Super Admin.',
    );
  }
}

/**
 * Calculates exact Decimal breakdown for a passenger fare using HALF_UP 2-decimal rounding:
 * - commissionAmount = roundHalfUp(gross * commissionPercent / 100)
 * - addispayShareAmount = roundHalfUp(commissionAmount * addispaySharePercent / 100)
 * - tarifpayShareAmount = commissionAmount - addispayShareAmount
 * - driverNet = grossAmount - commissionAmount
 */
export function calculateCommissionBreakdown(
  grossAmountInput: Prisma.Decimal | number | string,
  config?: {
    isConfigured: boolean;
    commissionPercent: Prisma.Decimal | number | string;
    addispaySharePercent: Prisma.Decimal | number | string;
    tarifpaySharePercent: Prisma.Decimal | number | string;
  } | null,
): CommissionBreakdown {
  const grossCents = parseScaledDecimal(grossAmountInput, 2);
  if (grossCents < 0n) {
    throw new HttpError(400, 'Fare amount cannot be negative.');
  }

  const effectiveCommissionBp =
    config && config.isConfigured
      ? parseScaledDecimal(config.commissionPercent, 2)
      : 0n;
  const effectiveAddispayBp =
    config && config.isConfigured
      ? parseScaledDecimal(config.addispaySharePercent, 2)
      : 5000n;
  const effectiveTarifpayBp =
    config && config.isConfigured
      ? parseScaledDecimal(config.tarifpaySharePercent, 2)
      : 5000n;

  if (effectiveAddispayBp + effectiveTarifpayBp !== 10000n) {
    throw new HttpError(
      500,
      'Invalid platform commission split: AddisPay and TarifPay shares must total 100.00%.',
    );
  }

  const commissionCents = roundDivHalfUp(grossCents * effectiveCommissionBp, 10000n);
  const addispayShareCents = roundDivHalfUp(
    commissionCents * effectiveAddispayBp,
    10000n,
  );
  const tarifpayShareCents = commissionCents - addispayShareCents;
  const driverNetCents = grossCents - commissionCents;

  return {
    grossAmount: formatScaledDecimal(grossCents, 2),
    driverNet: formatScaledDecimal(driverNetCents, 2),
    commissionAmount: formatScaledDecimal(commissionCents, 2),
    addispayShareAmount: formatScaledDecimal(addispayShareCents, 2),
    tarifpayShareAmount: formatScaledDecimal(tarifpayShareCents, 2),
    commissionPercentApplied: formatScaledDecimal(effectiveCommissionBp, 2),
    addispaySharePercentApplied: formatScaledDecimal(effectiveAddispayBp, 2),
    tarifpaySharePercentApplied: formatScaledDecimal(effectiveTarifpayBp, 2),
  };
}

export function validateCommissionInput(input: {
  commissionPercent: number | string;
  addispaySharePercent: number | string;
  tarifpaySharePercent: number | string;
  withdrawalsEnabled: boolean;
  minWithdrawalBirr: number | string;
  maxWithdrawalBirr: number | string;
  dailyWithdrawalLimitBirr: number | string;
}) {
  const commissionBp = parseScaledDecimal(input.commissionPercent, 2);
  const addispayBp = parseScaledDecimal(input.addispaySharePercent, 2);
  const tarifpayBp = parseScaledDecimal(input.tarifpaySharePercent, 2);

  if (commissionBp < 0n || commissionBp > 10000n) {
    throw new HttpError(
      400,
      'Commission percentage must be between 0.00% and 100.00%.',
    );
  }
  if (
    addispayBp < 0n ||
    addispayBp > 10000n ||
    tarifpayBp < 0n ||
    tarifpayBp > 10000n
  ) {
    throw new HttpError(
      400,
      'Share percentages must each be between 0.00% and 100.00%.',
    );
  }
  if (addispayBp + tarifpayBp !== 10000n) {
    throw new HttpError(
      400,
      'AddisPay share and TarifPay share must total exactly 100.00%.',
    );
  }

  const minCents = parseScaledDecimal(input.minWithdrawalBirr, 2);
  const maxCents = parseScaledDecimal(input.maxWithdrawalBirr, 2);
  const dailyCents = parseScaledDecimal(input.dailyWithdrawalLimitBirr, 2);

  if (minCents <= 0n || maxCents <= 0n || dailyCents <= 0n) {
    throw new HttpError(
      400,
      'Withdrawal limits must all be greater than 0.00 Birr.',
    );
  }
  if (minCents > maxCents) {
    throw new HttpError(
      400,
      'Minimum withdrawal cannot exceed maximum single withdrawal.',
    );
  }
  if (maxCents > dailyCents) {
    throw new HttpError(
      400,
      'Maximum single withdrawal cannot exceed the daily withdrawal limit.',
    );
  }

  return {
    commissionPercent: formatScaledDecimal(commissionBp, 2),
    addispaySharePercent: formatScaledDecimal(addispayBp, 2),
    tarifpaySharePercent: formatScaledDecimal(tarifpayBp, 2),
    withdrawalsEnabled: Boolean(input.withdrawalsEnabled),
    minWithdrawalBirr: formatScaledDecimal(minCents, 2),
    maxWithdrawalBirr: formatScaledDecimal(maxCents, 2),
    dailyWithdrawalLimitBirr: formatScaledDecimal(dailyCents, 2),
  };
}
