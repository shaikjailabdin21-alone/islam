import { Router } from 'express';
import { z } from 'zod';
import fs from 'node:fs/promises';
import path from 'node:path';
import Ayah from '../models/Ayah.js';
import Surah from '../models/Surah.js';
import Juz from '../models/Juz.js';
import Translation from '../models/Translation.js';
import ContentSource from '../models/ContentSource.js';
import { AyahMeaning, WordByWordTranslation, Tafsir, AyahAudio } from '../models/AyahContent.js';
import mongoose from 'mongoose';
import { HttpError, ok } from '../utils/errors.js';

export const languages = [
  { code: 'en', name: 'English', direction: 'ltr' }, { code: 'te', name: 'తెలుగు', direction: 'ltr' },
  { code: 'ta', name: 'தமிழ்', direction: 'ltr' }, { code: 'ml', name: 'മലയാളം', direction: 'ltr' },
  { code: 'hi', name: 'हिन्दी', direction: 'ltr' }, { code: 'ur', name: 'اردو', direction: 'rtl' },
];
export const publicRoutes = Router();

publicRoutes.get('/health', (_req, res) => {
  const database = mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
  ok(res, { status: database === 'connected' ? 'ok' : 'degraded', database });
});
publicRoutes.get('/languages', (_req, res) => ok(res, languages));
publicRoutes.get('/surahs', async (_req, res, next) => {
  try { ok(res, await Surah.find().sort({ number: 1 }).lean()); } catch (e) { next(e); }
});
publicRoutes.get('/surahs/:number', async (req, res, next) => {
  try {
    const number = z.coerce.number().int().min(1).max(114).parse(req.params.number);
    const surah = await Surah.findOne({ number }).lean();
    if (!surah) throw new HttpError(404, 'Surah data is not available', 'CONTENT_UNAVAILABLE');
    ok(res, surah);
  } catch (e) { next(e); }
});
publicRoutes.get('/surahs/:number/ayahs', async (req, res, next) => {
  try {
    const number = z.coerce.number().int().min(1).max(114).parse(req.params.number);
    const language = z.enum(['en', 'te', 'ta', 'ml', 'hi', 'ur']).parse(req.query.lang || 'en');
    const surah = await Surah.findOne({ number }).select('number ayahCount').lean();
    if (!surah) throw new HttpError(404, 'Surah data is not available', 'CONTENT_UNAVAILABLE');
    const ayahs = await Ayah.find({ surahNumber: number }).sort({ ayahNumber: 1 }).select('stableId surahNumber ayahNumber arabicText juzNumbers').lean();
    if (ayahs.length !== surah.ayahCount) throw new HttpError(503, `Verified Ayah text is incomplete for Surah ${number}.`, 'CONTENT_INCOMPLETE');
    const translations = await Translation.find({ ayahId: { $in: ayahs.map((ayah) => ayah._id) }, language, status: 'published' }).populate('sourceId').lean();
    const byAyah = new Map(translations.map((translation) => [String(translation.ayahId), translation]));
    ok(res, ayahs.map(({ _id, ...ayah }) => {
      const translation = byAyah.get(String(_id));
      return { ...ayah, translation: translation ? { text: translation.text, language: translation.language, source: translation.sourceId ? { name: translation.sourceId.name, sourceUrl: translation.sourceId.sourceUrl, license: translation.sourceId.license } : null } : null };
    }));
  } catch (e) { next(e); }
});
publicRoutes.get('/juz', async (_req, res, next) => {
  try {
    const juz = await Juz.find({}, { ayahs: 0 }).sort({ number: 1 }).lean();
    ok(res, juz);
  } catch (e) { next(e); }
});
publicRoutes.get('/juz/:number', async (req, res, next) => {
  try {
    const number = z.coerce.number().int().min(1).max(30).parse(req.params.number);
    const language = z.enum(['en', 'te', 'ta', 'ml', 'hi', 'ur']).parse(req.query.lang || 'en');
    const juz = await Juz.findOne({ number }).populate({ path: 'ayahs', select: 'stableId surahNumber ayahNumber arabicText juzNumbers', options: { sort: { surahNumber: 1, ayahNumber: 1 } } }).lean();
    if (!juz) throw new HttpError(404, 'Juz data is not available. Import the verified Quran XML first.', 'CONTENT_UNAVAILABLE');
    const ayahs = juz.ayahs || [];
    const translations = await Translation.find({ ayahId: { $in: ayahs.map((ayah) => ayah._id) }, language, status: 'published' }).populate('sourceId').lean();
    const byAyah = new Map(translations.map((translation) => [String(translation.ayahId), translation]));
    ok(res, { ...juz, ayahs: ayahs.map((ayah) => { const translation = byAyah.get(String(ayah._id)); return { ...ayah, translation: translation ? { text: translation.text, language: translation.language, source: translation.sourceId ? { name: translation.sourceId.name, sourceUrl: translation.sourceId.sourceUrl, license: translation.sourceId.license } : null } : null }; }) });
  } catch (e) { next(e); }
});
publicRoutes.get('/ayah/:surahNumber/:ayahNumber', async (req, res, next) => {
  try {
    const params = z.object({ surahNumber: z.coerce.number().int().min(1).max(114), ayahNumber: z.coerce.number().int().min(1) }).parse(req.params);
    const ayah = await Ayah.findOne({ surahNumber: params.surahNumber, ayahNumber: params.ayahNumber }).lean();
    if (!ayah) throw new HttpError(404, 'Ayah data is not available', 'CONTENT_UNAVAILABLE');
    ok(res, ayah);
  } catch (e) { next(e); }
});
publicRoutes.get('/translations/coverage', async (_req, res, next) => {
  try {
    const coverage = await Promise.all(languages.map(async (language) => ({ ...language, publishedAyahs: await Translation.countDocuments({ status: 'published', language: language.code }) })));
    ok(res, coverage);
  } catch (e) { next(e); }
});
publicRoutes.get('/translations/:ayahId', async (req, res, next) => {
  try {
    const lang = z.enum(['en', 'te', 'ta', 'ml', 'hi', 'ur']).parse(req.query.lang || 'en');
    const { ayahId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(ayahId)) throw new HttpError(400, 'A valid Ayah ID is required.', 'INVALID_AYAH_ID');
    const ayah = await Ayah.findById(ayahId).select('_id').lean();
    if (!ayah) throw new HttpError(404, 'Ayah data is not available.', 'CONTENT_UNAVAILABLE');
    const translation = await Translation.findOne({ ayahId: ayah._id, language: lang, status: 'published' }).populate('sourceId').lean();
    if (!translation) throw new HttpError(404, `No published ${lang} translation is available for this Ayah.`, 'TRANSLATION_UNAVAILABLE');
    ok(res, translation);
  } catch (e) { next(e); }
});
// Explicit content endpoints share the existing Ayah identity and provenance catalog.
// Empty collections return an empty list so clients can show accurate availability.
for (const [route, model] of [['meanings', AyahMeaning], ['word-by-word', WordByWordTranslation], ['tafsir', Tafsir], ['context', Tafsir], ['audio', AyahAudio], ['translation-audio', AyahAudio]]) {
  publicRoutes.get(`/${route}/:surahNumber/:ayahNumber`, async (req, res, next) => {
    try {
      const ref = z.object({ surahNumber: z.coerce.number().int().min(1).max(114), ayahNumber: z.coerce.number().int().min(1) }).parse(req.params);
      const lang = z.enum(['en', 'te', 'ta', 'ml', 'hi', 'ur']).parse(req.query.lang || 'en');
      const ayah = await Ayah.findOne(ref).select('_id stableId surahNumber ayahNumber').lean();
      if (!ayah) throw new HttpError(404, 'Ayah data is not available', 'CONTENT_UNAVAILABLE');
      const criteria = { ayahId: ayah._id, language: lang, status: 'published' };
      if (route === 'context') criteria.context = { $exists: true, $ne: '' };
      if (route === 'audio') criteria.audioLanguage = 'ar';
      if (route === 'translation-audio') criteria.audioLanguage = lang;
      const items = await model.find(criteria).populate('sourceId').lean();
      ok(res, { ayah: { stableId: ayah.stableId, surahNumber: ayah.surahNumber, ayahNumber: ayah.ayahNumber }, language: lang, items: items.map(({ _id, ayahId, sourceId, ...item }) => ({ ...item, source: sourceId ? { name: sourceId.name, sourceUrl: sourceId.sourceUrl, license: sourceId.license } : null })) });
    } catch (e) { next(e); }
  });
}
// Explanation is a user-facing alias for verified Tafsir records. The `/api`
// prefix is supplied once by app.js when mounting publicRoutes.
publicRoutes.get('/explanations/ayah/:surahId/:ayahNumber', async (req, res, next) => {
  try {
    const ref = z.object({ surahId: z.coerce.number().int().min(1).max(114), ayahNumber: z.coerce.number().int().min(1) }).parse(req.params);
    const lang = z.enum(['en', 'te', 'ta', 'ml', 'hi', 'ur']).parse(req.query.lang || 'en');
    const ayah = await Ayah.findOne({ surahNumber: ref.surahId, ayahNumber: ref.ayahNumber }).select('_id stableId surahNumber ayahNumber').lean();
    if (!ayah) throw new HttpError(404, 'Ayah data is not available.', 'CONTENT_UNAVAILABLE');
    const items = await Tafsir.find({ ayahId: ayah._id, language: lang, status: 'published' }).populate('sourceId').lean();
    ok(res, {
      ayah: { stableId: ayah.stableId, surahNumber: ayah.surahNumber, ayahNumber: ayah.ayahNumber },
      language: lang,
      items: items.map(({ _id, ayahId, sourceId, ...item }) => ({ ...item, source: sourceId ? { name: sourceId.name, sourceUrl: sourceId.sourceUrl, license: sourceId.license } : null })),
    });
  } catch (error) {
    if (error.name === 'ZodError') return next(new HttpError(400, 'Surah ID and Ayah number must be valid Quran references.', 'INVALID_AYAH_REFERENCE'));
    next(error);
  }
});
publicRoutes.get('/content/availability', async (_req, res, next) => {
  try {
    const sources = await ContentSource.find({}).select('name language license verifiedAt').lean();
    const translations = await Promise.all(languages.map(async ({ code }) => ({ language: code, publishedAyahs: await Translation.countDocuments({ status: 'published', language: code }) })));
    ok(res, { languages: translations, sources });
  } catch (e) { next(e); }
});

export async function loadJsonDataset(filePath) {
  const resolved = path.resolve(filePath);
  return JSON.parse(await fs.readFile(resolved, 'utf8'));
}
