import {
  BannerButtonAction,
  BannerDisplayMode,
  CampaignAwardStatus,
  CampaignEntryStatus,
  CampaignParticipantType,
  CampaignStatus,
  CampaignWinnerVerificationStatus,
} from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { maskPhoneForRole } from '../auth/permissions';
import { prisma } from '../lib/prisma';
import { requirePermission, requireStaff } from '../middleware/auth';
import { asyncHandler, HttpError } from '../middleware/error';
import { recordAuditLog } from '../services/auditLog.service';
import {
  calculateCampaignDurationDays,
  recordCampaignAuditInTx,
  syncCampaignLifecycle,
} from '../services/campaign.service';
import {
  executeCampaignDraw,
  freezeCampaignDrawPool,
  reconcileCampaignEntries,
  recordPrizeHandover,
  repeatCampaignDraw,
  verifyWinnerAndUpdateStatus,
} from '../services/campaignDraw.service';

export const adminCampaignsRouter = Router();

adminCampaignsRouter.use(requireStaff);

const prizeInputSchema = z.object({
  prizeName: z.string().trim().min(2).max(160),
  prizeDescription: z.string().trim().max(2000).optional().nullable(),
  prizeDetails: z.string().trim().max(4000).optional().nullable(),
});

const driverEligibilitySchema = z.object({
  requireVerifiedDriver: z.boolean().optional(),
  requireRegisteredVehicle: z.boolean().optional(),
  requireAssignedRoute: z.boolean().optional(),
  requireDistinctRouteEndpoints: z.boolean().optional(),
  minTripDurationSeconds: z.coerce.number().int().min(0).max(86400).optional(),
  minTripRiders: z.coerce.number().int().min(0).max(100).optional(),
  minTripTotalPaid: z.coerce.number().min(0).max(100000).optional(),
  requireLocationCheckpoint: z.boolean().optional(),
  minAgeNote: z.string().trim().max(255).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
});

const createCampaignSchema = z.object({
  name: z.string().trim().min(3).max(160),
  code: z
    .string()
    .trim()
    .min(2)
    .max(24)
    .regex(/^[A-Za-z0-9_-]+$/, 'Code may only contain letters, numbers, - and _.')
    .transform((v) => v.toUpperCase()),
  description: z.string().trim().max(4000).optional().nullable(),
  startDate: z.string().datetime(),
  endDate: z.string().datetime(),
  termsAndConditions: z.string().trim().max(15000).optional().nullable(),
  passengerEntryLimit: z.coerce.number().int().positive().nullable().optional(),
  driverEntryLimit: z.coerce.number().int().positive().nullable().optional(),
  passengerPrize: prizeInputSchema,
  driverPrize: prizeInputSchema,
  driverEligibility: driverEligibilitySchema.optional(),
  minAgeNote: z.string().trim().max(255).optional().nullable(),
});

const updateDraftSchema = createCampaignSchema.partial();

const exceptionalDatesSchema = z.object({
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  reason: z.string().trim().min(10, 'Provide a documented reason (min 10 chars).').max(300),
});

const approveCampaignSchema = z.object({
  approvalReference: z.string().trim().min(2).max(120),
  approvingAuthority: z.string().trim().min(2).max(160),
  approvalNotes: z.string().trim().max(2000).optional().nullable(),
  legalAuthorizationConfirmed: z.literal(true, {
    errorMap: () => ({
      message: 'Confirm regulatory/legal authorization before approval.',
    }),
  }),
  activateImmediately: z.boolean().optional(),
});

const freezeDrawSchema = z.object({
  participantType: z.nativeEnum(CampaignParticipantType),
  reserveCount: z.coerce.number().int().min(0).max(10).default(2),
});

const executeDrawSchema = z.object({
  evidenceReference: z.string().trim().max(160).optional().nullable(),
});

const repeatDrawSchema = z.object({
  reason: z.string().trim().min(10).max(300),
  authorizationRef: z.string().trim().min(3).max(120),
  reserveCount: z.coerce.number().int().min(0).max(10).optional(),
});

const verifyWinnerSchema = z.object({
  verificationStatus: z.nativeEnum(CampaignWinnerVerificationStatus),
  verificationNotes: z.string().trim().max(2000).optional(),
});

const handoverSchema = z.object({
  awardStatus: z.nativeEnum(CampaignAwardStatus),
  handoverDate: z.string().datetime().optional(),
  handoverNotes: z.string().trim().max(2000).optional(),
});

function serializeCampaign(c: {
  id: string;
  name: string;
  code: string;
  description: string | null;
  startDate: Date;
  endDate: Date;
  status: CampaignStatus;
  termsAndConditions: string | null;
  passengerEntryLimit: number | null;
  driverEntryLimit: number | null;
  passengerSeq: number;
  driverSeq: number;
  createdBy: string;
  approvedBy: string | null;
  approvedAt: Date | null;
  approvalReference: string | null;
  approvingAuthority: string | null;
  approvalNotes: string | null;
  legalAuthorizationConfirmed: boolean;
  closedAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    ...c,
    durationDays: calculateCampaignDurationDays(c.startDate, c.endDate),
    startDate: c.startDate.toISOString(),
    endDate: c.endDate.toISOString(),
    approvedAt: c.approvedAt ? c.approvedAt.toISOString() : null,
    closedAt: c.closedAt ? c.closedAt.toISOString() : null,
    completedAt: c.completedAt ? c.completedAt.toISOString() : null,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  };
}

function isValidBannerImage(val: string): boolean {
  if (val.startsWith('/images/')) return !val.includes('..');
  return /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(val);
}

