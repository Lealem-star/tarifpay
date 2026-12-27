import crypto from 'crypto';
import {
  CampaignEntryStatus,
  CampaignParticipantType,
  Prisma,
} from '@prisma/client';
import { prisma } from '../lib/prisma';
import { HttpError } from '../middleware/error';
import { decodeOrderSeatsAndStop } from '../utils/driverSerializer';

type TxClient = Prisma.TransactionClient;

export function formatEntryNumber(
  campaignCode: string,
  participantType: CampaignParticipantType,
  sequenceNumber: number,
): string {
  const prefix = participantType === 'PASSENGER' ? 'P' : 'D';
  const padded = String(sequenceNumber).padStart(6, '0');
  return `${campaignCode.toUpperCase()}-${prefix}-${padded}`;
}

export function calculateCampaignDurationDays(
  startDate: Date,
  endDate: Date,
): number {
  const diffMs = Math.max(0, endDate.getTime() - startDate.getTime());
  return Math.max(1, Math.ceil(diffMs / (24 * 60 * 60 * 1000)));
}

/**
 * Transitions SCHEDULED -> ACTIVE when startDate is reached (and legally confirmed),
 * and ACTIVE -> CLOSED when endDate has passed.
 */
export async function syncCampaignLifecycle(
  client: TxClient | typeof prisma = prisma,
  now = new Date(),
): Promise<void> {
  await client.campaign.updateMany({
    where: {
      status: 'SCHEDULED',
      legalAuthorizationConfirmed: true,
      startDate: { lte: now },
      endDate: { gt: now },
    },
    data: { status: 'ACTIVE' },
  });

  await client.campaign.updateMany({
    where: {
      status: { in: ['ACTIVE', 'SCHEDULED'] },
      endDate: { lte: now },
    },
    data: { status: 'CLOSED', closedAt: now },
  });
}

/**
 * Finds the active authorized campaign at `now` without performing global table
 * updateMany writes inside hot payment/trip transactions.
 */
export async function findActiveCampaignInTx(
  tx: TxClient,
  now = new Date(),
) {
  const candidate = await tx.campaign.findFirst({
    where: {
      status: { in: ['ACTIVE', 'SCHEDULED'] },
      legalAuthorizationConfirmed: true,
      startDate: { lte: now },
      endDate: { gt: now },
    },
    include: {
      prizes: true,
      eligibilityRules: true,
    },
    orderBy: { startDate: 'asc' },
  });

  if (candidate && candidate.status === 'SCHEDULED') {
    await tx.campaign.update({
      where: { id: candidate.id },
      data: { status: 'ACTIVE' },
    });
    candidate.status = 'ACTIVE';
  }

  return candidate;
}

/**
 * Concurrency-safe atomic sequence allocation using row-level SELECT ... FOR UPDATE.
 * Sequence numbers are never decremented or reused even if entries are invalidated.
 */
async function allocateSequencesInTx(
  tx: TxClient,
  campaignId: string,
  participantType: CampaignParticipantType,
  count: number,
): Promise<number[]> {
  if (count <= 0) return [];

  const rows = await tx.$queryRaw<
    Array<{ passengerSeq: number; driverSeq: number }>
  >`SELECT passengerSeq, driverSeq FROM Campaign WHERE id = ${campaignId} FOR UPDATE`;

  const row = rows[0];
  if (!row) {
    throw new HttpError(404, 'Campaign not found during sequence allocation.');
  }

  const startSeq =
    participantType === 'PASSENGER' ? row.passengerSeq : row.driverSeq;
  const nextSeq = startSeq + count;

  await tx.campaign.update({
    where: { id: campaignId },
    data:
      participantType === 'PASSENGER'
        ? { passengerSeq: nextSeq }
        : { driverSeq: nextSeq },
  });

  return Array.from({ length: count }, (_, idx) => startSeq + idx + 1);
}

