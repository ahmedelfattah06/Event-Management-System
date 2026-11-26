import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import path from 'path';
import { env } from './lib/env';
import { prisma } from './lib/prisma';
import routes from './routes';
import { errorHandler, notFoundHandler } from './middleware/error';

const limiterMessage = (message: string) => ({
  error: { code: 'RATE_LIMITED', message },
});

export function createApp() {
  const app = express();

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: false,
    }),
  );

  const allowedOrigins = new Set([
    env.frontendUrl,
    'http://localhost:5173',
    'http://127.0.0.1:5173',
  ]);
  app.use(
    cors({
      origin(origin, cb) {
        if (!origin || allowedOrigins.has(origin) || env.nodeEnv !== 'production') return cb(null, true);
        cb(new Error('Origin not allowed by CORS'));
      },
      credentials: false,
    }),
  );

  app.use(express.json({ limit: '1mb' }));
  if (!env.isTest) app.use(morgan(env.isProd ? 'combined' : 'dev'));

  app.use(
    '/uploads',
    express.static(path.resolve(__dirname, '../uploads'), {
      maxAge: '7d',
      setHeaders: (res) => res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin'),
    }),
  );

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: env.isProd ? 30 : 2000,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: limiterMessage('Too many attempts. Wait a few minutes and try again.'),
  });

  const checkinLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: env.isProd ? 120 : 2000,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: limiterMessage('Too many scans in a minute. Wait a moment.'),
  });

  app.get('/health', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ status: 'ok', uptime: Math.round(process.uptime()), database: 'up' });
    } catch {
      res.status(503).json({ status: 'degraded', database: 'down' });
    }
  });
  app.get('/api/health', (_req, res) => res.json({ status: 'ok', uptime: Math.round(process.uptime()) }));

  app.use('/api/auth', authLimiter);
  app.use('/api/checkin', checkinLimiter);
  app.use('/api', routes);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