const bannerInputSchema = z.object({
  titleEn: z.string().trim().min(2).max(200),
  titleAm: z.string().trim().min(2).max(200),
  buttonLabelEn: z.string().trim().max(60).optional().nullable(),
  buttonLabelAm: z.string().trim().max(60).optional().nullable(),
  buttonAction: z.nativeEnum(BannerButtonAction).default('NONE'),
  imageDataUrl: z
    .string()
    .trim()
    .min(10)
    .max(1_800_000, 'Banner image must be under 1.3 MB after compression.')
    .refine(isValidBannerImage, 'Upload a valid PNG, JPEG, or WebP image.'),
  displayMode: z.nativeEnum(BannerDisplayMode).default('ALWAYS'),
  startAt: z.string().datetime().optional().nullable(),
  endAt: z.string().datetime().optional().nullable(),
  durationSeconds: z.coerce.number().int().min(2).max(60).default(5),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
  isActive: z.boolean().default(true),
});

const bannerUpdateSchema = bannerInputSchema.partial();

function computeBannerRuntimeStatus(
  banner: {
    isActive: boolean;
    displayMode: BannerDisplayMode;
    startAt: Date | null;
    endAt: Date | null;
  },
  now = new Date(),
): 'LIVE' | 'SCHEDULED' | 'EXPIRED' | 'PAUSED' {
  if (!banner.isActive) return 'PAUSED';
  if (banner.displayMode === 'ALWAYS') return 'LIVE';
  if (banner.startAt && banner.startAt > now) return 'SCHEDULED';
  if (banner.endAt && banner.endAt <= now) return 'EXPIRED';
  return 'LIVE';
}

function serializeBanner(b: {
  id: string;
  titleEn: string;
  titleAm: string;
  buttonLabelEn: string | null;
  buttonLabelAm: string | null;
  buttonAction: BannerButtonAction;
  imageDataUrl: string;
  displayMode: BannerDisplayMode;
  startAt: Date | null;
  endAt: Date | null;
  durationSeconds: number;
  sortOrder: number;
  isActive: boolean;
  createdBy: string;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: b.id,
    titleEn: b.titleEn,
    titleAm: b.titleAm,
    buttonLabelEn: b.buttonLabelEn,
    buttonLabelAm: b.buttonLabelAm,
    buttonAction: b.buttonAction,
    imageDataUrl: b.imageDataUrl,
    displayMode: b.displayMode,
    startAt: b.startAt ? b.startAt.toISOString() : null,
    endAt: b.endAt ? b.endAt.toISOString() : null,
    durationSeconds: b.durationSeconds,
    sortOrder: b.sortOrder,
    isActive: b.isActive,
    runtimeStatus: computeBannerRuntimeStatus(b),
    createdBy: b.createdBy,
    updatedBy: b.updatedBy,
    createdAt: b.createdAt.toISOString(),
    updatedAt: b.updatedAt.toISOString(),
  };
}

/**
 * Operations / Super Admin: List all configurable landing banners.
 */
adminCampaignsRouter.get(
  '/banners',
  requirePermission('CAMPAIGNS_VIEW'),
  asyncHandler(async (_req, res) => {
    const banners = await prisma.campaignBanner.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    });
    res.json({ banners: banners.map(serializeBanner) });
  }),
);

/**
 * Operational Officer / Super Admin: Create and upload a landing banner.
 */
adminCampaignsRouter.post(
  '/banners',
  requirePermission('CAMPAIGNS_PREPARE'),
  asyncHandler(async (req, res) => {
    const parsed = bannerInputSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, 'Invalid banner configuration.');
    }
    const input = parsed.data;
    const startAt = input.displayMode === 'SCHEDULED' && input.startAt ? new Date(input.startAt) : null;
    const endAt = input.displayMode === 'SCHEDULED' && input.endAt ? new Date(input.endAt) : null;
    if (input.displayMode === 'SCHEDULED' && !startAt) {
      throw new HttpError(400, 'Start time is required when using Scheduled timing mode.');
    }
    if (startAt && endAt && endAt <= startAt) {
      throw new HttpError(400, 'End time must be after start time.');
    }

    const created = await prisma.campaignBanner.create({
      data: {
        titleEn: input.titleEn,
        titleAm: input.titleAm,
        buttonLabelEn: input.buttonLabelEn || null,
        buttonLabelAm: input.buttonLabelAm || null,
        buttonAction: input.buttonAction,
        imageDataUrl: input.imageDataUrl,
        displayMode: input.displayMode,
        startAt,
        endAt,
        durationSeconds: input.durationSeconds,
        sortOrder: input.sortOrder,
        isActive: input.isActive,
        createdBy: req.adminEmail ?? 'staff@tarifpay',
      },
    });

    recordAuditLog({
      actorType: 'ADMIN',
      actorId: req.adminId,
      action: 'BANNER_CREATED',
      status: 'SUCCESS',
      req,
      details: `Banner ${created.id} (${created.displayMode})`,
    });

    res.status(201).json({ banner: serializeBanner(created) });
  }),
);

/**
 * Operational Officer / Super Admin: Edit banner image, text, action, active state, or schedule/duration.
 */
adminCampaignsRouter.patch(
  '/banners/:id',
  requirePermission('CAMPAIGNS_PREPARE'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const existing = await prisma.campaignBanner.findUnique({ where: { id } });
    if (!existing) {
      throw new HttpError(404, 'Banner not found.');
    }

    const parsed = bannerUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, 'Invalid banner update.');
    }
    const input = parsed.data;
    const nextMode = input.displayMode ?? existing.displayMode;
    const nextStartAt =
      nextMode === 'ALWAYS'
        ? null
        : input.startAt !== undefined
          ? input.startAt
            ? new Date(input.startAt)
            : null
          : existing.startAt;
    const nextEndAt =
      nextMode === 'ALWAYS'
        ? null
        : input.endAt !== undefined
          ? input.endAt
            ? new Date(input.endAt)
            : null
          : existing.endAt;

    if (nextMode === 'SCHEDULED' && !nextStartAt) {
      throw new HttpError(400, 'Start time is required when using Scheduled timing mode.');
    }
    if (nextStartAt && nextEndAt && nextEndAt <= nextStartAt) {
      throw new HttpError(400, 'End time must be after start time.');
    }

    const updated = await prisma.campaignBanner.update({
      where: { id },
      data: {
        ...(input.titleEn !== undefined ? { titleEn: input.titleEn } : {}),
        ...(input.titleAm !== undefined ? { titleAm: input.titleAm } : {}),
        ...(input.buttonLabelEn !== undefined
          ? { buttonLabelEn: input.buttonLabelEn || null }
          : {}),
        ...(input.buttonLabelAm !== undefined
          ? { buttonLabelAm: input.buttonLabelAm || null }
          : {}),
        ...(input.buttonAction !== undefined ? { buttonAction: input.buttonAction } : {}),
        ...(input.imageDataUrl !== undefined ? { imageDataUrl: input.imageDataUrl } : {}),
        ...(input.displayMode !== undefined ? { displayMode: input.displayMode } : {}),
        startAt: nextStartAt,
        endAt: nextEndAt,
        ...(input.durationSeconds !== undefined
          ? { durationSeconds: input.durationSeconds }
          : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        updatedBy: req.adminEmail ?? 'staff@tarifpay',
      },
    });

    recordAuditLog({
      actorType: 'ADMIN',
      actorId: req.adminId,
      action: 'BANNER_UPDATED',
      status: 'SUCCESS',
      req,
      details: `Banner ${updated.id} (${updated.displayMode}, active=${updated.isActive})`,
    });

    res.json({ banner: serializeBanner(updated) });
  }),
);