export async function recordCampaignAuditInTx(
  tx: TxClient | typeof prisma,
  input: {
    campaignId?: string | null;
    adminEmail: string;
    action: string;
    entityType: string;
    entityId?: string | null;
    previousValue?: unknown;
    newValue?: unknown;
    reason?: string | null;
    ip?: string | null;
  },
) {
  return tx.campaignAuditLog.create({
    data: {
      campaignId: input.campaignId ?? null,
      adminEmail: input.adminEmail.slice(0, 120),
      action: input.action.slice(0, 80),
      entityType: input.entityType.slice(0, 48),
      entityId: input.entityId ? input.entityId.slice(0, 128) : null,
      previousValue:
        input.previousValue !== undefined
          ? JSON.stringify(input.previousValue)
          : null,
      newValue:
        input.newValue !== undefined ? JSON.stringify(input.newValue) : null,
      reason: input.reason ? input.reason.slice(0, 300) : null,
      ip: input.ip ? input.ip.slice(0, 64) : null,
    },
  });
}

export interface IssuedPassengerEntriesResult {
  issued: boolean;
  duplicatePrevented: boolean;
  campaignId: string | null;
  entryNumbers: string[];
}

/**
 * Issues one lottery entry per successfully paid seat inside the authoritative
 * payment settlement transaction. Idempotent against duplicate webhooks/retries.
 */
export async function issuePassengerCampaignEntriesInTx(
  tx: TxClient,
  params: {
    paymentOrderId: string;
    merchOrderId: string;
    passengerId: string | null;
    seatNumbers: number[];
    paidAt: Date;
    routeReference?: string | null;
    vehicleReference?: string | null;
  },
): Promise<IssuedPassengerEntriesResult> {
  if (!params.passengerId) {
    return {
      issued: false,
      duplicatePrevented: false,
      campaignId: null,
      entryNumbers: [],
    };
  }

  const campaign = await findActiveCampaignInTx(tx, params.paidAt);
  if (!campaign) {
    return {
      issued: false,
      duplicatePrevented: false,
      campaignId: null,
      entryNumbers: [],
    };
  }

  // Idempotency check: never issue duplicate entries for the same paymentOrder
  const existing = await tx.campaignEntry.findMany({
    where: {
      campaignId: campaign.id,
      paymentOrderId: params.paymentOrderId,
    },
    orderBy: { sequenceNumber: 'asc' },
  });

  if (existing.length > 0) {
    await recordCampaignAuditInTx(tx, {
      campaignId: campaign.id,
      adminEmail: 'SYSTEM',
      action: 'DUPLICATE_PASSENGER_ENTRY_PREVENTED',
      entityType: 'PaymentOrder',
      entityId: params.paymentOrderId,
      newValue: {
        merchOrderId: params.merchOrderId,
        existingCount: existing.length,
      },
      reason: 'Authoritative settlement already issued campaign entries.',
    });
    return {
      issued: false,
      duplicatePrevented: true,
      campaignId: campaign.id,
      entryNumbers: existing.map((e) => e.publicEntryNumber),
    };
  }

  const seatCount = Math.max(1, params.seatNumbers.length);
  const rule = campaign.eligibilityRules.find(
    (r) => r.participantType === 'PASSENGER',
  );
  const entryCap = rule?.maxEntriesPerParticipant ?? campaign.passengerEntryLimit;

  let seatsToIssue = seatCount;
  if (entryCap !== null && entryCap !== undefined) {
    const currentValidCount = await tx.campaignEntry.count({
      where: {
        campaignId: campaign.id,
        passengerId: params.passengerId,
        participantType: 'PASSENGER',
        status: { in: ['VALID', 'SELECTED', 'WINNER_CONFIRMED'] },
      },
    });
    seatsToIssue = Math.max(0, Math.min(seatCount, entryCap - currentValidCount));
    if (seatsToIssue === 0) {
      await recordCampaignAuditInTx(tx, {
        campaignId: campaign.id,
        adminEmail: 'SYSTEM',
        action: 'PASSENGER_ENTRY_LIMIT_REACHED',
        entityType: 'Passenger',
        entityId: params.passengerId,
        newValue: { merchOrderId: params.merchOrderId, entryCap },
      });
      return {
        issued: false,
        duplicatePrevented: false,
        campaignId: campaign.id,
        entryNumbers: [],
      };
    }
  }

  const sequences = await allocateSequencesInTx(
    tx,
    campaign.id,
    'PASSENGER',
    seatsToIssue,
  );

  const entryRows = sequences.map((seq, i) => {
    const entryId = `ce_${crypto.randomBytes(12).toString('hex')}`;
    const seatSequence = i + 1;
    const seatNum = params.seatNumbers[i] ?? null;
    const publicEntryNumber = formatEntryNumber(campaign.code, 'PASSENGER', seq);
    return {
      entry: {
        id: entryId,
        campaignId: campaign.id,
        publicEntryNumber,
        sequenceNumber: seq,
        participantType: 'PASSENGER' as const,
        passengerId: params.passengerId!,
        paymentOrderId: params.paymentOrderId,
        paymentReference: params.merchOrderId,
        routeReference: params.routeReference ?? null,
        vehicleReference: params.vehicleReference ?? null,
        seatNumber: seatNum,
        seatSequence,
        seatsInPurchase: seatCount,
        status: 'VALID' as const,
        issuedAt: params.paidAt,
      },
      event: {
        campaignId: campaign.id,
        entryId,
        eventType: 'ISSUED',
        previousStatus: null,
        newStatus: 'VALID' as const,
        actorType: 'SYSTEM',
        actorId: params.merchOrderId,
        metadataJson: JSON.stringify({
          seatNumber: seatNum,
          seatSequence,
          seatsInPurchase: seatCount,
        }),
      },
    };
  });

  await tx.campaignEntry.createMany({
    data: entryRows.map((r) => r.entry),
  });
  await tx.campaignEntryEvent.createMany({
    data: entryRows.map((r) => r.event),
  });

  const issuedNumbers = entryRows.map((r) => r.entry.publicEntryNumber);

  return {
    issued: true,
    duplicatePrevented: false,
    campaignId: campaign.id,
    entryNumbers: issuedNumbers,
  };
}

