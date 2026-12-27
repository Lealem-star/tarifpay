import crypto from 'crypto';
import {
  CampaignAwardStatus,
  CampaignEntryStatus,
  CampaignParticipantType,
  CampaignWinnerVerificationStatus,
} from '@prisma/client';
import { prisma } from '../lib/prisma';
import { HttpError } from '../middleware/error';
import { recordCampaignAuditInTx } from './campaign.service';

const DRAW_METHOD = 'NODE_CRYPTO_RANDOM_INT_UNBIASED';
const DRAW_VERSION = '1.0.0';

interface FrozenPoolItem {
  entryId: string;
  publicEntryNumber: string;
  sequenceNumber: number;
  participantId: string | null;
  sourceRef: string | null;
}

function buildFrozenPoolHash(pool: FrozenPoolItem[]): string {
  const canonical = JSON.stringify(pool);
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

/**
 * Reconciles all VALID entries in a CLOSED campaign against actual payment
 * and trip records before freezing draw pools.
 */
export async function reconcileCampaignEntries(params: {
  campaignId: string;
  adminEmail: string;
  ip?: string | null;
}) {
  return prisma.$transaction(
    async (tx) => {
      const campaign = await tx.campaign.findUnique({
        where: { id: params.campaignId },
      });
      if (!campaign) {
        throw new HttpError(404, 'Campaign not found.');
      }
      if (campaign.status !== 'CLOSED') {
        throw new HttpError(
          400,
          `Reconciliation requires CLOSED status (current: ${campaign.status}).`,
        );
      }

      const validEntries = await tx.campaignEntry.findMany({
        where: { campaignId: campaign.id, status: 'VALID' },
        include: {
          paymentOrder: true,
          trip: { include: { driver: true } },
        },
        orderBy: { sequenceNumber: 'asc' },
      });

      const now = new Date();
      let invalidatedCount = 0;
      const invalidatedNumbers: string[] = [];

      for (const entry of validEntries) {
        let discrepancyReason: string | null = null;

        if (entry.participantType === 'PASSENGER') {
          if (!entry.paymentOrder) {
            discrepancyReason = `Payment order ${entry.paymentReference ?? ''} is missing.`;
          } else if (entry.paymentOrder.status === 'PARTIALLY_REFUNDED') {
            let refundedSeats: number[] = [];
            if (entry.paymentOrder.refundedSeatsJson) {
              try {
                const parsed = JSON.parse(entry.paymentOrder.refundedSeatsJson);
                if (Array.isArray(parsed)) {
                  refundedSeats = parsed.map(Number).filter(Number.isFinite);
                }
              } catch {
                refundedSeats = [];
              }
            }
            if (
              entry.seatNumber !== null &&
              refundedSeats.includes(entry.seatNumber)
            ) {
              discrepancyReason = `Seat #${entry.seatNumber} on ${entry.paymentReference ?? ''} was refunded.`;
            }
          } else if (entry.paymentOrder.status !== 'PAID') {
            discrepancyReason = `Payment order ${entry.paymentReference ?? ''} is not PAID (status=${entry.paymentOrder.status}).`;
          }
          if (!entry.passengerId) {
            discrepancyReason = 'Missing linked passenger account.';
          }
        } else {
          if (!entry.trip || entry.trip.status !== 'FINISHED') {
            discrepancyReason = `Qualifying trip ${entry.tripReference ?? ''} is not FINISHED.`;
          } else if (!entry.trip.driver.isVerified) {
            discrepancyReason = 'Assigned driver is not verified.';
          }
        }

        if (discrepancyReason) {
          invalidatedCount++;
          invalidatedNumbers.push(entry.publicEntryNumber);
          await tx.campaignEntry.update({
            where: { id: entry.id },
            data: {
              status: 'INVALIDATED',
              invalidationReason: discrepancyReason.slice(0, 300),
              invalidatedAt: now,
            },
          });
          await tx.campaignEntryEvent.create({
            data: {
              campaignId: campaign.id,
              entryId: entry.id,
              eventType: 'RECONCILED_INVALIDATED',
              previousStatus: 'VALID',
              newStatus: 'INVALIDATED',
              reason: discrepancyReason.slice(0, 300),
              actorType: 'ADMIN',
              actorId: params.adminEmail,
            },
          });
        }
      }

      const passengerValidCount = await tx.campaignEntry.count({
        where: {
          campaignId: campaign.id,
          participantType: 'PASSENGER',
          status: 'VALID',
        },
      });
      const driverValidCount = await tx.campaignEntry.count({
        where: {
          campaignId: campaign.id,
          participantType: 'DRIVER',
          status: 'VALID',
        },
      });

      await recordCampaignAuditInTx(tx, {
        campaignId: campaign.id,
        adminEmail: params.adminEmail,
        action: 'CAMPAIGN_RECONCILED',
        entityType: 'Campaign',
        entityId: campaign.id,
        newValue: {
          checkedCount: validEntries.length,
          invalidatedCount,
          invalidatedNumbers,
          passengerValidCount,
          driverValidCount,
        },
        ip: params.ip,
      });

      return {
        checkedCount: validEntries.length,
        invalidatedCount,
        invalidatedNumbers,
        passengerValidCount,
        driverValidCount,
      };
    },
    { maxWait: 15000, timeout: 25000 },
  );
}

/**
 * Freezes an independent eligible entry pool (PASSENGER or DRIVER) for a CLOSED
 * campaign and persists its SHA-256 cryptographic hash.
 */
export async function freezeCampaignDrawPool(params: {
  campaignId: string;
  participantType: CampaignParticipantType;
  reserveCount: number;
  adminEmail: string;
  ip?: string | null;
}) {
  await reconcileCampaignEntries({
    campaignId: params.campaignId,
    adminEmail: params.adminEmail,
    ip: params.ip,
  });

  return prisma.$transaction(
    async (tx) => {
      const campaign = await tx.campaign.findUnique({
        where: { id: params.campaignId },
      });
      if (!campaign) {
        throw new HttpError(404, 'Campaign not found.');
      }
      if (campaign.status !== 'CLOSED') {
        throw new HttpError(
          400,
          `Draw pool can only be frozen when campaign is CLOSED (current: ${campaign.status}).`,
        );
      }

      const existingActiveDraw = await tx.campaignDraw.findFirst({
        where: {
          campaignId: campaign.id,
          participantType: params.participantType,
          isActiveResult: true,
        },
      });
      if (existingActiveDraw) {
        throw new HttpError(
          409,
          `An active ${params.participantType} draw (${existingActiveDraw.drawStatus}) already exists and cannot be overwritten.`,
        );
      }

      const eligible = await tx.campaignEntry.findMany({
        where: {
          campaignId: campaign.id,
          participantType: params.participantType,
          status: 'VALID',
        },
        orderBy: [{ sequenceNumber: 'asc' }, { id: 'asc' }],
      });

      if (eligible.length === 0) {
        throw new HttpError(
          400,
          `No VALID ${params.participantType} entries are eligible for the draw.`,
        );
      }

      const pool: FrozenPoolItem[] = eligible.map((e) => ({
        entryId: e.id,
        publicEntryNumber: e.publicEntryNumber,
        sequenceNumber: e.sequenceNumber,
        participantId:
          params.participantType === 'PASSENGER' ? e.passengerId : e.driverId,
        sourceRef:
          params.participantType === 'PASSENGER'
            ? e.paymentReference
            : e.tripReference,
      }));

      const frozenListHash = buildFrozenPoolHash(pool);
      const draw = await tx.campaignDraw.create({
        data: {
          campaignId: campaign.id,
          participantType: params.participantType,
          drawStatus: 'FROZEN',
          eligibleEntryCount: pool.length,
          frozenListHash,
          frozenPoolJson: JSON.stringify(pool),
          reserveCount: Math.max(0, Math.min(10, params.reserveCount)),
          drawMethod: DRAW_METHOD,
          drawVersion: DRAW_VERSION,
          operatorEmail: params.adminEmail,
          isActiveResult: true,
        },
      });

      await recordCampaignAuditInTx(tx, {
        campaignId: campaign.id,
        adminEmail: params.adminEmail,
        action: 'DRAW_POOL_FROZEN',
        entityType: 'CampaignDraw',
        entityId: draw.id,
        newValue: {
          participantType: params.participantType,
          eligibleEntryCount: pool.length,
          frozenListHash,
          reserveCount: draw.reserveCount,
        },
        ip: params.ip,
      });

      return draw;
    },
    { maxWait: 15000, timeout: 25000 },
  );
}

/**
 * Executes a fair, cryptographically random draw (`crypto.randomInt`) from the
 * frozen entry pool without replacement. Prevents manual selection or overwriting.
 */
export async function executeCampaignDraw(params: {
  drawId: string;
  operatorEmail: string;
  evidenceReference?: string | null;
  ip?: string | null;
}) {
  return prisma.$transaction(
    async (tx) => {
      const draw = await tx.campaignDraw.findUnique({
        where: { id: params.drawId },
        include: { campaign: true },
      });
      if (!draw) {
        throw new HttpError(404, 'Frozen draw not found.');
      }
      if (!draw.isActiveResult || draw.drawStatus !== 'FROZEN') {
        throw new HttpError(
          409,
          `Draw cannot be executed in status ${draw.drawStatus} (isActiveResult=${draw.isActiveResult}).`,
        );
      }
      if (draw.campaign.status !== 'CLOSED' && draw.campaign.status !== 'DRAW_COMPLETED') {
        throw new HttpError(
          400,
          `Campaign must be CLOSED to run a draw (current: ${draw.campaign.status}).`,
        );
      }

      const pool = JSON.parse(draw.frozenPoolJson) as FrozenPoolItem[];
      const recomputedHash = buildFrozenPoolHash(pool);
      if (recomputedHash !== draw.frozenListHash) {
        throw new HttpError(
          409,
          'Frozen pool integrity check failed (hash mismatch).',
        );
      }

      // Ensure every entry in the frozen pool is still VALID and belongs to this pool
      const currentEntries = await tx.campaignEntry.findMany({
        where: {
          id: { in: pool.map((p) => p.entryId) },
          campaignId: draw.campaignId,
          participantType: draw.participantType,
        },
      });
      if (currentEntries.length !== pool.length) {
        throw new HttpError(
          409,
          'Frozen pool entries no longer match database records.',
        );
      }
      const nonValid = currentEntries.filter((e) => e.status !== 'VALID');
      if (nonValid.length > 0) {
        throw new HttpError(
          409,
          `Frozen pool contains ${nonValid.length} non-VALID entry/entries after freeze. Repeat freeze after resolving.`,
        );
      }

      // Cryptographically secure unbiased sampling without replacement
      const workingPool = [...pool];
      const totalPickCount = Math.min(workingPool.length, 1 + draw.reserveCount);
      const selected: FrozenPoolItem[] = [];

      for (let pick = 0; pick < totalPickCount; pick++) {
        const randomIndex = crypto.randomInt(0, workingPool.length);
        selected.push(workingPool[randomIndex]);
        workingPool.splice(randomIndex, 1);
      }

      const now = new Date();
      const createdWinners = [];

      for (let i = 0; i < selected.length; i++) {
        const item = selected[i];
        const rank = i + 1;
        const winner = await tx.campaignWinner.create({
          data: {
            campaignId: draw.campaignId,
            drawId: draw.id,
            entryId: item.entryId,
            participantType: draw.participantType,
            passengerId:
              draw.participantType === 'PASSENGER' ? item.participantId : null,
            driverId:
              draw.participantType === 'DRIVER' ? item.participantId : null,
            rank,
            isReserve: rank > 1,
            verificationStatus: 'PENDING_VERIFICATION',
            awardStatus: 'PENDING',
          },
          include: {
            entry: true,
            passenger: { select: { id: true, fullName: true, phone: true } },
            driver: {
              select: {
                id: true,
                fullName: true,
                phone: true,
                driverCode: true,
                plateNumber: true,
              },
            },
          },
        });
        createdWinners.push(winner);

        await tx.campaignEntry.update({
          where: { id: item.entryId },
          data: { status: 'SELECTED' },
        });
        await tx.campaignEntryEvent.create({
          data: {
            campaignId: draw.campaignId,
            entryId: item.entryId,
            eventType: 'SELECTED',
            previousStatus: 'VALID',
            newStatus: 'SELECTED',
            actorType: 'ADMIN',
            actorId: params.operatorEmail,
            metadataJson: JSON.stringify({
              drawId: draw.id,
              rank,
              isReserve: rank > 1,
              frozenListHash: draw.frozenListHash,
            }),
          },
        });
      }

      const remainingIds = workingPool.map((w) => w.entryId);
      if (remainingIds.length > 0) {
        await tx.campaignEntry.updateMany({
          where: { id: { in: remainingIds }, status: 'VALID' },
          data: { status: 'NOT_SELECTED' },
        });
      }

      const completedDraw = await tx.campaignDraw.update({
        where: { id: draw.id },
        data: {
          drawStatus: 'COMPLETED',
          drawnAt: now,
          operatorEmail: params.operatorEmail,
          evidenceReference:
            params.evidenceReference?.trim() ||
            `DRAW-${draw.participantType}-${now.toISOString()}`,
        },
      });

      const activeDraws = await tx.campaignDraw.findMany({
        where: { campaignId: draw.campaignId, isActiveResult: true },
      });
      const passengerCompleted = activeDraws.some(
        (d) => d.participantType === 'PASSENGER' && d.drawStatus === 'COMPLETED',
      );
      const driverCompleted = activeDraws.some(
        (d) => d.participantType === 'DRIVER' && d.drawStatus === 'COMPLETED',
      );

      if (passengerCompleted && driverCompleted) {
        await tx.campaign.update({
          where: { id: draw.campaignId },
          data: { status: 'DRAW_COMPLETED' },
        });
      }

      await recordCampaignAuditInTx(tx, {
        campaignId: draw.campaignId,
        adminEmail: params.operatorEmail,
        action: 'DRAW_EXECUTED',
        entityType: 'CampaignDraw',
        entityId: draw.id,
        newValue: {
          participantType: draw.participantType,
          eligibleEntryCount: draw.eligibleEntryCount,
          frozenListHash: draw.frozenListHash,
          drawMethod: draw.drawMethod,
          selectedEntries: createdWinners.map((w) => ({
            rank: w.rank,
            isReserve: w.isReserve,
            publicEntryNumber: w.entry.publicEntryNumber,
          })),
        },
        ip: params.ip,
      });

      return { draw: completedDraw, winners: createdWinners };
    },
    { maxWait: 15000, timeout: 30000 },
  );
}

/**
 * Repeats a draw for a documented reason while preserving the original draw
 * record immutably as SUPERSEDED.
 */
export async function repeatCampaignDraw(params: {
  previousDrawId: string;
  reason: string;
  authorizationRef: string;
  reserveCount?: number;
  operatorEmail: string;
  ip?: string | null;
}) {
  if (params.reason.trim().length < 10) {
    throw new HttpError(
      400,
      'Provide a detailed documented reason (at least 10 characters) to repeat a draw.',
    );
  }
  if (params.authorizationRef.trim().length < 3) {
    throw new HttpError(
      400,
      'Provide an authorization reference for repeating the draw.',
    );
  }

  const prev = await prisma.$transaction(
    async (tx) => {
      const existing = await tx.campaignDraw.findUnique({
        where: { id: params.previousDrawId },
        include: { campaign: true },
      });
      if (!existing) {
        throw new HttpError(404, 'Original draw not found.');
      }
      if (existing.campaign.status === 'COMPLETED' || existing.campaign.status === 'CANCELLED') {
        throw new HttpError(
          400,
          `Cannot repeat draw on ${existing.campaign.status} campaign.`,
        );
      }

      const pool = JSON.parse(existing.frozenPoolJson) as FrozenPoolItem[];
      const entryIds = pool.map((p) => p.entryId);

      // Preserve the original draw row as SUPERSEDED
      await tx.campaignDraw.update({
        where: { id: existing.id },
        data: {
          drawStatus: 'SUPERSEDED',
          isActiveResult: false,
          repeatReason: params.reason.trim().slice(0, 300),
          repeatAuthRef: params.authorizationRef.trim().slice(0, 120),
        },
      });

      // Restore non-invalidated entries from the superseded draw pool back to VALID
      await tx.campaignEntry.updateMany({
        where: {
          id: { in: entryIds },
          status: { in: ['SELECTED', 'NOT_SELECTED'] as CampaignEntryStatus[] },
        },
        data: { status: 'VALID' },
      });

      if (existing.campaign.status === 'DRAW_COMPLETED') {
        await tx.campaign.update({
          where: { id: existing.campaignId },
          data: { status: 'CLOSED' },
        });
      }

      await recordCampaignAuditInTx(tx, {
        campaignId: existing.campaignId,
        adminEmail: params.operatorEmail,
        action: 'DRAW_SUPERSEDED_FOR_REPEAT',
        entityType: 'CampaignDraw',
        entityId: existing.id,
        previousValue: { drawStatus: existing.drawStatus },
        newValue: {
          drawStatus: 'SUPERSEDED',
          authorizationRef: params.authorizationRef,
        },
        reason: params.reason,
        ip: params.ip,
      });

      return existing;
    },
    { maxWait: 15000, timeout: 25000 },
  );

  const nextDraw = await freezeCampaignDrawPool({
    campaignId: prev.campaignId,
    participantType: prev.participantType,
    reserveCount: params.reserveCount ?? prev.reserveCount,
    adminEmail: params.operatorEmail,
    ip: params.ip,
  });

  return prisma.campaignDraw.update({
    where: { id: nextDraw.id },
    data: {
      previousDrawId: prev.id,
      repeatReason: params.reason.trim().slice(0, 300),
      repeatAuthRef: params.authorizationRef.trim().slice(0, 120),
    },
  });
}

export async function verifyWinnerAndUpdateStatus(params: {
  winnerId: string;
  verificationStatus: CampaignWinnerVerificationStatus;
  verificationNotes?: string;
  adminEmail: string;
  ip?: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    const winner = await tx.campaignWinner.findUnique({
      where: { id: params.winnerId },
      include: { entry: true, campaign: true },
    });
    if (!winner) {
      throw new HttpError(404, 'Campaign winner record not found.');
    }

    const updated = await tx.campaignWinner.update({
      where: { id: winner.id },
      data: {
        verificationStatus: params.verificationStatus,
        verificationNotes: params.verificationNotes ?? null,
        verifiedBy: params.adminEmail,
        verifiedAt: new Date(),
      },
      include: { entry: true },
    });

    if (params.verificationStatus === 'VERIFIED') {
      await tx.campaignEntry.update({
        where: { id: winner.entryId },
        data: { status: 'WINNER_CONFIRMED' },
      });
      await tx.campaignEntryEvent.create({
        data: {
          campaignId: winner.campaignId,
          entryId: winner.entryId,
          eventType: 'WINNER_CONFIRMED',
          previousStatus: winner.entry.status,
          newStatus: 'WINNER_CONFIRMED',
          reason: params.verificationNotes ?? 'Winner verified by Super Admin',
          actorType: 'ADMIN',
          actorId: params.adminEmail,
        },
      });
      await tx.campaignPrize.updateMany({
        where: {
          campaignId: winner.campaignId,
          participantType: winner.participantType,
          prizeStatus: 'CONFIGURED',
        },
        data: { prizeStatus: 'ALLOCATED' },
      });
    } else if (params.verificationStatus === 'DISQUALIFIED') {
      await tx.campaignEntry.update({
        where: { id: winner.entryId },
        data: {
          status: 'INVALIDATED',
          invalidationReason:
            params.verificationNotes || 'Disqualified during winner verification',
          invalidatedAt: new Date(),
        },
      });
      await tx.campaignEntryEvent.create({
        data: {
          campaignId: winner.campaignId,
          entryId: winner.entryId,
          eventType: 'INVALIDATED',
          previousStatus: winner.entry.status,
          newStatus: 'INVALIDATED',
          reason:
            params.verificationNotes || 'Disqualified during winner verification',
          actorType: 'ADMIN',
          actorId: params.adminEmail,
        },
      });
    }

    await recordCampaignAuditInTx(tx, {
      campaignId: winner.campaignId,
      adminEmail: params.adminEmail,
      action: 'WINNER_VERIFICATION_UPDATED',
      entityType: 'CampaignWinner',
      entityId: winner.id,
      previousValue: { verificationStatus: winner.verificationStatus },
      newValue: {
        verificationStatus: params.verificationStatus,
        publicEntryNumber: winner.entry.publicEntryNumber,
      },
      reason: params.verificationNotes,
      ip: params.ip,
    });

    return updated;
  }, { maxWait: 20000, timeout: 45000 });
}