/**
 * Operational Officer / Super Admin: Delete a banner.
 */
adminCampaignsRouter.delete(
  '/banners/:id',
  requirePermission('CAMPAIGNS_PREPARE'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const existing = await prisma.campaignBanner.findUnique({ where: { id } });
    if (!existing) {
      throw new HttpError(404, 'Banner not found.');
    }
    await prisma.campaignBanner.delete({ where: { id } });

    recordAuditLog({
      actorType: 'ADMIN',
      actorId: req.adminId,
      action: 'BANNER_DELETED',
      status: 'SUCCESS',
      req,
      details: `Deleted banner ${id}`,
    });

    res.json({ ok: true });
  }),
);

/**
 * Campaign Overview & Monitoring metrics.
 */
adminCampaignsRouter.get(
  '/overview',
  requirePermission('CAMPAIGNS_VIEW'),
  asyncHandler(async (_req, res) => {
    await syncCampaignLifecycle(prisma);

    const [
      activeCampaigns,
      scheduledCampaigns,
      totalCampaigns,
      passengerValidEntries,
      driverValidEntries,
      invalidatedEntries,
      passengerParticipants,
      driverParticipants,
      duplicatePreventedCount,
      refundInvalidationCount,
      driverVerificationFailures,
      recentAuditLogs,
    ] = await Promise.all([
      prisma.campaign.count({ where: { status: 'ACTIVE' } }),
      prisma.campaign.count({ where: { status: 'SCHEDULED' } }),
      prisma.campaign.count(),
      prisma.campaignEntry.count({
        where: {
          participantType: 'PASSENGER',
          status: { in: ['VALID', 'SELECTED', 'WINNER_CONFIRMED'] },
        },
      }),
      prisma.campaignEntry.count({
        where: {
          participantType: 'DRIVER',
          status: { in: ['VALID', 'SELECTED', 'WINNER_CONFIRMED'] },
        },
      }),
      prisma.campaignEntry.count({ where: { status: 'INVALIDATED' } }),
      prisma.campaignEntry.groupBy({
        by: ['passengerId'],
        where: {
          participantType: 'PASSENGER',
          passengerId: { not: null },
          status: { in: ['VALID', 'SELECTED', 'WINNER_CONFIRMED'] },
        },
      }),
      prisma.campaignEntry.groupBy({
        by: ['driverId'],
        where: {
          participantType: 'DRIVER',
          driverId: { not: null },
          status: { in: ['VALID', 'SELECTED', 'WINNER_CONFIRMED'] },
        },
      }),
      prisma.campaignAuditLog.count({
        where: {
          action: {
            in: [
              'DUPLICATE_PASSENGER_ENTRY_PREVENTED',
              'DUPLICATE_DRIVER_ENTRY_PREVENTED',
            ],
          },
        },
      }),
      prisma.campaignAuditLog.count({
        where: {
          action: {
            in: [
              'PARTIAL_REFUND_ENTRY_INVALIDATED',
              'FULL_REFUND_ENTRY_INVALIDATED',
            ],
          },
        },
      }),
      prisma.campaignAuditLog.count({
        where: { action: 'DRIVER_TRIP_VERIFICATION_FAILED' },
      }),
      prisma.campaignAuditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
    ]);

    res.json({
      stats: {
        activeCampaigns,
        scheduledCampaigns,
        totalCampaigns,
        passengerValidEntries,
        driverValidEntries,
        invalidatedEntries,
        eligiblePassengers: passengerParticipants.length,
        eligibleDrivers: driverParticipants.length,
        duplicatePreventedCount,
        refundInvalidationCount,
        driverVerificationFailures,
      },
      recentAuditLogs: recentAuditLogs.map((l) => ({
        ...l,
        createdAt: l.createdAt.toISOString(),
      })),
    });
  }),
);

/**
 * List all campaigns with prizes, rules, draws, winners, and entry tallies.
 */
