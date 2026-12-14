export class HttpError extends Error {
  constructor(status, message, code = 'REQUEST_ERROR') {
    super(message); this.status = status; this.code = code;
  }
}

export function notFound(req, res) {
  res.status(404).json({ success: false, message: `Route not found: ${req.method} ${req.originalUrl}`, error: { code: 'NOT_FOUND' } });
}

export function errorHandler(error, req, res, _next) {
  const status = error.status || (['ValidationError', 'ZodError'].includes(error.name) ? 422 : error.type === 'entity.parse.failed' ? 400 : 500);
  const message = status >= 500 && process.env.NODE_ENV === 'production' ? 'Internal server error' : error.message;
  if (status >= 500) console.error(error);
  res.status(status).json({ success: false, message, error: { code: error.code || (status === 422 ? 'VALIDATION_ERROR' : status === 400 ? 'BAD_REQUEST' : 'INTERNAL_ERROR') } });
}

export const ok = (res, data, message = 'Request completed') => res.json({ success: true, message, data });
