import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import User from '../models/User.js';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/languages.js';
import { HttpError, ok } from '../utils/errors.js';
import { requireUser } from '../middleware/auth.js';

const router = Router();
const credentials = z.object({ email: z.string().email().max(254).transform((v) => v.toLowerCase()), password: z.string().min(10).max(128) });
const isProduction = process.env.NODE_ENV === 'production';
const cookieOptions = () => {
  const secure = process.env.COOKIE_SECURE != null ? process.env.COOKIE_SECURE === 'true' : isProduction;
  const sameSite = process.env.COOKIE_SAME_SITE || (isProduction ? 'none' : 'lax');
  return { httpOnly: true, secure, sameSite, path: '/', maxAge: 7 * 24 * 60 * 60 * 1000 };
};
function setSession(res, user) {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) throw new HttpError(500, 'Authentication is not configured.', 'AUTH_NOT_CONFIGURED');
  const token = jwt.sign({}, process.env.JWT_SECRET, { subject: user.id, expiresIn: process.env.JWT_EXPIRES_IN || '7d' });
  res.cookie('qv_session', token, cookieOptions());
}
const safeUser = (user) => ({ id: user.id, email: user.email, role: user.role, preferredLanguage: user.preferredLanguage, preferredContentLanguage: user.preferredContentLanguage || 'en' });

router.post('/register', async (req, res, next) => {
  try {
    const { email, password } = credentials.parse(req.body);
    if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) throw new HttpError(500, 'Authentication is not configured.', 'AUTH_NOT_CONFIGURED');
    if (await User.exists({ email })) throw new HttpError(409, 'An account with this email already exists.', 'ACCOUNT_EXISTS');
    const user = await User.create({ email, passwordHash: await bcrypt.hash(password, 12) });
    setSession(res, user); ok(res, safeUser(user), 'Account created');
  } catch (e) { next(e); }
});
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = credentials.parse(req.body);
    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) throw new HttpError(401, 'Email or password is incorrect.', 'INVALID_CREDENTIALS');
    setSession(res, user); ok(res, safeUser(user), 'Signed in');
  } catch (e) { next(e); }
});
router.post('/logout', (_req, res) => { res.clearCookie('qv_session', { ...cookieOptions(), maxAge: undefined }); ok(res, null, 'Signed out'); });
router.get('/me', requireUser, (req, res) => ok(res, safeUser(req.user)));
router.patch('/preferences', requireUser, async (req, res, next) => {
  try {
    const preferences = z.object({
      preferredLanguage: z.enum(SUPPORTED_LANGUAGE_CODES).optional(),
      preferredContentLanguage: z.enum(SUPPORTED_LANGUAGE_CODES).optional(),
    }).refine((value) => Object.keys(value).length > 0, 'Provide at least one language preference').parse(req.body);
    Object.assign(req.user, preferences);
    await req.user.save();
    ok(res, safeUser(req.user), 'Preferences updated');
  } catch (e) { next(e); }
});
export default router;