adminCampaignsRouter.get(
  '/',
  requirePermission('CAMPAIGNS_VIEW'),
  asyncHandler(async (_req, res) => {
    await syncCampaignLifecycle(prisma);

    const campaigns = await prisma.campaign.findMany({
      include: {
        prizes: true,
        eligibilityRules: true,
        draws: {
          orderBy: { createdAt: 'desc' },
          include: {
            winners: {
              orderBy: { rank: 'asc' },
              include: {
                entry: { select: { publicEntryNumber: true, status: true } },
                passenger: { select: { id: true, fullName: true, phone: true } },
                driver: {
                  select: {
                    id: true,
                    fullName: true,
                    phone: true,
                    driverCode: true,
                    plateNumber: true,
                    carModel: true,
                  },
                },
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const entryCounts = await prisma.campaignEntry.groupBy({
      by: ['campaignId', 'participantType', 'status'],
      _count: { id: true },
    });

    const countMap = new Map<
      string,
      {
        passengerValid: number;
        passengerInvalid: number;
        driverValid: number;
        driverInvalid: number;
      }
    >();

    for (const row of entryCounts) {
      const curr = countMap.get(row.campaignId) ?? {
        passengerValid: 0,
        passengerInvalid: 0,
        driverValid: 0,
        driverInvalid: 0,
      };
      const isEligible =
        row.status === 'VALID' ||
        row.status === 'SELECTED' ||
        row.status === 'WINNER_CONFIRMED' ||
        row.status === 'NOT_SELECTED';
      if (row.participantType === 'PASSENGER') {
        if (isEligible) curr.passengerValid += row._count.id;
        else if (row.status === 'INVALIDATED') curr.passengerInvalid += row._count.id;
      } else {
        if (isEligible) curr.driverValid += row._count.id;
        else if (row.status === 'INVALIDATED') curr.driverInvalid += row._count.id;
      }
      countMap.set(row.campaignId, curr);
    }

    res.json({
      campaigns: campaigns.map((c) => ({
        ...serializeCampaign(c),
        prizes: c.prizes,
        eligibilityRules: c.eligibilityRules.map((r) => ({
          ...r,
          minTripTotalPaid: Number(r.minTripTotalPaid),
        })),
        counts: countMap.get(c.id) ?? {
          passengerValid: 0,
          passengerInvalid: 0,
          driverValid: 0,
          driverInvalid: 0,
        },
        draws: c.draws.map((d) => ({
          id: d.id,
          campaignId: d.campaignId,
          participantType: d.participantType,
          drawStatus: d.drawStatus,
          eligibleEntryCount: d.eligibleEntryCount,
          frozenListHash: d.frozenListHash,
          reserveCount: d.reserveCount,
          drawMethod: d.drawMethod,
          drawVersion: d.drawVersion,
          frozenAt: d.frozenAt.toISOString(),
          drawnAt: d.drawnAt ? d.drawnAt.toISOString() : null,
          operatorEmail: d.operatorEmail,
          evidenceReference: d.evidenceReference,
          repeatReason: d.repeatReason,
          repeatAuthRef: d.repeatAuthRef,
          previousDrawId: d.previousDrawId,
          isActiveResult: d.isActiveResult,
          winners: d.winners.map((w) => ({
            ...w,
            verifiedAt: w.verifiedAt ? w.verifiedAt.toISOString() : null,
            handoverDate: w.handoverDate ? w.handoverDate.toISOString() : null,
            createdAt: w.createdAt.toISOString(),
            updatedAt: w.updatedAt.toISOString(),
          })),
        })),
      })),
    });
  }),
);

/**
 * Create a DRAFT campaign.
 */
adminCampaignsRouter.post(
  '/',
  requirePermission('CAMPAIGNS_PREPARE'),
  asyncHandler(async (req, res) => {
    const input = createCampaignSchema.parse(req.body);
    const startDate = new Date(input.startDate);
    const endDate = new Date(input.endDate);

    if (endDate <= startDate) {
      throw new HttpError(400, 'Campaign endDate must be after startDate.');
    }

    const existingCode = await prisma.campaign.findUnique({
      where: { code: input.code },
    });
    if (existingCode) {
      throw new HttpError(409, `Campaign code ${input.code} already exists.`);
    }

    const minAgeNote =
      input.minAgeNote?.trim() ||
      input.driverEligibility?.minAgeNote?.trim() ||
      'No campaign-specific minimum age configured, subject to applicable legal and guardian requirements.';

    const created = await prisma.$transaction(async (tx) => {
      const campaign = await tx.campaign.create({
        data: {
          name: input.name,
          code: input.code,
          description: input.description ?? null,
          startDate,
          endDate,
          status: 'DRAFT',
          termsAndConditions: input.termsAndConditions ?? null,
          passengerEntryLimit: input.passengerEntryLimit ?? null,
          driverEntryLimit: input.driverEntryLimit ?? null,
          createdBy: req.adminEmail!,
          prizes: {
            create: [
              {
                participantType: 'PASSENGER',
                prizeName: input.passengerPrize.prizeName,
                prizeDescription: input.passengerPrize.prizeDescription ?? null,
                prizeDetails: input.passengerPrize.prizeDetails ?? null,
              },
              {
                participantType: 'DRIVER',
                prizeName: input.driverPrize.prizeName,
                prizeDescription: input.driverPrize.prizeDescription ?? null,
                prizeDetails: input.driverPrize.prizeDetails ?? null,
              },
            ],
          },
          eligibilityRules: {
            create: [
              {
                participantType: 'PASSENGER',
                minAgeNote,
                maxEntriesPerParticipant: input.passengerEntryLimit ?? null,
                notes: 'One successfully paid seat = One lottery entry.',
              },
              {
                participantType: 'DRIVER',
                requireVerifiedDriver:
                  input.driverEligibility?.requireVerifiedDriver ?? true,
                requireRegisteredVehicle:
                  input.driverEligibility?.requireRegisteredVehicle ?? true,
                requireAssignedRoute:
                  input.driverEligibility?.requireAssignedRoute ?? true,
                requireDistinctRouteEndpoints:
                  input.driverEligibility?.requireDistinctRouteEndpoints ?? true,
                minTripDurationSeconds:
                  input.driverEligibility?.minTripDurationSeconds ?? 60,
                minTripRiders: input.driverEligibility?.minTripRiders ?? 1,
                minTripTotalPaid:
                  input.driverEligibility?.minTripTotalPaid ?? 0.01,
                requireLocationCheckpoint:
                  input.driverEligibility?.requireLocationCheckpoint ?? false,
                minAgeNote,
                maxEntriesPerParticipant: input.driverEntryLimit ?? null,
                notes:
                  input.driverEligibility?.notes ??
                  'One verified completed full-route trip = One lottery entry.',
              },
            ],
          },
        },
        include: { prizes: true, eligibilityRules: true },
      });

      await recordCampaignAuditInTx(tx, {
        campaignId: campaign.id,
        adminEmail: req.adminEmail!,
        action: 'CAMPAIGN_CREATED',
        entityType: 'Campaign',
        entityId: campaign.id,
        newValue: {
          name: campaign.name,
          code: campaign.code,
          startDate: campaign.startDate.toISOString(),
          endDate: campaign.endDate.toISOString(),
        },
        ip: req.ip ?? null,
      });

      return campaign;
    }, { maxWait: 20000, timeout: 45000 });

    res.status(201).json({
      campaign: {
        ...serializeCampaign(created),
        prizes: created.prizes,
        eligibilityRules: created.eligibilityRules.map((r) => ({
          ...r,
          minTripTotalPaid: Number(r.minTripTotalPaid),
        })),
      },
    });
  }),
);

/**
 * Edit a DRAFT or PENDING_APPROVAL campaign. Active/Completed campaigns cannot
 * have dates or rules silently altered.
 */
adminCampaignsRouter.patch(
  '/:id',
  requirePermission('CAMPAIGNS_PREPARE'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const input = updateDraftSchema.parse(req.body);

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.campaign.findUnique({
        where: { id },
        include: { prizes: true, eligibilityRules: true },
      });
      if (!existing) throw new HttpError(404, 'Campaign not found.');

      if (existing.status !== 'DRAFT' && existing.status !== 'PENDING_APPROVAL') {
        throw new HttpError(
          409,
          `Cannot directly edit campaign in status ${existing.status}. Dates require exceptional audited adjustment while SCHEDULED/ACTIVE, and COMPLETED campaigns are read-only.`,
        );
      }

      const nextStart = input.startDate ? new Date(input.startDate) : existing.startDate;
      const nextEnd = input.endDate ? new Date(input.endDate) : existing.endDate;
      if (nextEnd <= nextStart) {
        throw new HttpError(400, 'Campaign endDate must be after startDate.');
      }

      const saved = await tx.campaign.update({
        where: { id },
        data: {
          ...(input.name ? { name: input.name } : {}),
          ...(input.code ? { code: input.code } : {}),
          ...(input.description !== undefined
            ? { description: input.description }
            : {}),
          startDate: nextStart,
          endDate: nextEnd,
          ...(input.termsAndConditions !== undefined
            ? { termsAndConditions: input.termsAndConditions }
            : {}),
          ...(input.passengerEntryLimit !== undefined
            ? { passengerEntryLimit: input.passengerEntryLimit }
            : {}),
          ...(input.driverEntryLimit !== undefined
            ? { driverEntryLimit: input.driverEntryLimit }
            : {}),
        },
        include: { prizes: true, eligibilityRules: true },
      });

      if (input.passengerPrize) {
        await tx.campaignPrize.updateMany({
          where: { campaignId: id, participantType: 'PASSENGER' },
          data: {
            prizeName: input.passengerPrize.prizeName,
            prizeDescription: input.passengerPrize.prizeDescription ?? null,
            prizeDetails: input.passengerPrize.prizeDetails ?? null,
          },
        });
      }
      if (input.driverPrize) {
        await tx.campaignPrize.updateMany({
          where: { campaignId: id, participantType: 'DRIVER' },
          data: {
            prizeName: input.driverPrize.prizeName,
            prizeDescription: input.driverPrize.prizeDescription ?? null,
            prizeDetails: input.driverPrize.prizeDetails ?? null,
          },
        });
      }
      if (input.driverEligibility) {
        await tx.campaignEligibilityRule.updateMany({
          where: { campaignId: id, participantType: 'DRIVER' },
          data: {
            ...input.driverEligibility,
          },
        });
      }

      await recordCampaignAuditInTx(tx, {
        campaignId: id,
        adminEmail: req.adminEmail!,
        action: 'CAMPAIGN_DRAFT_UPDATED',
        entityType: 'Campaign',
        entityId: id,
        previousValue: { name: existing.name, startDate: existing.startDate, endDate: existing.endDate },
        newValue: { name: saved.name, startDate: saved.startDate, endDate: saved.endDate },
        ip: req.ip ?? null,
      });

      return tx.campaign.findUnique({
        where: { id },
        include: { prizes: true, eligibilityRules: true },
      });
    }, { maxWait: 20000, timeout: 45000 });

    res.json({
      campaign: updated
        ? {
            ...serializeCampaign(updated),
            prizes: updated.prizes,
            eligibilityRules: updated.eligibilityRules.map((r) => ({
              ...r,
              minTripTotalPaid: Number(r.minTripTotalPaid),
            })),
          }
        : null,
    });
  }),
);

/**
 * Exceptional audited date adjustment on SCHEDULED or ACTIVE campaigns.
 */
adminCampaignsRouter.patch(
  '/:id/dates',
  requirePermission('CAMPAIGNS_APPROVE'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const input = exceptionalDatesSchema.parse(req.body);

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.campaign.findUnique({ where: { id } });
      if (!existing) throw new HttpError(404, 'Campaign not found.');

      if (existing.status !== 'SCHEDULED' && existing.status !== 'ACTIVE') {
        throw new HttpError(
          409,
          `Exceptional date change only permitted for SCHEDULED/ACTIVE campaigns (current: ${existing.status}).`,
        );
      }

      const nextStart = input.startDate ? new Date(input.startDate) : existing.startDate;
      const nextEnd = input.endDate ? new Date(input.endDate) : existing.endDate;
      if (nextEnd <= nextStart) {
        throw new HttpError(400, 'endDate must be after startDate.');
      }

      const saved = await tx.campaign.update({
        where: { id },
        data: { startDate: nextStart, endDate: nextEnd },
      });

      await recordCampaignAuditInTx(tx, {
        campaignId: id,
        adminEmail: req.adminEmail!,
        action: 'EXCEPTIONAL_CAMPAIGN_DATES_MODIFIED',
        entityType: 'Campaign',
        entityId: id,
        previousValue: {
          startDate: existing.startDate.toISOString(),
          endDate: existing.endDate.toISOString(),
        },
        newValue: {
          startDate: nextStart.toISOString(),
          endDate: nextEnd.toISOString(),
        },
        reason: input.reason,
        ip: req.ip ?? null,
      });

      return saved;
    }, { maxWait: 20000, timeout: 45000 });

    res.json({ campaign: serializeCampaign(updated) });
  }),
);

adminCampaignsRouter.post(
  '/:id/submit-approval',
  requirePermission('CAMPAIGNS_PREPARE'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const existing = await prisma.campaign.findUnique({ where: { id } });
    if (!existing) throw new HttpError(404, 'Campaign not found.');
    if (existing.status !== 'DRAFT') {
      throw new HttpError(400, `Only DRAFT campaigns can be submitted for approval.`);
    }

    const updated = await prisma.campaign.update({
      where: { id },
      data: { status: 'PENDING_APPROVAL' },
    });

    await recordCampaignAuditInTx(prisma, {
      campaignId: id,
      adminEmail: req.adminEmail!,
      action: 'CAMPAIGN_SUBMITTED_FOR_APPROVAL',
      entityType: 'Campaign',
      entityId: id,
      previousValue: { status: 'DRAFT' },
      newValue: { status: 'PENDING_APPROVAL' },
      ip: req.ip ?? null,
    });

    res.json({ campaign: serializeCampaign(updated) });
  }),
);

