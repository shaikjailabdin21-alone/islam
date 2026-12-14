import mongoose from 'mongoose';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/languages.js';

const contentSourceSchema = new mongoose.Schema({
  name: { type: String, required: true },
  translator: { type: String, trim: true },
  sourceUrl: { type: String, required: true },
  version: { type: String, required: true },
  language: { type: String, enum: ['ar', ...SUPPORTED_LANGUAGE_CODES], required: true },
  license: { type: String, required: true },
  permissionEvidence: String,
  retrievedAt: { type: Date, required: true },
  verifiedBy: String,
  verifiedAt: Date,
}, { timestamps: true });

contentSourceSchema.index(
  { name: 1, language: 1, version: 1 },
  { unique: true, name: 'source_name_language_version_unique' },
);

export default mongoose.model('ContentSource', contentSourceSchema);