export async function recordPrizeHandover(params: {
  winnerId: string;
  awardStatus: CampaignAwardStatus;
  handoverDate?: Date;
  handoverNotes?: string;
  adminEmail: string;
  ip?: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    const winner = await tx.campaignWinner.findUnique({
      where: { id: params.winnerId },
      include: { entry: true },
    });
    if (!winner) {
      throw new HttpError(404, 'Campaign winner record not found.');
    }
    if (
      params.awardStatus === 'HANDED_OVER' &&
      winner.verificationStatus !== 'VERIFIED'
    ) {
      throw new HttpError(
        400,
        'Winner must be VERIFIED before recording prize handover.',
      );
    }

    const updated = await tx.campaignWinner.update({
      where: { id: winner.id },
      data: {
        awardStatus: params.awardStatus,
        handoverDate:
          params.handoverDate ??
          (params.awardStatus === 'HANDED_OVER' ? new Date() : null),
        handoverNotes: params.handoverNotes ?? null,
      },
    });

    if (params.awardStatus === 'HANDED_OVER') {
      await tx.campaignPrize.updateMany({
        where: {
          campaignId: winner.campaignId,
          participantType: winner.participantType,
        },
        data: {
          prizeStatus: 'AWARDED',
          awardInfo: params.handoverNotes ?? 'Prize handed over to verified winner',
        },
      });
    }

    await recordCampaignAuditInTx(tx, {
      campaignId: winner.campaignId,
      adminEmail: params.adminEmail,
      action: 'PRIZE_HANDOVER_UPDATED',
      entityType: 'CampaignWinner',
      entityId: winner.id,
      previousValue: { awardStatus: winner.awardStatus },
      newValue: {
        awardStatus: params.awardStatus,
        publicEntryNumber: winner.entry.publicEntryNumber,
      },
      reason: params.handoverNotes,
      ip: params.ip,
    });

    return updated;
  }, { maxWait: 20000, timeout: 45000 });
}
