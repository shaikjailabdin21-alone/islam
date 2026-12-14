import mongoose from 'mongoose';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/languages.js';
import { syncAyahAndLanguageRefs } from './contentHooks.js';

const translationSchema = new mongoose.Schema({
  ayahId: { type: mongoose.Schema.Types.ObjectId, ref: 'Ayah', required: true, index: true },
  surahNumber: { type: Number, min: 1, max: 114, index: true },
  ayahNumber: { type: Number, min: 1 },
  languageId: { type: mongoose.Schema.Types.ObjectId, ref: 'Language' },
  language: { type: String, enum: SUPPORTED_LANGUAGE_CODES, required: true },
  contentVersion: { type: String, required: true, default: '1' },
  text: { type: String, required: true },
  translator: { type: String, trim: true },
  source: { type: String, trim: true },
  sourceId: { type: mongoose.Schema.Types.ObjectId, ref: 'ContentSource' },
  generationMethod: { type: String, enum: ['human', 'ai'], required: true },
  status: {
    type: String,
    enum: ['pending', 'generating', 'generated_draft', 'pending_review', 'rejected', 'approved', 'published'],
    required: true,
  },
  provider: String,
  model: String,
  promptVersion: String,
  reviewer: String,
  approvedAt: Date,
  publishedAt: Date,
}, { timestamps: true });

translationSchema.pre('validate', async function syncRefs() {
  await syncAyahAndLanguageRefs(this);
});

translationSchema.index(
  { ayahId: 1, language: 1, sourceId: 1, contentVersion: 1 },
  { unique: true, name: 'ayah_language_source_version_unique' },
);
translationSchema.index(
  { surahNumber: 1, ayahNumber: 1, language: 1, sourceId: 1 },
  {
    unique: true,
    name: 'surah_ayah_language_source_unique',
    partialFilterExpression: {
      surahNumber: { $exists: true },
      ayahNumber: { $exists: true },
      sourceId: { $type: 'objectId' },
    },
  },
);
translationSchema.index({ language: 1, status: 1, surahNumber: 1, ayahNumber: 1 });

export default mongoose.model('Translation', translationSchema);
