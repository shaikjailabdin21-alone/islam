import mongoose from 'mongoose';

// Reusable, provenance-bearing records. These collections contain only reviewed source material.
const source = { type: mongoose.Schema.Types.ObjectId, ref: 'ContentSource' };
const base = { ayahId: { type: mongoose.Schema.Types.ObjectId, ref: 'Ayah', required: true, index: true }, language: { type: String, enum: ['en','te','ta','ml','hi','ur'], required: true }, text: { type: String, required: true }, sourceId: source, generationMethod: { type: String, enum: ['human','ai'] }, provider: String, model: String, status: { type: String, enum: ['pending_review','published','rejected','generated_draft'], default: 'pending_review', index: true } };
function make(name, extra = {}) { const schema = new mongoose.Schema({ ...base, ...extra }, { timestamps: true }); schema.index({ ayahId: 1, language: 1, status: 1 }); return mongoose.model(name, schema); }
export const AyahMeaning = make('AyahMeaning');
export const Tafsir = make('Tafsir', { author: String, book: String, context: String });
export const WordByWordTranslation = make('WordByWordTranslation', { words: [{ arabic: { type: String, required: true }, meaning: { type: String, required: true }, position: { type: Number, required: true, min: 1 } }] });
export const AyahAudio = make('AyahAudio', { url: { type: String, required: true }, reciter: String, audioLanguage: { type: String, enum: ['ar','en','te','ta','ml','hi','ur'], default: 'ar' }, license: String });
