import cors from 'cors';

const NETLIFY_ORIGIN_PATTERN = /^https:\/\/[a-z0-9-]+(?:--[a-z0-9-]+)?\.netlify\.app$/i;

export function getAllowedOrigins() {
  const configured = [process.env.CLIENT_URL, process.env.FRONTEND_URL, process.env.NETLIFY_URL]
    .filter(Boolean)
    .join(',');
  return (configured || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim().replace(/\/$/, ''))
    .filter(Boolean);
}

export const allowedOrigins = getAllowedOrigins();

export function isOriginAllowed(origin) {
  if (!origin) return true;
  const normalized = origin.trim().replace(/\/$/, '');
  return getAllowedOrigins().includes(normalized) || NETLIFY_ORIGIN_PATTERN.test(normalized);
}

export const corsOptions = {
  origin(origin, callback) {
    if (isOriginAllowed(origin)) return callback(null, true);
    const error = new Error(`CORS blocked origin: ${origin}`);
    error.status = 403;
    error.code = 'CORS_ORIGIN_DENIED';
    return callback(error);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  optionsSuccessStatus: 204,
};

export default cors(corsOptions);
