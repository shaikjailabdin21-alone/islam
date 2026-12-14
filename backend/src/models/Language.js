import mongoose from 'mongoose';
import { SUPPORTED_LANGUAGE_CODES, SUPPORTED_LANGUAGES } from '../constants/languages.js';

const languageSchema = new mongoose.Schema({
  code: { type: String, enum: SUPPORTED_LANGUAGE_CODES, unique: true, required: true },
  name: { type: String, required: true },
  englishName: { type: String, required: true },
  direction: { type: String, enum: ['ltr', 'rtl'], required: true },
  enabled: { type: Boolean, default: true },
}, { timestamps: true });

const Language = mongoose.model('Language', languageSchema);

/**
 * Ensures the six supported content and interface languages exist in MongoDB
 * without creating duplicate records.
 */
export async function ensureLanguagesSeeded() {
  if (mongoose.connection.readyState !== 1) return [];
  await Language.bulkWrite(
    SUPPORTED_LANGUAGES.map((lang) => ({
      updateOne: {
        filter: { code: lang.code },
        update: { $set: lang },
        upsert: true,
      },
    })),
    { ordered: true },
  );
  return Language.find({ enabled: true }).lean();
}

export default Language;
