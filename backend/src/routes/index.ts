import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { addispayRouter } from './addispay.routes';
import { adminRouter } from './admin.routes';
import { adminCampaignsRouter } from './adminCampaigns.routes';
import { authRouter } from './auth.routes';
import { campaignsRouter } from './campaigns.routes';
import { driverRouter } from './driver.routes';
import { passengerRouter } from './passenger.routes';
import { routesRouter } from './routes.routes';
import { tripsRouter } from './trips.routes';
import { walletRouter } from './wallet.routes';

export const apiRouter = Router();

apiRouter.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'tarifpay-backend',
    timestamp: new Date().toISOString(),
  });
});

apiRouter.get('/health/db', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      ok: true,
      database: 'tidb-mysql',
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    res.status(503).json({
      ok: false,
      database: 'tidb-mysql',
      error: error instanceof Error ? error.message : 'Database connection failed',
    });
  }
});

apiRouter.use('/addispay', addispayRouter);
apiRouter.use('/admin/campaigns', adminCampaignsRouter);
apiRouter.use('/admin', adminRouter);
apiRouter.use('/auth', authRouter);
apiRouter.use('/campaigns', campaignsRouter);
apiRouter.use('/driver', driverRouter);
apiRouter.use('/passenger', passengerRouter);
apiRouter.use('/routes', routesRouter);
apiRouter.use('/trips', tripsRouter);
apiRouter.use('/wallet', walletRouter);
