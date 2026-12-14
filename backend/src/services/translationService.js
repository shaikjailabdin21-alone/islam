import { SUPPORTED_LANGUAGE_CODES } from '../constants/languages.js';
import Ayah from '../models/Ayah.js';
import Surah from '../models/Surah.js';
import Translation from '../models/Translation.js';
import { HttpError } from '../utils/errors.js';

const ARABIC_DIACRITICS = '[\u0610-\u061A\u0640\u064B-\u065F\u0670\u06D6-\u06ED]*';
const ALEF_VARIANTS = '[اأإآٱ]';

export function parseLanguage(rawLang = 'en') {
  const value = String(rawLang || 'en').trim().toLowerCase();
  if (!SUPPORTED_LANGUAGE_CODES.includes(value)) {
    throw new HttpError(
      422,
      `Unsupported language "${rawLang}". Supported languages: ${SUPPORTED_LANGUAGE_CODES.join(', ')}.`,
      'UNSUPPORTED_LANGUAGE',
    );
  }
  return value;
}

export function getRequestedLanguage(req) {
  const raw = req?.query?.language ?? req?.query?.lang;
  return parseLanguage(raw || 'en');
}

export function formatSource(source) {
  if (!source) return null;
  return {
    name: source.name,
    translator: source.translator || source.name,
    sourceUrl: source.sourceUrl,
    version: source.version,
    license: source.license,
  };
}

export function formatTranslation(translation) {
  if (!translation) return null;
  const sourceObj = formatSource(translation.sourceId);
  const translator = translation.translator || sourceObj?.translator || sourceObj?.name || null;
  const sourceName = translation.source || sourceObj?.name || null;
  return {
    text: translation.text,
    language: translation.language,
    translator,
    sourceName,
    contentVersion: translation.contentVersion,
    source: sourceObj || (sourceName ? { name: sourceName, translator } : null),
  };
}

export function isMatchingAyahRef(translation, ayah) {
  if (!translation || !ayah) return false;
  if (String(translation.ayahId) !== String(ayah._id)) return false;
  if (translation.surahNumber != null && translation.surahNumber !== ayah.surahNumber) return false;
  if (translation.ayahNumber != null && translation.ayahNumber !== ayah.ayahNumber) return false;
  return true;
}

export async function attachTranslationsToAyahs(ayahs, language) {
  if (!Array.isArray(ayahs) || ayahs.length === 0) return [];
  const ayahIds = ayahs.map((ayah) => ayah._id).filter(Boolean);
  const translations = ayahIds.length
    ? await Translation.find({ ayahId: { $in: ayahIds }, language, status: 'published' })
      .populate('sourceId')
      .sort({ publishedAt: -1, updatedAt: -1 })
      .lean()
    : [];

  const ayahById = new Map(ayahs.map((ayah) => [String(ayah._id), ayah]));
  const byAyahId = new Map();
  for (const translation of translations) {
    const key = String(translation.ayahId);
    if (byAyahId.has(key)) continue;
    const ayah = ayahById.get(key);
    if (isMatchingAyahRef(translation, ayah)) {
      byAyahId.set(key, translation);
    }
  }

  return ayahs.map((ayah) => ({
    ...ayah,
    translationLanguage: language,
    translation: formatTranslation(byAyahId.get(String(ayah._id)) || null),
  }));
}

