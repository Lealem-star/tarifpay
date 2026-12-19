import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth';
import { asyncHandler, HttpError } from '../middleware/error';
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

    res.json({
      ok: true,
      driver: updatedDriver ? serializeDriver(updatedDriver) : null,
    });
  }),
);
