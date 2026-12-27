import { Driver, MidRouteStop, Route, Transaction, Trip } from '@prisma/client';

export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '').replace(/^(251|0)/, '');
  return digits;
}

export const ALLOWED_CAR_MODELS = [
  'Bajaji',
  'Lada',
  'Taxi',
  'Meter Taxi',
  'Dolphin',
  'Abadula',
  'Bus',
] as const;

export type AllowedCarModel = (typeof ALLOWED_CAR_MODELS)[number];

/**
 * Normalizes car model names (including legacy labels) into one of the 7 canonical values.
 */
export function normalizeCarModel(raw: string): AllowedCarModel | null {
  const n = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  if (n === 'bajaji' || n === 'bajaj' || n.includes('bajaj') || n.includes('tripod')) {
    return 'Bajaji';
  }
  if (n === 'lada') return 'Lada';
  if (n === 'meter taxi' || n.includes('meter taxi')) return 'Meter Taxi';
  if (n === 'taxi' || n.includes('special taxi')) return 'Taxi';
  if (n === 'dolphin' || n.includes('dolphin')) return 'Dolphin';
  if (n === 'abadula' || n === 'abadulla' || n.includes('abadul')) return 'Abadula';
  if (n === 'bus' || n.includes('bus')) return 'Bus';
  if (n.includes('toyota 5l')) return 'Dolphin';
  return null;
}

export function getSeatCountForCarModel(
  carModel: string,
  explicitSeatCount?: number | null,
): number {
  if (
    typeof explicitSeatCount === 'number' &&
    Number.isInteger(explicitSeatCount) &&
    explicitSeatCount >= 1 &&
    explicitSeatCount <= 60
  ) {
    return explicitSeatCount;
  }
  const normalized = carModel.trim().toLowerCase();
  if (normalized.includes('bajaj') || normalized.includes('tripod')) return 3;
  if (
    normalized === 'lada' ||
    normalized === 'taxi' ||
    normalized.includes('meter taxi') ||
    normalized.includes('special taxi')
  ) {
    return 4;
  }
  if (normalized.includes('bus')) return 20;
  if (
    normalized.includes('toyota 5l') ||
    normalized.includes('dolphin') ||
    normalized.includes('abadul')
  ) {
    return 12;
  }
  return 4;
}

export function createEmptySeatsJson(seatCount: number): string {
  return JSON.stringify(Array.from({ length: seatCount }, () => false));
}

export function parseSeatsJson(raw: string, seatCount = 5): boolean[] {
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return Array.from({ length: seatCount }, (_, idx) => Boolean(parsed[idx]));
    }
  } catch {
    // Fallback to empty seats if malformed
  }
  return Array.from({ length: seatCount }, () => false);
}

/**
 * Encodes single or multiple selected seats alongside an optional stopId into
 * `PaymentOrder.seatNumber` + `PaymentOrder.stopId` (`VarChar(64)`) without needing
 * a database schema migration.
 */
export function encodeOrderSeatsAndStop(
  seatNumbers: number[],
  stopId?: string | null,
): { seatNumber: number | null; encodedStopId: string | null } {
  const unique = Array.from(new Set(seatNumbers)).sort((a, b) => a - b);
  if (unique.length === 0) {
    return { seatNumber: null, encodedStopId: stopId ?? null };
  }
  if (unique.length === 1) {
    return { seatNumber: unique[0], encodedStopId: stopId ?? null };
  }
  let mask = 0n;
  for (const seat of unique) {
    mask |= 1n << BigInt(seat - 1);
  }
  const encodedStopId = `m:${mask.toString(36)}${stopId ? `|${stopId}` : ''}`;
  return { seatNumber: unique[0], encodedStopId };
}

/**
 * Decodes single or multi-seat selection from `PaymentOrder.seatNumber` + `PaymentOrder.stopId`.
 */
export function decodeOrderSeatsAndStop(
  seatNumber: number | null,
  rawStopId: string | null,
): { seatNumbers: number[]; stopId: string | null } {
  if (rawStopId && rawStopId.startsWith('m:')) {
    const [maskPart, realStopId] = rawStopId.split('|');
    const digits = maskPart.slice(2);
    let mask = 0n;
    for (const ch of digits) {
      const val = parseInt(ch, 36);
      if (!Number.isNaN(val)) {
        mask = mask * 36n + BigInt(val);
      }
    }
    const seatNumbers: number[] = [];
    for (let i = 1; i <= 60; i++) {
      if ((mask & (1n << BigInt(i - 1))) !== 0n) {
        seatNumbers.push(i);
      }
    }
    return {
      seatNumbers: seatNumbers.length > 0 ? seatNumbers : seatNumber !== null ? [seatNumber] : [],
      stopId: realStopId || null,
    };
  }
  return {
    seatNumbers: seatNumber !== null ? [seatNumber] : [],
    stopId: rawStopId,
  };
}