adminCampaignsRouter.post(
  '/:id/approve',
  requirePermission('CAMPAIGNS_APPROVE'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const input = approveCampaignSchema.parse(req.body);

    const existing = await prisma.campaign.findUnique({ where: { id } });
    if (!existing) throw new HttpError(404, 'Campaign not found.');
    if (existing.status !== 'PENDING_APPROVAL') {
      throw new HttpError(
        400,
        `Campaign must be PENDING_APPROVAL to approve (current: ${existing.status}).`,
      );
    }

    const now = new Date();
    const shouldBeActive =
      Boolean(input.activateImmediately) &&
      existing.startDate <= now &&
      existing.endDate > now;
    const nextStatus: CampaignStatus = shouldBeActive ? 'ACTIVE' : 'SCHEDULED';

    const updated = await prisma.campaign.update({
      where: { id },
      data: {
        status: nextStatus,
        approvedBy: req.adminEmail!,
        approvedAt: now,
        approvalReference: input.approvalReference,
        approvingAuthority: input.approvingAuthority,
        approvalNotes: input.approvalNotes ?? null,
        legalAuthorizationConfirmed: true,
      },
    });

    await recordCampaignAuditInTx(prisma, {
      campaignId: id,
      adminEmail: req.adminEmail!,
      action: 'CAMPAIGN_APPROVED',
      entityType: 'Campaign',
      entityId: id,
      previousValue: { status: existing.status },
      newValue: {
        status: nextStatus,
        approvalReference: input.approvalReference,
        approvingAuthority: input.approvingAuthority,
      },
      ip: req.ip ?? null,
    });

    res.json({ campaign: serializeCampaign(updated) });
  }),
);

