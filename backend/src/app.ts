import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env';
import { errorHandler } from './middleware/error';
import { apiRouter } from './routes';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN === '*' ? true : env.CORS_ORIGIN.split(',').map((o) => o.trim()),
    }),
  );
  app.use(express.json());

  app.get('/', (_req, res) => {
    res.json({
      name: 'Lekfel Driver API',
      status: 'running',
      apiBase: '/api/v1',
    });
  });

  app.use('/api/v1', apiRouter);
  app.use(errorHandler);

  return app;
}
