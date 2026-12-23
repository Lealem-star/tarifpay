import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env';
import { errorHandler } from './middleware/error';
import { apiRateLimiter } from './middleware/rateLimit';
import { apiRouter } from './routes';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      hsts: env.NODE_ENV === 'production',
    }),
  );

  const corsOrigins = env.CORS_ORIGIN.split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin:
        corsOrigins.length === 0 || corsOrigins.includes('*')
          ? true
          : corsOrigins,
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    }),
  );

  app.use(express.json({ limit: '64kb' }));

  app.get('/', (_req, res) => {
    res.json({
      name: 'TarifPay API',
      status: 'running',
      apiBase: '/api/v1',
    });
  });

  app.use('/api/v1', apiRateLimiter, apiRouter);
  app.use(errorHandler);

  return app;
}
