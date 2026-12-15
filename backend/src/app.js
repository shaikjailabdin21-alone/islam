import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';
import corsMiddleware from './config/cors.js';
import { publicRoutes } from './routes/publicRoutes.js';
import authRoutes from './routes/authRoutes.js';
import { errorHandler, notFound } from './utils/errors.js';
import { healthHandler } from './utils/health.js';
import mongoose from 'mongoose';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(corsMiddleware);
app.options('*', corsMiddleware);
app.get('/', (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'QuranVerse API is running successfully!',
    status: 'OK',
  });
});
app.get('/health', healthHandler);
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use((req, _res, next) => { req.requestStartedAt = Date.now(); next(); });
app.use(rateLimit({
  windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: 'draft-7', legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({ success: false, message: 'Too many requests. Please try again later.', error: { code: 'RATE_LIMITED' } }),
}));
app.use('/api', (req, res, next) => {
  if (req.path === '/health' || req.path === '/languages') return next();
  if (mongoose.connection.readyState === 1) return next();
  // Let unknown paths reach the JSON 404 handler even while MongoDB is down.
  // Known API families still report the degraded database state.
  const knownApiPath = /^\/(?:surahs|juz|ayah|ayahs|translations|meanings|word-by-word|tafsir|explanations|context|audio|translation-audio|content)(?:\/|$)/.test(req.path);
  if (!knownApiPath) return next();
  return res.status(503).json({
    success: false,
    message: 'Database is unavailable. Start MongoDB or configure MONGODB_URI.',
    error: { code: 'DATABASE_UNAVAILABLE' },
  });
});
app.use('/api/auth', authRoutes);
app.use('/api', publicRoutes);
app.use(notFound);
app.use(errorHandler);

export default app;