adminCampaignsRouter.post(
  '/:id/activate',
  requirePermission('CAMPAIGNS_APPROVE'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const existing = await prisma.campaign.findUnique({ where: { id } });
    if (!existing) throw new HttpError(404, 'Campaign not found.');
    if (!existing.legalAuthorizationConfirmed || !existing.approvedAt) {
      throw new HttpError(
        403,
        'Legal and operational authorization approval must be completed before activation.',
      );
    }
    if (existing.status !== 'SCHEDULED') {
      throw new HttpError(
        400,
        `Only approved SCHEDULED campaigns can be activated (current: ${existing.status}).`,
      );
    }
    const now = new Date();
    if (existing.endDate <= now) {
      throw new HttpError(400, 'Campaign endDate is already in the past.');
    }

    const updated = await prisma.campaign.update({
      where: { id },
      data: { status: 'ACTIVE' },
    });

    await recordCampaignAuditInTx(prisma, {
      campaignId: id,
      adminEmail: req.adminEmail!,
      action: 'CAMPAIGN_ACTIVATED',
      entityType: 'Campaign',
      entityId: id,
      previousValue: { status: existing.status },
      newValue: { status: 'ACTIVE' },
      ip: req.ip ?? null,
    });

    res.json({ campaign: serializeCampaign(updated) });
  }),
);

adminCampaignsRouter.post(
  '/:id/close',
  requirePermission('CAMPAIGNS_APPROVE'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const existing = await prisma.campaign.findUnique({ where: { id } });
    if (!existing) throw new HttpError(404, 'Campaign not found.');
    if (existing.status !== 'ACTIVE' && existing.status !== 'SCHEDULED') {
      throw new HttpError(
        400,
        `Only ACTIVE or SCHEDULED campaigns can be closed (current: ${existing.status}).`,
      );
    }

    const updated = await prisma.campaign.update({
      where: { id },
      data: { status: 'CLOSED', closedAt: new Date() },
    });

    await recordCampaignAuditInTx(prisma, {
      campaignId: id,
      adminEmail: req.adminEmail!,
      action: 'CAMPAIGN_CLOSED',
      entityType: 'Campaign',
      entityId: id,
      previousValue: { status: existing.status },
      newValue: { status: 'CLOSED' },
      ip: req.ip ?? null,
    });

    res.json({ campaign: serializeCampaign(updated) });
  }),
);

adminCampaignsRouter.post(
  '/:id/complete',
  requirePermission('CAMPAIGNS_APPROVE'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const existing = await prisma.campaign.findUnique({ where: { id } });
    if (!existing) throw new HttpError(404, 'Campaign not found.');
    if (existing.status !== 'DRAW_COMPLETED') {
      throw new HttpError(
        400,
        `Only DRAW_COMPLETED campaigns can be finalized as COMPLETED (current: ${existing.status}).`,
      );
    }

    const updated = await prisma.campaign.update({
      where: { id },
      data: { status: 'COMPLETED', completedAt: new Date() },
    });

    await recordCampaignAuditInTx(prisma, {
      campaignId: id,
      adminEmail: req.adminEmail!,
      action: 'CAMPAIGN_COMPLETED',
      entityType: 'Campaign',
      entityId: id,
      previousValue: { status: 'DRAW_COMPLETED' },
      newValue: { status: 'COMPLETED' },
      ip: req.ip ?? null,
    });

    res.json({ campaign: serializeCampaign(updated) });
  }),
);

