import mongoose from 'mongoose';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/languages.js';
import { syncAyahAndLanguageRefs } from './contentHooks.js';
export { default as Translation } from './Translation.js';
export { default as TranslationSource } from './TranslationSource.js';

// Reusable, provenance-bearing records. These collections contain only reviewed source material.
const source = { type: mongoose.Schema.Types.ObjectId, ref: 'ContentSource' };
const base = {
  ayahId: { type: mongoose.Schema.Types.ObjectId, ref: 'Ayah', required: true, index: true },
  surahNumber: { type: Number, min: 1, max: 114, index: true },
  ayahNumber: { type: Number, min: 1 },
  languageId: { type: mongoose.Schema.Types.ObjectId, ref: 'Language' },
  language: { type: String, enum: SUPPORTED_LANGUAGE_CODES, required: true },
  text: { type: String, required: true },
  sourceId: source,
  generationMethod: { type: String, enum: ['human', 'ai'] },
  provider: String,
  model: String,
  status: {
    type: String,
    enum: ['pending_review', 'published', 'rejected', 'generated_draft'],
    default: 'pending_review',
    index: true,
  },
};

function make(name, extra = {}, uniqueFields = { ayahId: 1, language: 1, sourceId: 1 }) {
  const schema = new mongoose.Schema({ ...base, ...extra }, { timestamps: true });
  schema.pre('validate', async function syncRefs() {
    await syncAyahAndLanguageRefs(this);
  });
  schema.index({ ayahId: 1, language: 1, status: 1 });
  schema.index(uniqueFields, {
    unique: true,
    partialFilterExpression: { sourceId: { $type: 'objectId' } },
  });
  return mongoose.model(name, schema);
}

export const AyahMeaning = make('AyahMeaning');
export const Tafsir = make('Tafsir', { author: String, book: String, context: String });
export const WordByWordTranslation = make('WordByWordTranslation', {
  words: [{
    arabic: { type: String, required: true },
    meaning: { type: String, required: true },
    position: { type: Number, required: true, min: 1 },
  }],
});
export const AyahAudio = make(
  'AyahAudio',
  {
    url: { type: String, required: true },
    reciter: String,
    audioLanguage: { type: String, enum: ['ar', ...SUPPORTED_LANGUAGE_CODES], default: 'ar' },
    license: String,
  },
  { ayahId: 1, language: 1, audioLanguage: 1, sourceId: 1 },
);
