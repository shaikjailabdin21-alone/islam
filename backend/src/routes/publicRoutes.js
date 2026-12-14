import { Router } from 'express';
import { z } from 'zod';
import fs from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import Ayah from '../models/Ayah.js';
import Surah from '../models/Surah.js';
import Juz from '../models/Juz.js';
import Language from '../models/Language.js';
import Translation from '../models/Translation.js';
import ContentSource from '../models/ContentSource.js';
import { AyahMeaning, WordByWordTranslation, Tafsir, AyahAudio } from '../models/AyahContent.js';
import { SUPPORTED_LANGUAGE_CODES, SUPPORTED_LANGUAGES } from '../constants/languages.js';
import {
  attachTranslationsToAyahs,
  findPublishedTranslationForAyah,
  formatTranslation,
  getRequestedLanguage,
  searchAyahsAndTranslations,
} from '../services/translationService.js';
import { HttpError, ok } from '../utils/errors.js';

export const languages = SUPPORTED_LANGUAGES.map(({ code, name, direction }) => ({ code, name, direction }));
export const publicRoutes = Router();

publicRoutes.get('/health', (_req, res) => {
  const database = mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
  ok(res, { status: database === 'connected' ? 'ok' : 'degraded', database });
});

publicRoutes.get('/languages', async (_req, res, next) => {
  try {
    if (mongoose.connection.readyState === 1) {
      const stored = await Language.find({ enabled: true }).select('code name englishName direction enabled').lean();
      if (stored.length > 0) {
        const order = new Map(SUPPORTED_LANGUAGE_CODES.map((code, index) => [code, index]));
        stored.sort((a, b) => (order.get(a.code) ?? 99) - (order.get(b.code) ?? 99));
        return ok(res, stored);
      }
    }
    return ok(res, SUPPORTED_LANGUAGES);
  } catch (e) {
    next(e);
  }
});

publicRoutes.get('/surahs', async (_req, res, next) => {
  try {
    ok(res, await Surah.find().sort({ number: 1 }).lean());
  } catch (e) {
    next(e);
  }
});

publicRoutes.get('/surahs/:number', async (req, res, next) => {
  try {
    const number = z.coerce.number().int().min(1).max(114).parse(req.params.number);
    const surah = await Surah.findOne({ number }).lean();
    if (!surah) throw new HttpError(404, 'Surah data is not available', 'CONTENT_UNAVAILABLE');
    ok(res, surah);
  } catch (e) {
    next(e);
  }
});

publicRoutes.get('/surahs/:number/ayahs', async (req, res, next) => {
  try {
    const number = z.coerce.number().int().min(1).max(114).parse(req.params.number);
    const language = getRequestedLanguage(req);
    const surah = await Surah.findOne({ number }).select('number ayahCount').lean();
    if (!surah) throw new HttpError(404, 'Surah data is not available', 'CONTENT_UNAVAILABLE');
    const ayahs = await Ayah.find({ surahNumber: number })
      .sort({ ayahNumber: 1 })
      .select('_id stableId surahNumber ayahNumber arabicText juzNumbers')
      .lean();
    if (ayahs.length !== surah.ayahCount) {
      throw new HttpError(503, `Verified Ayah text is incomplete for Surah ${number}.`, 'CONTENT_INCOMPLETE');
    }
    ok(res, await attachTranslationsToAyahs(ayahs, language));
  } catch (e) {
    next(e);
  }
});

publicRoutes.get('/juz', async (_req, res, next) => {
  try {
    const juz = await Juz.find({}, { ayahs: 0 }).sort({ number: 1 }).lean();
    ok(res, juz);
  } catch (e) {
    next(e);
  }
});

