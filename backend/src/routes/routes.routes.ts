import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { asyncHandler, HttpError } from '../middleware/error';
import { diffAuditValues, recordAuditLog } from '../services/auditLog.service';
import { getRoutesHistory } from '../services/history.service';
import { serializeDriver, serializeRoute } from '../utils/driverSerializer';

export const routesRouter = Router();

routesRouter.use(requireAuth);

const stopSchema = z.object({
  name: z.string().trim().min(1, 'Enter a stop name.').max(120),
  fare: z.coerce.number().positive('Enter a fare above 0.'),
});

const createRouteSchema = z.object({
  fromName: z.string().trim().min(1, 'Enter a starting point.').max(120),
  toName: z.string().trim().min(1, 'Enter a destination point.').max(120),
  fare: z.coerce.number().positive('Enter total fares above 0.'),
  stops: z.array(stopSchema).default([]),
});

const updateRouteSchema = z.object({
  fromName: z.string().trim().min(1, 'Enter a starting point.').max(120),
  toName: z.string().trim().min(1, 'Enter a destination point.').max(120),
  fare: z.coerce.number().positive('Enter a fare above 0.'),
});

routesRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const routes = await prisma.route.findMany({
      where: { driverId: req.driverId! },
      include: { stops: true },
      orderBy: { createdAt: 'asc' },
    });
    res.json({ routes: routes.map(serializeRoute) });
  }),
);

routesRouter.get(
  '/history',
  asyncHandler(async (req, res) => {
    const result = await getRoutesHistory({
      driverId: req.driverId!,
      routeId: req.query.routeId ? String(req.query.routeId) : undefined,
      eventType: req.query.eventType ? String(req.query.eventType) : undefined,
      search: req.query.search ? String(req.query.search) : undefined,
      person: req.query.person ? String(req.query.person) : undefined,
      date: req.query.date ? String(req.query.date) : undefined,
      from: req.query.from ? String(req.query.from) : undefined,
      to: req.query.to ? String(req.query.to) : undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : 15,
    });
    res.json(result);
  }),
);

routesRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const input = createRouteSchema.parse(req.body);
    const created = await prisma.route.create({
      data: {
        driverId: req.driverId!,
        fromName: input.fromName,
        toName: input.toName,
        fare: input.fare,
        stops: {
          create: input.stops.map((s, idx) => ({
            name: s.name,
            fare: s.fare,
            sortOrder: idx,
          })),
        },
      },
      include: { stops: true },
    });

    const driver = await prisma.driver.findUnique({ where: { id: req.driverId! } });
    if (driver && !driver.activeRouteId) {
      await prisma.driver.update({
        where: { id: driver.id },
        data: { activeRouteId: created.id },
      });
    }

    recordAuditLog({
      actorType: 'DRIVER',
      actorId: driver?.driverCode ?? req.driverId!,
      action: 'ROUTE_CREATED',
      status: 'SUCCESS',
      targetType: 'ROUTE',
      targetId: created.id,
      previousValues: null,
      newValues: {
        driverId: req.driverId!,
        fromName: created.fromName,
        toName: created.toName,
        fare: Number(created.fare).toFixed(2),
        stopsCount: created.stops.length,
      },
      details: `Created route ${created.fromName} -> ${created.toName} (${Number(created.fare).toFixed(2)} ETB)`,
      req,
    });

    res.status(201).json({ route: serializeRoute(created) });
  }),
);

routesRouter.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const input = updateRouteSchema.parse(req.body);
    const existing = await prisma.route.findFirst({
      where: { id, driverId: req.driverId! },
    });
    if (!existing) {
      throw new HttpError(404, 'Route not found');
    }

    const updated = await prisma.route.update({
      where: { id },
      data: {
        fromName: input.fromName,
        toName: input.toName,
        fare: input.fare,
      },
      include: { stops: true },
    });

    const diff = diffAuditValues(
      {
        fromName: existing.fromName,
        toName: existing.toName,
        fare: Number(existing.fare).toFixed(2),
      },
      {
        fromName: updated.fromName,
        toName: updated.toName,
        fare: Number(updated.fare).toFixed(2),
      },
    );

    if (diff.newValues) {
      recordAuditLog({
        actorType: 'DRIVER',
        actorId: req.driverId!,
        action: 'ROUTE_UPDATED',
        status: 'SUCCESS',
        targetType: 'ROUTE',
        targetId: updated.id,
        previousValues: diff.previousValues,
        newValues: { ...diff.newValues, driverId: req.driverId! },
        details: `Updated route ${updated.fromName} -> ${updated.toName} (${Number(existing.fare).toFixed(2)} -> ${Number(updated.fare).toFixed(2)} ETB)`,
        req,
      });
    }

    res.json({ route: serializeRoute(updated) });
  }),
);

