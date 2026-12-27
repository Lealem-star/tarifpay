import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { requireAuth, requirePassenger } from '../middleware/auth';
import { asyncHandler, HttpError } from '../middleware/error';
import {
  calculateCampaignDurationDays,
  syncCampaignLifecycle,
} from '../services/campaign.service';

export const campaignsRouter = Router();

/**
 * Public landing page banners configured by Operations / Super Admin.
 * Returns only active banners matching their timing mode (ALWAYS or active SCHEDULED window).
 */
campaignsRouter.get(
  '/banners',
  asyncHandler(async (_req, res) => {
    const now = new Date();
    const banners = await prisma.campaignBanner.findMany({
      where: {
        isActive: true,
        OR: [
          { displayMode: 'ALWAYS' },
          {
            displayMode: 'SCHEDULED',
            AND: [
              { OR: [{ startAt: null }, { startAt: { lte: now } }] },
              { OR: [{ endAt: null }, { endAt: { gt: now } }] },
            ],
          },
        ],
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });

    res.json({
      banners: banners.map((b) => ({
        id: b.id,
        titleEn: b.titleEn,
        titleAm: b.titleAm,
        buttonLabelEn: b.buttonLabelEn,
        buttonLabelAm: b.buttonLabelAm,
        buttonAction: b.buttonAction,
        imageDataUrl: b.imageDataUrl,
        displayMode: b.displayMode,
        durationSeconds: b.durationSeconds,
        sortOrder: b.sortOrder,
      })),
    });
  }),
);

/**
 * Public campaign overview: exposes active campaign details, prizes, and
 * closing date without leaking private participant records.
 */
campaignsRouter.get(
  '/active',
  asyncHandler(async (_req, res) => {
    const now = new Date();
    await syncCampaignLifecycle(prisma, now);

    const active = await prisma.campaign.findFirst({
      where: {
        status: 'ACTIVE',
        legalAuthorizationConfirmed: true,
        startDate: { lte: now },
        endDate: { gt: now },
      },
      include: {
        prizes: true,
      },
      orderBy: { startDate: 'asc' },
    });

    if (!active) {
      const latestClosed = await prisma.campaign.findFirst({
        where: {
          status: { in: ['CLOSED', 'DRAW_COMPLETED', 'COMPLETED'] },
          legalAuthorizationConfirmed: true,
        },
        include: { prizes: true },
        orderBy: { endDate: 'desc' },
      });

      res.json({
        activeCampaign: null,
        latestClosedCampaign: latestClosed
          ? {
              id: latestClosed.id,
              name: latestClosed.name,
              code: latestClosed.code,
              status: latestClosed.status,
              startDate: latestClosed.startDate.toISOString(),
              endDate: latestClosed.endDate.toISOString(),
              durationDays: calculateCampaignDurationDays(
                latestClosed.startDate,
                latestClosed.endDate,
              ),
              prizes: latestClosed.prizes.map((p) => ({
                participantType: p.participantType,
                prizeName: p.prizeName,
                prizeDescription: p.prizeDescription,
                prizeStatus: p.prizeStatus,
              })),
            }
          : null,
      });
      return;
    }

    res.json({
      activeCampaign: {
        id: active.id,
        name: active.name,
        code: active.code,
        description: active.description,
        status: active.status,
        startDate: active.startDate.toISOString(),
        endDate: active.endDate.toISOString(),
        durationDays: calculateCampaignDurationDays(
          active.startDate,
          active.endDate,
        ),
        termsAndConditions: active.termsAndConditions,
        prizes: active.prizes.map((p) => ({
          participantType: p.participantType,
          prizeName: p.prizeName,
          prizeDescription: p.prizeDescription,
          prizeDetails: p.prizeDetails,
          prizeStatus: p.prizeStatus,
        })),
      },
      latestClosedCampaign: null,
    });
  }),
);

/**
 * Authenticated Passenger "My Entries" endpoint.
 */
campaignsRouter.get(
  '/passenger/entries',
  requirePassenger,
  asyncHandler(async (req, res) => {
    const now = new Date();
    await syncCampaignLifecycle(prisma, now);

    const page = Math.max(1, Number(req.query.page ?? 1) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 30) || 30));
    const campaignIdFilter =
      typeof req.query.campaignId === 'string' && req.query.campaignId.trim()
        ? req.query.campaignId.trim()
        : undefined;

    const [activeCampaign, latestClosed, totalValidEntries, totalCount, entries] =
      await Promise.all([
        prisma.campaign.findFirst({
          where: {
            status: 'ACTIVE',
            legalAuthorizationConfirmed: true,
            startDate: { lte: now },
            endDate: { gt: now },
          },
          include: { prizes: true },
          orderBy: { startDate: 'asc' },
        }),
        prisma.campaign.findFirst({
          where: {
            status: { in: ['CLOSED', 'DRAW_COMPLETED', 'COMPLETED'] },
            legalAuthorizationConfirmed: true,
          },
          include: { prizes: true },
          orderBy: { endDate: 'desc' },
        }),
        prisma.campaignEntry.count({
          where: {
            passengerId: req.passengerId!,
            participantType: 'PASSENGER',
            status: { in: ['VALID', 'SELECTED', 'WINNER_CONFIRMED'] },
          },
        }),
        prisma.campaignEntry.count({
          where: {
            passengerId: req.passengerId!,
            participantType: 'PASSENGER',
            ...(campaignIdFilter ? { campaignId: campaignIdFilter } : {}),
          },
        }),
        prisma.campaignEntry.findMany({
          where: {
            passengerId: req.passengerId!,
            participantType: 'PASSENGER',
            ...(campaignIdFilter ? { campaignId: campaignIdFilter } : {}),
          },
          include: {
            campaign: {
              select: {
                id: true,
                name: true,
                code: true,
                status: true,
                endDate: true,
              },
            },
          },
          orderBy: { issuedAt: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
        }),
      ]);

    const formatCampaignSummary = (c: typeof activeCampaign) => {
      if (!c) return null;
      const prize =
        c.prizes.find((p) => p.participantType === 'PASSENGER') ?? null;
      return {
        id: c.id,
        name: c.name,
        code: c.code,
        description: c.description,
        status: c.status,
        startDate: c.startDate.toISOString(),
        endDate: c.endDate.toISOString(),
        durationDays: calculateCampaignDurationDays(c.startDate, c.endDate),
        prize: prize
          ? {
              prizeName: prize.prizeName,
              prizeDescription: prize.prizeDescription,
              prizeDetails: prize.prizeDetails,
            }
          : null,
      };
    };

    res.json({
      activeCampaign: formatCampaignSummary(activeCampaign),
      closedCampaign: !activeCampaign
        ? formatCampaignSummary(latestClosed)
        : null,
      totalValidEntries,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages: Math.max(1, Math.ceil(totalCount / limit)),
      },
      entries: entries.map((e) => ({
        publicEntryNumber: e.publicEntryNumber,
        status: e.status,
        seatNumber: e.seatNumber,
        seatSequence: e.seatSequence,
        seatsInPurchase: e.seatsInPurchase,
        paymentReference: e.paymentReference,
        routeReference: e.routeReference,
        vehicleReference: e.vehicleReference,
        issuedAt: e.issuedAt.toISOString(),
        invalidationReason: e.invalidationReason,
        invalidatedAt: e.invalidatedAt ? e.invalidatedAt.toISOString() : null,
        campaign: {
          id: e.campaign.id,
          name: e.campaign.name,
          code: e.campaign.code,
          status: e.campaign.status,
          endDate: e.campaign.endDate.toISOString(),
        },
      })),
    });
  }),
);

