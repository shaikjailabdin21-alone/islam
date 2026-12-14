import mongoose from 'mongoose';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/languages.js';

const userSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['user', 'admin', 'reviewer'], default: 'user' },
  preferredLanguage: { type: String, enum: SUPPORTED_LANGUAGE_CODES, default: 'en' },
  preferredContentLanguage: { type: String, enum: SUPPORTED_LANGUAGE_CODES, default: 'en' },
}, { timestamps: true });

export default mongoose.model('User', userSchema);