export function serializeDriver(driver: Driver) {
  return {
    id: driver.id,
    driverCode: driver.driverCode,
    fullName: driver.fullName,
    phone: driver.phone,
    carModel: driver.carModel,
    seatCount: driver.seatCount,
    plateNumber: driver.plateNumber,
    agentCode: driver.agentCode,
    isVerified: driver.isVerified,
    isSuspended: driver.isSuspended,
    suspendedReason: driver.suspendedReason ?? null,
    suspendedAt: driver.suspendedAt ? driver.suspendedAt.toISOString() : null,
    paymentMode: driver.paymentMode,
    offlinePayments: driver.offlinePayments,
    voiceEnabled: driver.voiceEnabled,
    vibrationEnabled: driver.vibrationEnabled,
    nextStopEnabled: driver.nextStopEnabled,
    theme: driver.theme,
    language: driver.language,
    balance: Number(driver.balance),
    totalIncome: Number(driver.totalIncome),
    totalPassengers: driver.totalPassengers,
    totalTrips: driver.totalTrips,
    activeRouteId: driver.activeRouteId,
    payoutAccountType: driver.payoutAccountType ?? null,
    payoutAccountNumber: driver.payoutAccountNumber ?? null,
    payoutAccountName: driver.payoutAccountName ?? null,
    payoutUpdatedAt: driver.payoutUpdatedAt
      ? driver.payoutUpdatedAt.toISOString()
      : null,
    createdAt: driver.createdAt.toISOString(),
  };
}

export function serializeRoute(route: Route & { stops: MidRouteStop[] }) {
  return {
    id: route.id,
    fromName: route.fromName,
    toName: route.toName,
    fare: Number(route.fare),
    stops: [...route.stops]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((s) => ({
        id: s.id,
        name: s.name,
        fare: Number(s.fare),
        sortOrder: s.sortOrder,
      })),
    createdAt: route.createdAt.toISOString(),
  };
}

export function serializeTrip(trip: Trip) {
  return {
    id: trip.id,
    routeId: trip.routeId,
    status: trip.status,
    seatCount: trip.seatCount,
    seats: parseSeatsJson(trip.seatsJson, trip.seatCount),
    totalPaid: Number(trip.totalPaid),
    ridersCount: trip.ridersCount,
    lastNextStopSeat: trip.lastNextStopSeat,
    lastNextStopAt: trip.lastNextStopAt ? trip.lastNextStopAt.toISOString() : null,
    startedAt: trip.startedAt.toISOString(),
    finishedAt: trip.finishedAt ? trip.finishedAt.toISOString() : null,
  };
}

export function serializeTransaction(tx: Transaction) {
  const gross =
    tx.grossAmount !== null && tx.grossAmount !== undefined
      ? Number(tx.grossAmount)
      : Number(tx.amount);
  return {
    id: tx.id,
    tripId: tx.tripId,
    type: tx.type,
    status: tx.status,
    amount: Number(tx.amount),
    grossAmount: gross,
    commissionAmount:
      tx.commissionAmount !== null && tx.commissionAmount !== undefined
        ? Number(tx.commissionAmount)
        : 0,
    addispayShareAmount:
      tx.addispayShareAmount !== null && tx.addispayShareAmount !== undefined
        ? Number(tx.addispayShareAmount)
        : 0,
    tarifpayShareAmount:
      tx.tarifpayShareAmount !== null && tx.tarifpayShareAmount !== undefined
        ? Number(tx.tarifpayShareAmount)
        : 0,
    commissionPercentApplied:
      tx.commissionPercentApplied !== null &&
      tx.commissionPercentApplied !== undefined
        ? Number(tx.commissionPercentApplied)
        : 0,
    addispaySharePercentApplied:
      tx.addispaySharePercentApplied !== null &&
      tx.addispaySharePercentApplied !== undefined
        ? Number(tx.addispaySharePercentApplied)
        : 0,
    tarifpaySharePercentApplied:
      tx.tarifpaySharePercentApplied !== null &&
      tx.tarifpaySharePercentApplied !== undefined
        ? Number(tx.tarifpaySharePercentApplied)
        : 0,
    seatNumber: tx.seatNumber,
    reference: tx.reference,
    idempotencyKey: tx.idempotencyKey ?? null,
    balanceRestoredAt: tx.balanceRestoredAt
      ? tx.balanceRestoredAt.toISOString()
      : null,
    failureReason: tx.failureReason ?? null,
    processedAt: tx.processedAt ? tx.processedAt.toISOString() : null,
    completedAt: tx.completedAt ? tx.completedAt.toISOString() : null,
    createdAt: tx.createdAt.toISOString(),
  };
}