export interface RefundInvalidationResult {
  paymentOrderId: string;
  merchOrderId: string;
  status: string;
  invalidatedEntryNumbers: string[];
}

/**
 * Handles full or partial seat refunds/reversals inside an existing transaction:
 * marks refunded seats on PaymentOrder and atomically invalidates affected entries.
 */
export async function invalidateEntriesForPaymentOrderInTx(
  tx: TxClient,
  params: {
    merchOrderId: string;
    seatNumbers?: number[];
    reason: string;
    adminEmail: string;
    ip?: string | null;
    refundedAmountOverride?: Prisma.Decimal;
  },
): Promise<RefundInvalidationResult> {
  const order = await tx.paymentOrder.findUnique({
    where: { merchOrderId: params.merchOrderId },
  });

  if (!order) {
    throw new HttpError(404, 'Payment order not found.');
  }

  if (
    order.status !== 'PAID' &&
    order.status !== 'PARTIALLY_REFUNDED' &&
    order.status !== 'REFUNDED'
  ) {
    throw new HttpError(
      400,
      `Cannot refund order in status ${order.status}.`,
    );
  }

  const entries = await tx.campaignEntry.findMany({
    where: {
      paymentOrderId: order.id,
      participantType: 'PASSENGER',
    },
    orderBy: { sequenceNumber: 'asc' },
  });

  const requestedSeats =
    params.seatNumbers && params.seatNumbers.length > 0
      ? Array.from(new Set(params.seatNumbers))
      : null;

  let existingRefundedSeats: number[] = [];
  if (order.refundedSeatsJson) {
    try {
      const parsed = JSON.parse(order.refundedSeatsJson);
      if (Array.isArray(parsed)) {
        existingRefundedSeats = parsed.map(Number).filter(Number.isFinite);
      }
    } catch {
      existingRefundedSeats = [];
    }
  }

  const targetEntries = requestedSeats
    ? entries.filter(
        (e) =>
          e.seatNumber !== null && requestedSeats.includes(e.seatNumber),
      )
    : entries;

  if (entries.length > 0 && requestedSeats && targetEntries.length === 0) {
    throw new HttpError(
      400,
      'No matching seat entries found for the requested partial refund seats.',
    );
  }

  const now = new Date();
  const invalidatedNumbers: string[] = [];

  for (const entry of targetEntries) {
    if (
      entry.status === 'INVALIDATED' ||
      entry.status === 'WINNER_CONFIRMED'
    ) {
      if (entry.status === 'WINNER_CONFIRMED') {
        throw new HttpError(
          409,
          `Entry ${entry.publicEntryNumber} is already WINNER_CONFIRMED and requires draw/winner review.`,
        );
      }
      continue;
    }

    const prevStatus: CampaignEntryStatus = entry.status;
    await tx.campaignEntry.update({
      where: { id: entry.id },
      data: {
        status: 'INVALIDATED',
        invalidationReason: params.reason.slice(0, 300),
        invalidatedAt: now,
      },
    });

    await tx.campaignEntryEvent.create({
      data: {
        campaignId: entry.campaignId,
        entryId: entry.id,
        eventType: 'INVALIDATED',
        previousStatus: prevStatus,
        newStatus: 'INVALIDATED',
        reason: params.reason.slice(0, 300),
        actorType: params.adminEmail === 'SYSTEM' ? 'SYSTEM' : 'ADMIN',
        actorId: params.adminEmail,
        metadataJson: JSON.stringify({
          merchOrderId: order.merchOrderId,
          seatNumber: entry.seatNumber,
          partialRefund: Boolean(requestedSeats),
        }),
      },
    });

    await recordCampaignAuditInTx(tx, {
      campaignId: entry.campaignId,
      adminEmail: params.adminEmail,
      action: requestedSeats
        ? 'PARTIAL_REFUND_ENTRY_INVALIDATED'
        : 'FULL_REFUND_ENTRY_INVALIDATED',
      entityType: 'CampaignEntry',
      entityId: entry.id,
      previousValue: { status: prevStatus },
      newValue: {
        status: 'INVALIDATED',
        publicEntryNumber: entry.publicEntryNumber,
        seatNumber: entry.seatNumber,
      },
      reason: params.reason,
      ip: params.ip,
    });

    invalidatedNumbers.push(entry.publicEntryNumber);
  }

  const { seatNumbers: orderSeats } = decodeOrderSeatsAndStop(
    order.seatNumber,
    order.stopId,
  );

  const combinedRefundedSeats = requestedSeats
    ? Array.from(new Set([...existingRefundedSeats, ...requestedSeats])).sort(
        (a, b) => a - b,
      )
    : entries.length > 0
      ? entries
          .map((e) => e.seatNumber)
          .filter((s): s is number => s !== null)
      : orderSeats;

  const totalSeatsCount = Math.max(entries.length, orderSeats.length);
  const allEntriesInvalidated =
    entries.length > 0
      ? (await tx.campaignEntry.count({
          where: {
            paymentOrderId: order.id,
            status: { not: 'INVALIDATED' },
          },
        })) === 0
      : totalSeatsCount > 0 && combinedRefundedSeats.length >= totalSeatsCount;

  const isFullRefund = !requestedSeats || allEntriesInvalidated;
  const totalOrderAmount = Number(order.amount);
  const seatProportion =
    requestedSeats && totalSeatsCount > 0
      ? Math.min(1, combinedRefundedSeats.length / totalSeatsCount)
      : 1;
  const nextRefundedAmount = params.refundedAmountOverride
    ? Number(params.refundedAmountOverride)
    : isFullRefund
      ? totalOrderAmount
      : Number((totalOrderAmount * seatProportion).toFixed(2));
  const nextOrderStatus = isFullRefund ? 'REFUNDED' : 'PARTIALLY_REFUNDED';

  await tx.paymentOrder.update({
    where: { id: order.id },
    data: {
      status: nextOrderStatus,
      refundedAmount: nextRefundedAmount,
      refundedSeatsJson: JSON.stringify(combinedRefundedSeats),
    },
  });

  return {
    paymentOrderId: order.id,
    merchOrderId: order.merchOrderId,
    status: nextOrderStatus,
    invalidatedEntryNumbers: invalidatedNumbers,
  };
}