adminCampaignsRouter.post(
  '/:id/cancel',
  requirePermission('CAMPAIGNS_APPROVE'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const body = z
      .object({ reason: z.string().trim().min(5).max(300) })
      .parse(req.body);
    const existing = await prisma.campaign.findUnique({ where: { id } });
    if (!existing) throw new HttpError(404, 'Campaign not found.');
    if (existing.status === 'COMPLETED' || existing.status === 'CANCELLED') {
      throw new HttpError(400, `Campaign is already ${existing.status}.`);
    }

    const updated = await prisma.campaign.update({
      where: { id },
      data: { status: 'CANCELLED' },
    });

    await recordCampaignAuditInTx(prisma, {
      campaignId: id,
      adminEmail: req.adminEmail!,
      action: 'CAMPAIGN_CANCELLED',
      entityType: 'Campaign',
      entityId: id,
      previousValue: { status: existing.status },
      newValue: { status: 'CANCELLED' },
      reason: body.reason,
      ip: req.ip ?? null,
    });

    res.json({ campaign: serializeCampaign(updated) });
  }),
);

/**
 * Search and paginate campaign entries (read-only management; entries cannot be created/deleted/edited).
 */
adminCampaignsRouter.get(
  '/:id/entries',
  requirePermission('CAMPAIGNS_VIEW'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const page = Math.max(1, Number(req.query.page ?? 1) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 25) || 25));
    const search = String(req.query.search ?? '').trim();
    const participantType =
      req.query.participantType === 'PASSENGER' ||
      req.query.participantType === 'DRIVER'
        ? (req.query.participantType as CampaignParticipantType)
        : undefined;
    const status =
      typeof req.query.status === 'string' &&
      Object.values(CampaignEntryStatus).includes(
        req.query.status as CampaignEntryStatus,
      )
        ? (req.query.status as CampaignEntryStatus)
        : undefined;

    const where: Record<string, unknown> = {
      campaignId: id,
      ...(participantType ? { participantType } : {}),
      ...(status ? { status } : {}),
    };

    if (search.length > 0) {
      where.OR = [
        { publicEntryNumber: { contains: search } },
        { paymentReference: { contains: search } },
        { tripReference: { contains: search } },
        { passenger: { fullName: { contains: search } } },
        { passenger: { phone: { contains: search } } },
        { driver: { fullName: { contains: search } } },
        { driver: { phone: { contains: search } } },
        { driver: { driverCode: { contains: search } } },
      ];
    }

    const [totalCount, entries] = await Promise.all([
      prisma.campaignEntry.count({ where }),
      prisma.campaignEntry.findMany({
        where,
        include: {
          passenger: { select: { id: true, fullName: true, phone: true } },
          driver: {
            select: {
              id: true,
              fullName: true,
              phone: true,
              driverCode: true,
              plateNumber: true,
              carModel: true,
            },
          },
          events: { orderBy: { createdAt: 'desc' }, take: 5 },
        },
        orderBy: { issuedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    res.json({
      pagination: {
        page,
        limit,
        totalCount,
        totalPages: Math.max(1, Math.ceil(totalCount / limit)),
      },
      entries: entries.map((e) => ({
        ...e,
        passenger: e.passenger
          ? {
              ...e.passenger,
              phone: maskPhoneForRole(e.passenger.phone, req.adminRole),
            }
          : null,
        driver: e.driver
          ? {
              ...e.driver,
              phone: maskPhoneForRole(e.driver.phone, req.adminRole) ?? '',
            }
          : null,
        issuedAt: e.issuedAt.toISOString(),
        invalidatedAt: e.invalidatedAt ? e.invalidatedAt.toISOString() : null,
        createdAt: e.createdAt.toISOString(),
        updatedAt: e.updatedAt.toISOString(),
      })),
    });
  }),
);

adminCampaignsRouter.post(
  '/:id/reconcile',
  requirePermission('CAMPAIGNS_DRAW'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const result = await reconcileCampaignEntries({
      campaignId: id,
      adminEmail: req.adminEmail!,
      ip: req.ip ?? null,
    });
    res.json({ ok: true, ...result });
  }),
);

adminCampaignsRouter.post(
  '/:id/freeze',
  requirePermission('CAMPAIGNS_DRAW'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const input = freezeDrawSchema.parse(req.body);
    const draw = await freezeCampaignDrawPool({
      campaignId: id,
      participantType: input.participantType,
      reserveCount: input.reserveCount,
      adminEmail: req.adminEmail!,
      ip: req.ip ?? null,
    });
    res.status(201).json({
      draw: {
        id: draw.id,
        campaignId: draw.campaignId,
        participantType: draw.participantType,
        drawStatus: draw.drawStatus,
        eligibleEntryCount: draw.eligibleEntryCount,
        frozenListHash: draw.frozenListHash,
        reserveCount: draw.reserveCount,
        drawMethod: draw.drawMethod,
        drawVersion: draw.drawVersion,
        frozenAt: draw.frozenAt.toISOString(),
      },
    });
  }),
);

adminCampaignsRouter.post(
  '/draws/:drawId/execute',
  requirePermission('CAMPAIGNS_DRAW'),
  asyncHandler(async (req, res) => {
    const drawId = String(req.params.drawId);
    const input = executeDrawSchema.parse(req.body ?? {});
    const result = await executeCampaignDraw({
      drawId,
      operatorEmail: req.adminEmail!,
      evidenceReference: input.evidenceReference,
      ip: req.ip ?? null,
    });
    res.json({ ok: true, ...result });
  }),
);

