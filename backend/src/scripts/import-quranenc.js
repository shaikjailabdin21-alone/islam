import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/db.js';
import Ayah from '../models/Ayah.js';
import Language, { ensureLanguagesSeeded } from '../models/Language.js';
import ContentSource from '../models/ContentSource.js';
import Translation from '../models/Translation.js';

export const QURANENC_EDITIONS = [
  {
    language: 'en',
    key: 'english_rwwad',
    name: 'English Translation - Rowwad Translation Center (QuranEnc)',
    translator: 'Rowwad Translation Center',
    version: '1.0.22',
    sourceUrl: 'https://quranenc.com/en/browse/english_rwwad',
    csvUrl: 'https://quranenc.com/downloads/csv/english_rwwad_v1.0.22-csv.1.csv',
    license: 'QuranEnc Free Electronic Reference (attribution required, no textual alteration)',
  },
  {
    language: 'te',
    key: 'telugu_muhammad',
    name: 'Telugu Translation - Abdurrahim ibn Muhammad (QuranEnc)',
    translator: 'Abdurrahim ibn Muhammad',
    version: '1.0.9',
    sourceUrl: 'https://quranenc.com/en/browse/telugu_muhammad',
    csvUrl: 'https://quranenc.com/downloads/csv/telugu_muhammad_v1.0.9-csv.1.csv',
    license: 'QuranEnc Free Electronic Reference (attribution required, no textual alteration)',
  },
  {
    language: 'ur',
    key: 'urdu_junagarhi',
    name: 'Urdu Translation - Muhammad Junagarhi (QuranEnc)',
    translator: 'Muhammad Ibrahim Junagarhi',
    version: '1.1.3',
    sourceUrl: 'https://quranenc.com/en/browse/urdu_junagarhi',
    csvUrl: 'https://quranenc.com/downloads/csv/urdu_junagarhi_v1.1.3-csv.1.csv',
    license: 'QuranEnc Free Electronic Reference (attribution required, no textual alteration)',
  },
  {
    language: 'hi',
    key: 'hindi_omari',
    name: 'Hindi Translation - Azizul Haq Al-Omari (QuranEnc)',
    translator: 'Azizul Haq Al-Omari',
    version: '1.1.5',
    sourceUrl: 'https://quranenc.com/en/browse/hindi_omari',
    csvUrl: 'https://quranenc.com/downloads/csv/hindi_omari_v1.1.5-csv.1.csv',
    license: 'QuranEnc Free Electronic Reference (attribution required, no textual alteration)',
  },
  {
    language: 'ta',
    key: 'tamil_omar',
    name: 'Tamil Translation - Omar Sharif (QuranEnc)',
    translator: 'Shaykh Omar Sharif ibn Abdussalam',
    version: '1.0.4',
    sourceUrl: 'https://quranenc.com/en/browse/tamil_omar',
    csvUrl: 'https://quranenc.com/downloads/csv/tamil_omar_v1.0.4-csv.1.csv',
    license: 'QuranEnc Free Electronic Reference (attribution required, no textual alteration)',
  },
  {
    language: 'ml',
    key: 'malayalam_kunhi',
    name: 'Malayalam Translation - Abdul Hamid Haidar and Kunhi Muhammad (QuranEnc)',
    translator: 'Abdul Hamid Haidar Al-Madani and Kunhi Muhammad',
    version: '1.0.3',
    sourceUrl: 'https://quranenc.com/en/browse/malayalam_kunhi',
    csvUrl: 'https://quranenc.com/downloads/csv/malayalam_kunhi_v1.0.3-csv.1.csv',
    license: 'QuranEnc Free Electronic Reference (attribution required, no textual alteration)',
  },
  {
    language: 'kn',
    key: 'kannada_hamza',
    name: 'Kannada Translation - Hamza Butur (QuranEnc)',
    translator: 'Muhammad Hamza Batur (Rowwad Translation Center)',
    version: '1.0.3',
    sourceUrl: 'https://quranenc.com/en/browse/kannada_hamza',
    csvUrl: 'https://quranenc.com/downloads/csv/kannada_hamza_v1.0.3-csv.1.csv',
    license: 'QuranEnc Free Electronic Reference (attribution required, no textual alteration)',
  },
];

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      row.push(cell);
      if (row.some((value) => value !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

export function cleanTranslationText(rawText) {
  return String(rawText || '')
    .replace(/\[\d+\]/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([.,;!?।])/g, '$1')
    .trim();
}

async function loadEditionCsv(edition, cacheDir) {
  if (cacheDir) {
    const cachedPath = path.join(cacheDir, `${edition.key}_v${edition.version}.csv`);
    try {
      return await fs.readFile(cachedPath, 'utf8');
    } catch {
      // Fall through to fetch and cache locally.
    }
  }
  const response = await fetch(edition.csvUrl);
  if (!response.ok) {
    throw new Error(`Failed to fetch ${edition.csvUrl}: HTTP ${response.status}`);
  }
  const csvText = await response.text();
  if (cacheDir) {
    await fs.mkdir(cacheDir, { recursive: true });
    await fs.writeFile(path.join(cacheDir, `${edition.key}_v${edition.version}.csv`), csvText, 'utf8');
  }
  return csvText;
}

async function main() {
  const args = process.argv.slice(2);
  const langFilter = args.find((arg) => !arg.startsWith('--'));
  const cacheDirArg = args.find((arg) => arg.startsWith('--cache-dir='))?.split('=')[1];
  const editions = langFilter
    ? QURANENC_EDITIONS.filter((edition) => edition.language === langFilter)
    : QURANENC_EDITIONS;

  if (!editions.length) {
    throw new Error(`No matching edition found for "${langFilter}".`);
  }

  await connectDatabase();
  try {
    await ensureLanguagesSeeded();
    const languageDocs = await Language.find({}).lean();
    const langByCode = new Map(languageDocs.map((doc) => [doc.code, doc]));

    const ayahs = await Ayah.find({}, { _id: 1, stableId: 1, surahNumber: 1, ayahNumber: 1 }).lean();
    if (ayahs.length !== 6236) {
      throw new Error(`Expected 6,236 existing Arabic Ayahs in MongoDB; found ${ayahs.length}.`);
    }
    const ayahByKey = new Map(ayahs.map((ayah) => [ayah.stableId, ayah]));

    await Promise.all([
      Language.syncIndexes(),
      ContentSource.syncIndexes(),
      Translation.syncIndexes(),
    ]);

    const summary = [];
    for (const edition of editions) {
      const langDoc = langByCode.get(edition.language);
      if (!langDoc) throw new Error(`Language document missing for ${edition.language}`);

      const csvText = await loadEditionCsv(edition, cacheDirArg);
      const rows = parseCsv(csvText);
      const headerIdx = rows.findIndex((r) => r[0] === 'id' && r[1] === 'sura' && r[2] === 'aya');
      if (headerIdx === -1) {
        throw new Error(`Invalid CSV header for ${edition.key}`);
      }
      const dataRows = rows.slice(headerIdx + 1);
      if (dataRows.length !== 6236) {
        throw new Error(`Expected 6,236 rows for ${edition.key}; found ${dataRows.length}.`);
      }

      const sourceDoc = await ContentSource.findOneAndUpdate(
        { name: edition.name, language: edition.language, version: edition.version },
        {
          $set: {
            translator: edition.translator,
            sourceUrl: edition.sourceUrl,
            license: edition.license,
            permissionEvidence: edition.csvUrl,
            retrievedAt: new Date(),
            verifiedBy: 'QuranEnc Official Release',
            verifiedAt: new Date(),
          },
          $setOnInsert: {
            name: edition.name,
            language: edition.language,
            version: edition.version,
          },
        },
        { upsert: true, returnDocument: 'after' },
      );

      const seen = new Set();
      const now = new Date();
      const operations = dataRows.map((row, idx) => {
        const surahNumber = Number(row[1]);
        const ayahNumber = Number(row[2]);
        const stableId = `${surahNumber}:${ayahNumber}`;
        const ayah = ayahByKey.get(stableId);
        if (!ayah) {
          throw new Error(`Unknown Ayah reference ${stableId} at row ${idx + 1} in ${edition.key}.`);
        }
        if (seen.has(stableId)) {
          throw new Error(`Duplicate Ayah ${stableId} in ${edition.key}.`);
        }
        seen.add(stableId);

        const text = cleanTranslationText(row[3]);
        if (!text) {
          throw new Error(`Empty translation text for ${stableId} in ${edition.key}.`);
        }

        return {
          updateOne: {
            filter: {
              ayahId: ayah._id,
              language: edition.language,
              sourceId: sourceDoc._id,
              contentVersion: edition.version,
            },
            update: {
              $set: {
                surahNumber: ayah.surahNumber,
                ayahNumber: ayah.ayahNumber,
                languageId: langDoc._id,
                text,
                translator: edition.translator,
                source: edition.name,
                sourceId: sourceDoc._id,
                generationMethod: 'human',
                status: 'published',
                reviewer: 'QuranEnc Official Release',
                approvedAt: now,
                publishedAt: now,
              },
              $setOnInsert: {
                ayahId: ayah._id,
                language: edition.language,
                contentVersion: edition.version,
              },
            },
            upsert: true,
          },
        };
      });

      if (seen.size !== 6236) {
        throw new Error(`${edition.key} covers ${seen.size} unique Ayahs instead of 6,236.`);
      }

      const result = await Translation.bulkWrite(operations, { ordered: true });
      const publishedCount = await Translation.countDocuments({
        language: edition.language,
        sourceId: sourceDoc._id,
        status: 'published',
      });
      summary.push({
        language: edition.language,
        edition: edition.key,
        translator: edition.translator,
        version: edition.version,
        upserted: result.upsertedCount,
        modified: result.modifiedCount,
        publishedCount,
      });
      console.log(JSON.stringify(summary.at(-1)));
    }

    console.log(JSON.stringify({ totalEditions: summary.length, summary }, null, 2));
  } finally {
    await mongoose.disconnect();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}