routesRouter.post(
  '/:id/activate',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const existing = await prisma.route.findFirst({
      where: { id, driverId: req.driverId! },
    });
    if (!existing) {
      throw new HttpError(404, 'Route not found');
    }
    const prevDriver = await prisma.driver.findUnique({
      where: { id: req.driverId! },
      select: { activeRouteId: true, driverCode: true },
    });

    const [driver] = await prisma.$transaction([
      prisma.driver.update({
        where: { id: req.driverId! },
        data: { activeRouteId: id },
      }),
      prisma.trip.updateMany({
        where: { driverId: req.driverId!, status: 'ACTIVE' },
        data: { routeId: id },
      }),
    ]);

    recordAuditLog({
      actorType: 'DRIVER',
      actorId: prevDriver?.driverCode ?? req.driverId!,
      action: 'ROUTE_ACTIVATED',
      status: 'SUCCESS',
      targetType: 'ROUTE',
      targetId: id,
      previousValues: { activeRouteId: prevDriver?.activeRouteId ?? null },
      newValues: {
        driverId: req.driverId!,
        activeRouteId: id,
        fromName: existing.fromName,
        toName: existing.toName,
        fare: Number(existing.fare).toFixed(2),
      },
      details: `Activated route ${existing.fromName} -> ${existing.toName}`,
      req,
    });

    res.json({ driver: serializeDriver(driver) });
  }),
);

routesRouter.post(
  '/:id/swap',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const existing = await prisma.route.findFirst({
      where: { id, driverId: req.driverId! },
    });
    if (!existing) {
      throw new HttpError(404, 'Route not found');
    }

    const updated = await prisma.route.update({
      where: { id },
      data: {
        fromName: existing.toName,
        toName: existing.fromName,
      },
      include: { stops: true },
    });

    recordAuditLog({
      actorType: 'DRIVER',
      actorId: req.driverId!,
      action: 'ROUTE_SWAPPED',
      status: 'SUCCESS',
      targetType: 'ROUTE',
      targetId: id,
      previousValues: {
        fromName: existing.fromName,
        toName: existing.toName,
      },
      newValues: {
        driverId: req.driverId!,
        fromName: updated.fromName,
        toName: updated.toName,
      },
      details: `Swapped route ${existing.fromName} -> ${existing.toName} to ${updated.fromName} -> ${updated.toName}`,
      req,
    });

    res.json({ route: serializeRoute(updated) });
  }),
);

routesRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const allRoutes = await prisma.route.findMany({
      where: { driverId: req.driverId! },
      orderBy: { createdAt: 'asc' },
    });

    if (allRoutes.length < 2) {
      throw new HttpError(400, 'Keep at least one route.');
    }

    const target = allRoutes.find((r) => r.id === id);
    if (!target) {
      throw new HttpError(404, 'Route not found');
    }

    await prisma.route.delete({ where: { id } });

    const remaining = allRoutes.filter((r) => r.id !== id);
    const driver = await prisma.driver.findUnique({ where: { id: req.driverId! } });

    let updatedDriver = driver;
    if (driver && driver.activeRouteId === id && remaining.length > 0) {
      updatedDriver = await prisma.driver.update({
        where: { id: driver.id },
        data: { activeRouteId: remaining[0].id },
      });
    }

    recordAuditLog({
      actorType: 'DRIVER',
      actorId: driver?.driverCode ?? req.driverId!,
      action: 'ROUTE_DELETED',
      status: 'SUCCESS',
      targetType: 'ROUTE',
      targetId: id,
      previousValues: {
        driverId: req.driverId!,
        fromName: target.fromName,
        toName: target.toName,
        fare: Number(target.fare).toFixed(2),
      },
      newValues: null,
      details: `Deleted route ${target.fromName} -> ${target.toName} (${Number(target.fare).toFixed(2)} ETB)`,
      req,
    });

    res.json({
      ok: true,
      driver: updatedDriver ? serializeDriver(updatedDriver) : null,
    });
  }),
);
