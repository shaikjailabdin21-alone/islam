import mongoose from 'mongoose';
import { ok } from './errors.js';

export function healthHandler(_req, res) {
  const database = mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
  return ok(res, { status: database === 'connected' ? 'ok' : 'degraded', database });
}
