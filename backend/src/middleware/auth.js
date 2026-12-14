import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { HttpError } from '../utils/errors.js';

export async function requireUser(req, _res, next) {
  try {
    const token = req.cookies?.qv_session || req.get('authorization')?.replace(/^Bearer\s+/i, '');
    if (!token) throw new HttpError(401, 'Please sign in to continue.', 'UNAUTHENTICATED');
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = await User.findById(payload.sub);
    if (!req.user) throw new HttpError(401, 'Session is no longer valid.', 'UNAUTHENTICATED');
    next();
  } catch (error) { next(error instanceof jwt.JsonWebTokenError ? new HttpError(401, 'Session is invalid or expired.', 'UNAUTHENTICATED') : error); }
}

export function requireRole(...roles) {
  return (req, _res, next) => req.user && roles.includes(req.user.role)
    ? next() : next(new HttpError(403, 'You do not have permission to perform this action.', 'FORBIDDEN'));
}