publicRoutes.get('/juz/:number', async (req, res, next) => {
  try {
    const number = z.coerce.number().int().min(1).max(30).parse(req.params.number);
    const language = getRequestedLanguage(req);
    const juz = await Juz.findOne({ number })
      .populate({
        path: 'ayahs',
        select: '_id stableId surahNumber ayahNumber arabicText juzNumbers',
        options: { sort: { surahNumber: 1, ayahNumber: 1 } },
      })
      .lean();
    if (!juz) throw new HttpError(404, 'Juz data is not available. Import the verified Quran XML first.', 'CONTENT_UNAVAILABLE');
    const seen = new Set();
    const ayahs = (juz.ayahs || []).filter((ayah) => {
      const key = ayah?.stableId || String(ayah?._id);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    ok(res, { ...juz, ayahs: await attachTranslationsToAyahs(ayahs, language) });
  } catch (e) {
    next(e);
  }
});

publicRoutes.get('/ayahs/search', async (req, res, next) => {
  try {
    const query = String(req.query.q || '').trim();
    const language = getRequestedLanguage(req);
    const limit = z.coerce.number().int().min(1).max(100).catch(30).parse(req.query.limit || 30);
    if (!query) {
      return ok(res, { query: '', language, surahs: [], ayahs: [] });
    }
    ok(res, await searchAyahsAndTranslations({ query, language, limit }));
  } catch (e) {
    next(e);
  }
});

publicRoutes.get('/ayahs/by-references', async (req, res, next) => {
  try {
    const language = getRequestedLanguage(req);
    const rawRefs = String(req.query.refs || '').trim();
    if (!rawRefs) return ok(res, []);
    const refs = [...new Set(rawRefs.split(',').map((item) => item.trim()).filter(Boolean))].slice(0, 100);
    for (const ref of refs) {
      if (!/^[1-9]\d{0,2}:[1-9]\d{0,2}$/.test(ref)) {
        throw new HttpError(400, `Invalid Ayah reference: ${ref}. Use Surah:Ayah format such as 2:255.`, 'INVALID_AYAH_REFERENCE');
      }
    }
    const ayahs = await Ayah.find({ stableId: { $in: refs } })
      .select('_id stableId surahNumber ayahNumber arabicText juzNumbers')
      .lean();
    const withTranslations = await attachTranslationsToAyahs(ayahs, language);
    const surahNumbers = [...new Set(withTranslations.map((a) => a.surahNumber))];
    const surahs = surahNumbers.length
      ? await Surah.find({ number: { $in: surahNumbers } }).select('number arabicName transliteration').lean()
      : [];
    const surahMap = new Map(surahs.map((s) => [s.number, s]));
    const byStableId = new Map(withTranslations.map((a) => [a.stableId, { ...a, surah: surahMap.get(a.surahNumber) || null }]));
    ok(res, refs.map((ref) => byStableId.get(ref)).filter(Boolean));
  } catch (e) {
    next(e);
  }
});

publicRoutes.get('/ayah/:surahNumber/:ayahNumber', async (req, res, next) => {
  try {
    const params = z.object({
      surahNumber: z.coerce.number().int().min(1).max(114),
      ayahNumber: z.coerce.number().int().min(1),
    }).parse(req.params);
    const language = getRequestedLanguage(req);
    const ayah = await Ayah.findOne({ surahNumber: params.surahNumber, ayahNumber: params.ayahNumber }).lean();
    if (!ayah) throw new HttpError(404, 'Ayah data is not available', 'CONTENT_UNAVAILABLE');
    const translation = await findPublishedTranslationForAyah(ayah, language);
    ok(res, { ...ayah, translationLanguage: language, translation: formatTranslation(translation) });
  } catch (e) {
    next(e);
  }
});

publicRoutes.get('/translations/coverage', async (_req, res, next) => {
  try {
    const activeLanguages = mongoose.connection.readyState === 1
      ? await Language.find({ enabled: true }).select('code name englishName direction').lean()
      : [];
    const catalog = activeLanguages.length ? activeLanguages : SUPPORTED_LANGUAGES;
    const coverage = await Promise.all(catalog.map(async (language) => ({
      ...language,
      publishedAyahs: await Translation.countDocuments({ status: 'published', language: language.code }),
      totalAyahs: 6236,
    })));
    ok(res, coverage);
  } catch (e) {
    next(e);
  }
});

publicRoutes.get('/translations/surah/:surahNumber', async (req, res, next) => {
  try {
    const number = z.coerce.number().int().min(1).max(114).parse(req.params.surahNumber);
    const language = getRequestedLanguage(req);
    const surah = await Surah.findOne({ number }).lean();
    if (!surah) throw new HttpError(404, 'Surah data is not available', 'CONTENT_UNAVAILABLE');
    const ayahs = await Ayah.find({ surahNumber: number })
      .sort({ ayahNumber: 1 })
      .select('_id stableId surahNumber ayahNumber arabicText juzNumbers')
      .lean();
    ok(res, {
      surah,
      language,
      ayahs: await attachTranslationsToAyahs(ayahs, language),
    });
  } catch (e) {
    next(e);
  }
});

publicRoutes.get('/translations/ayah/:surahNumber/:ayahNumber', async (req, res, next) => {
  try {
    const ref = z.object({
      surahNumber: z.coerce.number().int().min(1).max(114),
      ayahNumber: z.coerce.number().int().min(1),
    }).parse(req.params);
    const language = getRequestedLanguage(req);
    const ayah = await Ayah.findOne(ref)
      .select('_id stableId surahNumber ayahNumber arabicText juzNumbers')
      .lean();
    if (!ayah) throw new HttpError(404, 'Ayah data is not available.', 'CONTENT_UNAVAILABLE');
    const translationDoc = await findPublishedTranslationForAyah(ayah, language);
    const translation = formatTranslation(translationDoc);
    ok(res, {
      ayah,
      language,
      available: Boolean(translation),
      translation,
      message: translation ? null : `No published ${language} translation is available for this Ayah.`,
    });
  } catch (e) {
    next(e);
  }
});

publicRoutes.get('/translations/:surah/:ayah', async (req, res, next) => {
  try {
    const ref = z.object({
      surah: z.coerce.number().int().min(1).max(114),
      ayah: z.coerce.number().int().min(1),
    }).parse(req.params);
    const language = getRequestedLanguage(req);
    const ayahDoc = await Ayah.findOne({ surahNumber: ref.surah, ayahNumber: ref.ayah })
      .select('_id stableId surahNumber ayahNumber arabicText juzNumbers')
      .lean();
    if (!ayahDoc) throw new HttpError(404, 'Ayah data is not available.', 'CONTENT_UNAVAILABLE');
    const translationDoc = await findPublishedTranslationForAyah(ayahDoc, language);
    const formatted = formatTranslation(translationDoc);
    if (!formatted) {
      throw new HttpError(
        404,
        `No published ${language} translation is available for Surah ${ref.surah}, Ayah ${ref.ayah}.`,
        'TRANSLATION_UNAVAILABLE',
      );
    }
    ok(res, {
      _id: translationDoc._id,
      ayahId: ayahDoc._id,
      stableId: ayahDoc.stableId,
      surahNumber: ayahDoc.surahNumber,
      ayahNumber: ayahDoc.ayahNumber,
      arabicText: ayahDoc.arabicText,
      language,
      text: formatted.text,
      translator: formatted.translator,
      source: formatted.source,
      available: true,
      translation: formatted,
    });
  } catch (e) {
    next(e);
  }
});

publicRoutes.get('/translations/:ayahId', async (req, res, next) => {
  try {
    const lang = getRequestedLanguage(req);
    const { ayahId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(ayahId)) {
      throw new HttpError(400, 'A valid Ayah ID is required.', 'INVALID_AYAH_ID');
    }
    const ayah = await Ayah.findById(ayahId).select('_id surahNumber ayahNumber stableId').lean();
    if (!ayah) throw new HttpError(404, 'Ayah data is not available.', 'CONTENT_UNAVAILABLE');
    const translation = await findPublishedTranslationForAyah(ayah, lang);
    if (!translation) {
      throw new HttpError(404, `No published ${lang} translation is available for this Ayah.`, 'TRANSLATION_UNAVAILABLE');
    }
    ok(res, translation);
  } catch (e) {
    next(e);
  }
});

// Explicit content endpoints share the existing Ayah identity and provenance catalog.
// Empty collections return an empty list so clients can show accurate availability.
for (const [route, model] of [
  ['meanings', AyahMeaning],
  ['word-by-word', WordByWordTranslation],
  ['tafsir', Tafsir],
  ['context', Tafsir],
  ['audio', AyahAudio],
  ['translation-audio', AyahAudio],
]) {
  publicRoutes.get(`/${route}/:surahNumber/:ayahNumber`, async (req, res, next) => {
    try {
      const ref = z.object({
        surahNumber: z.coerce.number().int().min(1).max(114),
        ayahNumber: z.coerce.number().int().min(1),
      }).parse(req.params);
      const lang = getRequestedLanguage(req);
      const ayah = await Ayah.findOne(ref).select('_id stableId surahNumber ayahNumber').lean();
      if (!ayah) throw new HttpError(404, 'Ayah data is not available', 'CONTENT_UNAVAILABLE');
      const criteria = { ayahId: ayah._id, language: lang, status: 'published' };
      if (route === 'context') criteria.context = { $exists: true, $ne: '' };
      if (route === 'audio') criteria.audioLanguage = 'ar';
      if (route === 'translation-audio') criteria.audioLanguage = lang;
      const items = await model.find(criteria).populate('sourceId').lean();
      ok(res, {
        ayah: { stableId: ayah.stableId, surahNumber: ayah.surahNumber, ayahNumber: ayah.ayahNumber },
        language: lang,
        items: items.map(({ _id, ayahId, sourceId, ...item }) => ({
          ...item,
          source: sourceId ? { name: sourceId.name, sourceUrl: sourceId.sourceUrl, license: sourceId.license } : null,
        })),
      });
    } catch (e) {
      next(e);
    }
  });
}

// Explanation is a user-facing alias for verified Tafsir records. The `/api`
// prefix is supplied once by app.js when mounting publicRoutes.
publicRoutes.get('/explanations/ayah/:surahId/:ayahNumber', async (req, res, next) => {
  try {
    const ref = z.object({
      surahId: z.coerce.number().int().min(1).max(114),
      ayahNumber: z.coerce.number().int().min(1),
    }).parse(req.params);
    const lang = getRequestedLanguage(req);
    const ayah = await Ayah.findOne({ surahNumber: ref.surahId, ayahNumber: ref.ayahNumber })
      .select('_id stableId surahNumber ayahNumber')
      .lean();
    if (!ayah) throw new HttpError(404, 'Ayah data is not available.', 'CONTENT_UNAVAILABLE');
    const items = await Tafsir.find({ ayahId: ayah._id, language: lang, status: 'published' }).populate('sourceId').lean();
    ok(res, {
      ayah: { stableId: ayah.stableId, surahNumber: ayah.surahNumber, ayahNumber: ayah.ayahNumber },
      language: lang,
      items: items.map(({ _id, ayahId, sourceId, ...item }) => ({
        ...item,
        source: sourceId ? { name: sourceId.name, sourceUrl: sourceId.sourceUrl, license: sourceId.license } : null,
      })),
    });
  } catch (error) {
    if (error.name === 'ZodError') {
      return next(new HttpError(400, 'Surah ID and Ayah number must be valid Quran references.', 'INVALID_AYAH_REFERENCE'));
    }
    next(error);
  }
});

publicRoutes.get('/content/availability', async (_req, res, next) => {
  try {
    const sources = await ContentSource.find({}).select('name language version license verifiedAt').lean();
    const translations = await Promise.all(
      SUPPORTED_LANGUAGE_CODES.map(async (code) => ({
        language: code,
        publishedAyahs: await Translation.countDocuments({ status: 'published', language: code }),
      })),
    );
    ok(res, { languages: translations, sources });
  } catch (e) {
    next(e);
  }
});

export async function loadJsonDataset(filePath) {
  const resolved = path.resolve(filePath);
  return JSON.parse(await fs.readFile(resolved, 'utf8'));
}