export async function findPublishedTranslationForAyah(ayah, language) {
  const candidates = await Translation.find({ ayahId: ayah._id, language, status: 'published' })
    .populate('sourceId')
    .sort({ publishedAt: -1, updatedAt: -1 })
    .lean();
  return candidates.find((doc) => isMatchingAyahRef(doc, ayah)) || null;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function buildArabicSearchRegex(query) {
  const stripped = query.replace(/[\u0610-\u061A\u0640\u064B-\u065F\u0670\u06D6-\u06ED]/g, '').trim();
  if (!stripped || !/[\u0600-\u06FF]/.test(stripped)) return null;
  const pattern = [...stripped]
    .map((ch) => {
      if (/\s/.test(ch)) return '\\s+';
      if (/[اأإآٱ]/.test(ch)) return `${ALEF_VARIANTS}${ARABIC_DIACRITICS}`;
      if (/[ىي]/.test(ch)) return `[ىي]${ARABIC_DIACRITICS}`;
      if (/[ةه]/.test(ch)) return `[ةه]${ARABIC_DIACRITICS}`;
      return `${escapeRegex(ch)}${ARABIC_DIACRITICS}`;
    })
    .join('');
  return new RegExp(pattern, 'i');
}

export async function searchAyahsAndTranslations({ query, language, limit = 30 }) {
  const trimmed = String(query || '').trim();
  if (!trimmed) return { query: '', language, surahs: [], ayahs: [] };

  const collected = [];
  const seenStableIds = new Set();
  const pushUnique = (rows) => {
    for (const row of rows) {
      if (!row?.stableId || seenStableIds.has(row.stableId)) continue;
      seenStableIds.add(row.stableId);
      collected.push(row);
      if (collected.length >= limit) break;
    }
  };

  const refMatch = trimmed.match(/^(\d{1,3}):(\d{1,3})$/);
  if (refMatch) {
    const surahNumber = Number(refMatch[1]);
    const ayahNumber = Number(refMatch[2]);
    if (surahNumber >= 1 && surahNumber <= 114 && ayahNumber >= 1) {
      const exactAyah = await Ayah.findOne({ surahNumber, ayahNumber }).lean();
      if (exactAyah) pushUnique([exactAyah]);
    }
  }

  const safeRegex = new RegExp(escapeRegex(trimmed), 'i');
  const numericQuery = /^\d{1,3}$/.test(trimmed) ? Number(trimmed) : null;
  const surahFilter = numericQuery && numericQuery >= 1 && numericQuery <= 114
    ? { $or: [{ number: numericQuery }, { arabicName: safeRegex }, { transliteration: safeRegex }] }
    : { $or: [{ arabicName: safeRegex }, { transliteration: safeRegex }] };
  const matchedSurahs = await Surah.find(surahFilter).sort({ number: 1 }).limit(10).lean();

  if (collected.length < limit) {
    const arabicRegex = buildArabicSearchRegex(trimmed);
    const arabicFilter = arabicRegex ? { arabicText: arabicRegex } : { arabicText: safeRegex };
    const arabicMatches = await Ayah.find(arabicFilter)
      .sort({ surahNumber: 1, ayahNumber: 1 })
      .limit(limit)
      .lean();
    pushUnique(arabicMatches);
  }

  if (collected.length < limit) {
    const translationMatches = await Translation.find({
      language,
      status: 'published',
      text: safeRegex,
    })
      .sort({ surahNumber: 1, ayahNumber: 1 })
      .limit(limit)
      .select('ayahId')
      .lean();

    if (translationMatches.length) {
      const ayahDocs = await Ayah.find({ _id: { $in: translationMatches.map((m) => m.ayahId) } })
        .sort({ surahNumber: 1, ayahNumber: 1 })
        .limit(limit)
        .lean();
      pushUnique(ayahDocs);
    }
  }

  if (collected.length === 0 && matchedSurahs.length > 0) {
    const surahAyahs = await Ayah.find({ surahNumber: matchedSurahs[0].number })
      .sort({ ayahNumber: 1 })
      .limit(limit)
      .lean();
    pushUnique(surahAyahs);
  }

  const withTranslations = await attachTranslationsToAyahs(collected, language);
  const surahNumbers = [...new Set(withTranslations.map((a) => a.surahNumber))];
  const surahDocs = surahNumbers.length
    ? await Surah.find({ number: { $in: surahNumbers } }).select('number arabicName transliteration').lean()
    : [];
  const surahMap = new Map(surahDocs.map((s) => [s.number, s]));

  return {
    query: trimmed,
    language,
    surahs: matchedSurahs,
    ayahs: withTranslations.map((ayah) => ({
      ...ayah,
      surah: surahMap.get(ayah.surahNumber) || null,
    })),
  };
}