/**
 * Authenticated Driver "My Entries" endpoint.
 */
campaignsRouter.get(
  '/driver/entries',
  requireAuth,
  asyncHandler(async (req, res) => {
    const now = new Date();
    await syncCampaignLifecycle(prisma, now);

    const page = Math.max(1, Number(req.query.page ?? 1) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 30) || 30));

    const [driver, activeCampaign, latestClosed, totalValidEntries, totalCount, entries] =
      await Promise.all([
        prisma.driver.findUnique({
          where: { id: req.driverId! },
          select: {
            id: true,
            isVerified: true,
            carModel: true,
            plateNumber: true,
            activeRouteId: true,
          },
        }),
        prisma.campaign.findFirst({
          where: {
            status: 'ACTIVE',
            legalAuthorizationConfirmed: true,
            startDate: { lte: now },
            endDate: { gt: now },
          },
          include: { prizes: true, eligibilityRules: true },
          orderBy: { startDate: 'asc' },
        }),
        prisma.campaign.findFirst({
          where: {
            status: { in: ['CLOSED', 'DRAW_COMPLETED', 'COMPLETED'] },
            legalAuthorizationConfirmed: true,
          },
          include: { prizes: true, eligibilityRules: true },
          orderBy: { endDate: 'desc' },
        }),
        prisma.campaignEntry.count({
          where: {
            driverId: req.driverId!,
            participantType: 'DRIVER',
            status: { in: ['VALID', 'SELECTED', 'WINNER_CONFIRMED'] },
          },
        }),
        prisma.campaignEntry.count({
          where: {
            driverId: req.driverId!,
            participantType: 'DRIVER',
          },
        }),
        prisma.campaignEntry.findMany({
          where: {
            driverId: req.driverId!,
            participantType: 'DRIVER',
          },
          include: {
            campaign: {
              select: {
                id: true,
                name: true,
                code: true,
                status: true,
                endDate: true,
              },
            },
          },
          orderBy: { issuedAt: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
        }),
      ]);

    if (!driver) {
      throw new HttpError(404, 'Driver not found.');
    }

    const formatCampaignSummary = (c: typeof activeCampaign) => {
      if (!c) return null;
      const prize =
        c.prizes.find((p) => p.participantType === 'DRIVER') ?? null;
      const rule =
        c.eligibilityRules.find((r) => r.participantType === 'DRIVER') ?? null;
      return {
        id: c.id,
        name: c.name,
        code: c.code,
        description: c.description,
        status: c.status,
        startDate: c.startDate.toISOString(),
        endDate: c.endDate.toISOString(),
        durationDays: calculateCampaignDurationDays(c.startDate, c.endDate),
        prize: prize
          ? {
              prizeName: prize.prizeName,
              prizeDescription: prize.prizeDescription,
              prizeDetails: prize.prizeDetails,
            }
          : null,
        eligibilityCriteria: rule
          ? {
              minTripDurationSeconds: rule.minTripDurationSeconds,
              minTripRiders: rule.minTripRiders,
              minTripTotalPaid: Number(rule.minTripTotalPaid),
              requireLocationCheckpoint: rule.requireLocationCheckpoint,
            }
          : null,
      };
    };

    res.json({
      activeCampaign: formatCampaignSummary(activeCampaign),
      closedCampaign: !activeCampaign
        ? formatCampaignSummary(latestClosed)
        : null,
      driverEligibility: {
        isVerified: driver.isVerified,
        hasVehicle: Boolean(driver.carModel && driver.plateNumber),
        hasActiveRoute: Boolean(driver.activeRouteId),
      },
      totalValidEntries,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages: Math.max(1, Math.ceil(totalCount / limit)),
      },
      entries: entries.map((e) => ({
        publicEntryNumber: e.publicEntryNumber,
        status: e.status,
        tripReference: e.tripReference,
        routeReference: e.routeReference,
        vehicleReference: e.vehicleReference,
        issuedAt: e.issuedAt.toISOString(),
        invalidationReason: e.invalidationReason,
        invalidatedAt: e.invalidatedAt ? e.invalidatedAt.toISOString() : null,
        campaign: {
          id: e.campaign.id,
          name: e.campaign.name,
          code: e.campaign.code,
          status: e.campaign.status,
          endDate: e.campaign.endDate.toISOString(),
        },
      })),
    });
  }),
);
