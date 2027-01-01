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

  const configuredOrigins = env.CORS_ORIGIN.split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  const allowAllOrigins =
    configuredOrigins.length === 0 || configuredOrigins.includes('*');
  const allowedOrigins = Array.from(
    new Set([...configuredOrigins, 'https://tarifpay.vercel.app']),
  );

  app.use(
    cors({
      origin: allowAllOrigins ? true : allowedOrigins,
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key'],
    }),
  );

  // Allow higher payload size only for Operations banner image uploads
  app.use('/api/v1/admin/campaigns/banners', express.json({ limit: '2mb' }));
  app.use(express.json({ limit: '64kb' }));

  app.get('/', (_req, res) => {
    res.json({
      name: 'TarifPay API',
      status: 'running',
      apiBase: '/api/v1',
    });
  });

  app.use('/api/v1', apiRateLimiter, apiRouter);
  app.use('/api/v1', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });
  app.use(errorHandler);

  return app;
}