/**
 * Handles full or partial seat refunds/reversals by marking refunded seats on
 * the PaymentOrder and atomically invalidating only the affected entries.
 */
export async function invalidateEntriesForPaymentOrder(params: {
  merchOrderId: string;
  seatNumbers?: number[];
  reason: string;
  adminEmail: string;
  ip?: string | null;
}): Promise<RefundInvalidationResult> {
  return prisma.$transaction(
    async (tx) => invalidateEntriesForPaymentOrderInTx(tx, params),
    { maxWait: 20000, timeout: 45000 },
  );
}

export interface DriverTripEvaluationResult {
  eligible: boolean;
  issued: boolean;
  duplicatePrevented: boolean;
  campaignId: string | null;
  entryNumber: string | null;
  reasons: string[];
  locationCheckpointImplemented: boolean;
}

/**
 * Evaluates and issues a driver lottery entry strictly on backend evidence.
 * Does NOT trust client assertions of trip completion.
 */
export async function evaluateAndIssueDriverTripEntryInTx(
  tx: TxClient,
  tripId: string,
): Promise<DriverTripEvaluationResult> {
  const now = new Date();
  const [campaign, trip] = await Promise.all([
    findActiveCampaignInTx(tx, now),
    tx.trip.findUnique({
      where: { id: tripId },
      include: {
        driver: true,
        route: true,
      },
    }),
  ]);

  if (!campaign) {
    return {
      eligible: false,
      issued: false,
      duplicatePrevented: false,
      campaignId: null,
      entryNumber: null,
      reasons: ['No active authorized campaign at trip completion time.'],
      locationCheckpointImplemented: false,
    };
  }

  // Idempotency guard: never issue more than one entry for the same trip
  const existing = await tx.campaignEntry.findFirst({
    where: {
      campaignId: campaign.id,
      tripId,
    },
  });
  if (existing) {
    await recordCampaignAuditInTx(tx, {
      campaignId: campaign.id,
      adminEmail: 'SYSTEM',
      action: 'DUPLICATE_DRIVER_ENTRY_PREVENTED',
      entityType: 'Trip',
      entityId: tripId,
      newValue: { publicEntryNumber: existing.publicEntryNumber },
      reason: 'Repeated completion call detected for already-issued trip.',
    });
    return {
      eligible: true,
      issued: false,
      duplicatePrevented: true,
      campaignId: campaign.id,
      entryNumber: existing.publicEntryNumber,
      reasons: [],
      locationCheckpointImplemented: false,
    };
  }

  if (!trip) {
    return {
      eligible: false,
      issued: false,
      duplicatePrevented: false,
      campaignId: campaign.id,
      entryNumber: null,
      reasons: ['Trip record not found.'],
      locationCheckpointImplemented: false,
    };
  }

  const rule = campaign.eligibilityRules.find(
    (r) => r.participantType === 'DRIVER',
  );

  const requireVerifiedDriver = rule?.requireVerifiedDriver ?? true;
  const requireRegisteredVehicle = rule?.requireRegisteredVehicle ?? true;
  const requireAssignedRoute = rule?.requireAssignedRoute ?? true;
  const requireDistinctRouteEndpoints =
    rule?.requireDistinctRouteEndpoints ?? true;
  const minTripDurationSeconds = rule?.minTripDurationSeconds ?? 60;
  const minTripRiders = rule?.minTripRiders ?? 1;
  const minTripTotalPaid = Number(rule?.minTripTotalPaid ?? 0.01);
  const requireLocationCheckpoint = rule?.requireLocationCheckpoint ?? false;
  const driverCap = rule?.maxEntriesPerParticipant ?? campaign.driverEntryLimit;

  const reasons: string[] = [];

  if (trip.status !== 'FINISHED' || !trip.finishedAt) {
    reasons.push(`Trip status must be FINISHED (found ${trip.status}).`);
  }

  if (requireVerifiedDriver && !trip.driver.isVerified) {
    reasons.push('Driver is not verified and active.');
  }

  if (
    requireRegisteredVehicle &&
    (!trip.driver.carModel.trim() || trip.driver.plateNumber.trim().length < 3)
  ) {
    reasons.push('Driver does not have a complete registered vehicle.');
  }

  if (requireAssignedRoute) {
    if (!trip.route || trip.route.driverId !== trip.driverId) {
      reasons.push('Trip is not linked to a registered driver route.');
    } else if (requireDistinctRouteEndpoints) {
      const from = trip.route.fromName.trim();
      const to = trip.route.toName.trim();
      if (!from || !to || from.toLowerCase() === to.toLowerCase()) {
        reasons.push('Assigned route endpoints must be valid and distinct.');
      } else if (from === 'መነሻ' && to === 'መዳረሻ') {
        reasons.push(
          'Default placeholder route (መነሻ -> መዳረሻ) must be configured before earning entries.',
        );
      }
    }
  }

  if (trip.ridersCount < minTripRiders) {
    reasons.push(
      `Trip requires at least ${minTripRiders} paid rider(s) (found ${trip.ridersCount}).`,
    );
  }

  if (Number(trip.totalPaid) < minTripTotalPaid) {
    reasons.push(
      `Trip total paid (${Number(trip.totalPaid)} ETB) is below minimum (${minTripTotalPaid} ETB).`,
    );
  }

  if (trip.finishedAt) {
    const durationSec =
      (trip.finishedAt.getTime() - trip.startedAt.getTime()) / 1000;
    if (durationSec < minTripDurationSeconds) {
      reasons.push(
        `Trip duration (${Math.floor(durationSec)}s) is below minimum (${minTripDurationSeconds}s).`,
      );
    }
  }

  if (requireLocationCheckpoint) {
    reasons.push(
      'Authoritative GPS start/end checkpoint verification is enabled on this campaign, but mobile GPS checkpoint telemetry is not yet implemented.',
    );
  }

  if (driverCap !== null && driverCap !== undefined) {
    const existingDriverCount = await tx.campaignEntry.count({
      where: {
        campaignId: campaign.id,
        driverId: trip.driverId,
        participantType: 'DRIVER',
        status: { in: ['VALID', 'SELECTED', 'WINNER_CONFIRMED'] },
      },
    });
    if (existingDriverCount >= driverCap) {
      reasons.push(`Driver has reached campaign entry limit (${driverCap}).`);
    }
  }

  if (reasons.length > 0) {
    await recordCampaignAuditInTx(tx, {
      campaignId: campaign.id,
      adminEmail: 'SYSTEM',
      action: 'DRIVER_TRIP_VERIFICATION_FAILED',
      entityType: 'Trip',
      entityId: trip.id,
      newValue: {
        driverId: trip.driverId,
        driverCode: trip.driver.driverCode,
        reasons,
      },
      reason: reasons[0],
    });
    return {
      eligible: false,
      issued: false,
      duplicatePrevented: false,
      campaignId: campaign.id,
      entryNumber: null,
      reasons,
      locationCheckpointImplemented: false,
    };
  }

  const [seq] = await allocateSequencesInTx(tx, campaign.id, 'DRIVER', 1);
  const publicEntryNumber = formatEntryNumber(campaign.code, 'DRIVER', seq);
  const routeRef = trip.route
    ? `${trip.route.fromName} → ${trip.route.toName}`
    : null;
  const vehicleRef = `${trip.driver.carModel} · ${trip.driver.plateNumber}`;

  const created = await tx.campaignEntry.create({
    data: {
      campaignId: campaign.id,
      publicEntryNumber,
      sequenceNumber: seq,
      participantType: 'DRIVER',
      driverId: trip.driverId,
      tripId: trip.id,
      tripReference: trip.id,
      routeReference: routeRef,
      vehicleReference: vehicleRef,
      seatsInPurchase: 1,
      status: 'VALID',
      issuedAt: now,
    },
  });

  await tx.campaignEntryEvent.create({
    data: {
      campaignId: campaign.id,
      entryId: created.id,
      eventType: 'ISSUED',
      previousStatus: null,
      newStatus: 'VALID',
      actorType: 'SYSTEM',
      actorId: trip.id,
      metadataJson: JSON.stringify({
        routeReference: routeRef,
        vehicleReference: vehicleRef,
        ridersCount: trip.ridersCount,
        totalPaid: Number(trip.totalPaid),
      }),
    },
  });

  return {
    eligible: true,
    issued: true,
    duplicatePrevented: false,
    campaignId: campaign.id,
    entryNumber: publicEntryNumber,
    reasons: [],
    locationCheckpointImplemented: false,
  };
}