adminCampaignsRouter.post(
  '/draws/:drawId/repeat',
  requirePermission('CAMPAIGNS_DRAW'),
  asyncHandler(async (req, res) => {
    const drawId = String(req.params.drawId);
    const input = repeatDrawSchema.parse(req.body);
    const nextDraw = await repeatCampaignDraw({
      previousDrawId: drawId,
      reason: input.reason,
      authorizationRef: input.authorizationRef,
      reserveCount: input.reserveCount,
      operatorEmail: req.adminEmail!,
      ip: req.ip ?? null,
    });
    res.status(201).json({ ok: true, draw: nextDraw });
  }),
);

adminCampaignsRouter.patch(
  '/winners/:winnerId/verify',
  requirePermission('CAMPAIGNS_DRAW'),
  asyncHandler(async (req, res) => {
    const winnerId = String(req.params.winnerId);
    const input = verifyWinnerSchema.parse(req.body);
    const winner = await verifyWinnerAndUpdateStatus({
      winnerId,
      verificationStatus: input.verificationStatus,
      verificationNotes: input.verificationNotes,
      adminEmail: req.adminEmail!,
      ip: req.ip ?? null,
    });
    res.json({ ok: true, winner });
  }),
);

adminCampaignsRouter.patch(
  '/winners/:winnerId/handover',
  requirePermission('CAMPAIGNS_DRAW'),
  asyncHandler(async (req, res) => {
    const winnerId = String(req.params.winnerId);
    const input = handoverSchema.parse(req.body);
    const winner = await recordPrizeHandover({
      winnerId,
      awardStatus: input.awardStatus,
      handoverDate: input.handoverDate ? new Date(input.handoverDate) : undefined,
      handoverNotes: input.handoverNotes,
      adminEmail: req.adminEmail!,
      ip: req.ip ?? null,
    });
    res.json({ ok: true, winner });
  }),
);

/**
 * Campaign comprehensive reporting endpoint.
 */
adminCampaignsRouter.get(
  '/:id/reports',
  requirePermission('CAMPAIGNS_REPORTS_VIEW'),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const campaign = await prisma.campaign.findUnique({
      where: { id },
      include: {
        prizes: true,
        draws: {
          orderBy: { createdAt: 'desc' },
          include: {
            winners: {
              orderBy: { rank: 'asc' },
              include: {
                entry: { select: { publicEntryNumber: true, status: true } },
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
            },
          },
        },
        auditLogs: { orderBy: { createdAt: 'desc' }, take: 50 },
      },
    });

    if (!campaign) throw new HttpError(404, 'Campaign not found.');

    const [byTypeAndStatus, invalidatedList, entriesByDay, passengerParticipants, driverParticipants] =
      await Promise.all([
        prisma.campaignEntry.groupBy({
          by: ['participantType', 'status'],
          where: { campaignId: id },
          _count: { id: true },
        }),
        prisma.campaignEntry.findMany({
          where: { campaignId: id, status: 'INVALIDATED' },
          select: {
            publicEntryNumber: true,
            participantType: true,
            paymentReference: true,
            tripReference: true,
            invalidationReason: true,
            invalidatedAt: true,
          },
          orderBy: { invalidatedAt: 'desc' },
          take: 100,
        }),
        prisma.$queryRaw<Array<{ day: string; participantType: string; total: number }>>`
          SELECT DATE_FORMAT(issuedAt, '%Y-%m-%d') AS day, participantType, COUNT(*) AS total
          FROM CampaignEntry
          WHERE campaignId = ${id}
          GROUP BY day, participantType
          ORDER BY day ASC
        `,
        prisma.campaignEntry.groupBy({
          by: ['passengerId'],
          where: {
            campaignId: id,
            participantType: 'PASSENGER',
            passengerId: { not: null },
            status: { in: ['VALID', 'SELECTED', 'WINNER_CONFIRMED', 'NOT_SELECTED'] },
          },
          _count: { id: true },
        }),
        prisma.campaignEntry.groupBy({
          by: ['driverId'],
          where: {
            campaignId: id,
            participantType: 'DRIVER',
            driverId: { not: null },
            status: { in: ['VALID', 'SELECTED', 'WINNER_CONFIRMED', 'NOT_SELECTED'] },
          },
          _count: { id: true },
        }),
      ]);

    res.json({
      campaign: serializeCampaign(campaign),
      prizes: campaign.prizes,
      entryIssuanceReport: byTypeAndStatus,
      dailyEntryGeneration: entriesByDay.map((d) => ({
        day: String(d.day),
        participantType: d.participantType,
        total: Number(d.total),
      })),
      passengerParticipationReport: {
        uniquePassengers: passengerParticipants.length,
        totalEntries: passengerParticipants.reduce((s, r) => s + r._count.id, 0),
      },
      driverParticipationReport: {
        uniqueDrivers: driverParticipants.length,
        totalEntries: driverParticipants.reduce((s, r) => s + r._count.id, 0),
      },
      invalidatedEntryReport: invalidatedList.map((e) => ({
        ...e,
        invalidatedAt: e.invalidatedAt ? e.invalidatedAt.toISOString() : null,
      })),
      drawResultsReport: campaign.draws.map((d) => ({
        id: d.id,
        participantType: d.participantType,
        drawStatus: d.drawStatus,
        eligibleEntryCount: d.eligibleEntryCount,
        frozenListHash: d.frozenListHash,
        drawMethod: d.drawMethod,
        drawVersion: d.drawVersion,
        frozenAt: d.frozenAt.toISOString(),
        drawnAt: d.drawnAt ? d.drawnAt.toISOString() : null,
        operatorEmail: d.operatorEmail,
        evidenceReference: d.evidenceReference,
        isActiveResult: d.isActiveResult,
        previousDrawId: d.previousDrawId,
        repeatReason: d.repeatReason,
        winners: d.winners,
      })),
      auditLogs: campaign.auditLogs.map((l) => ({
        ...l,
        createdAt: l.createdAt.toISOString(),
      })),
    });
  }),
);
