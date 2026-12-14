import 'dotenv/config';
import fs from 'node:fs/promises';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/db.js';
import Ayah from '../models/Ayah.js';
import Language, { ensureLanguagesSeeded } from '../models/Language.js';
import Translation from '../models/Translation.js';
import ContentSource from '../models/ContentSource.js';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/languages.js';

const file = process.argv[2];
if (!file) throw new Error('Usage: npm run import:translations -- /path/to/verified-translation.json');
const dataset = JSON.parse(await fs.readFile(file, 'utf8'));
const { manifest, records } = dataset;
const supported = new Set(SUPPORTED_LANGUAGE_CODES);
if (!manifest || !supported.has(manifest.language)) {
  throw new Error(`manifest.language must be one of ${SUPPORTED_LANGUAGE_CODES.join(', ')}.`);
}
for (const key of ['name', 'sourceUrl', 'version', 'license', 'permissionEvidence', 'verifiedBy']) {
  if (!manifest[key] || typeof manifest[key] !== 'string') {
    throw new Error(`manifest.${key} is required; published translations need source and redistribution evidence.`);
  }
}
if (!Array.isArray(records)) throw new Error('records must be an array.');

await connectDatabase();
try {
  await ensureLanguagesSeeded();
  const languageDoc = await Language.findOne({ code: manifest.language }).lean();
  if (!languageDoc) throw new Error(`Language record for ${manifest.language} is missing.`);

  const ayahs = await Ayah.find({}, { _id: 1, stableId: 1, surahNumber: 1, ayahNumber: 1 }).lean();
  if (ayahs.length !== 6236) {
    throw new Error(`Expected 6,236 existing Arabic Ayahs; found ${ayahs.length}. Arabic records were not changed.`);
  }
  const byStableId = new Map(ayahs.map((ayah) => [ayah.stableId, ayah]));
  if (records.length !== ayahs.length) {
    throw new Error(`Expected exactly 6,236 translation records for ${manifest.language}; found ${records.length}. No records imported.`);
  }

  const seen = new Set();
  const source = await ContentSource.findOneAndUpdate(
    { name: manifest.name, language: manifest.language, version: manifest.version },
    {
      $set: {
        translator: manifest.translator || manifest.name,
        sourceUrl: manifest.sourceUrl,
        license: manifest.license,
        permissionEvidence: manifest.permissionEvidence,
        retrievedAt: manifest.retrievedAt ? new Date(manifest.retrievedAt) : new Date(),
        verifiedBy: manifest.verifiedBy,
        verifiedAt: manifest.verifiedAt ? new Date(manifest.verifiedAt) : undefined,
      },
      $setOnInsert: {
        name: manifest.name,
        language: manifest.language,
        version: manifest.version,
      },
    },
    { upsert: true, returnDocument: 'after' },
  );

  const operations = records.map((record, index) => {
    if (!record?.stableId || typeof record.text !== 'string' || !record.text.trim()) {
      throw new Error(`Record ${index + 1} needs stableId and non-empty text.`);
    }
    const ayah = byStableId.get(record.stableId);
    if (!ayah) throw new Error(`Unknown Ayah stableId at record ${index + 1}: ${record.stableId}`);
    if (record.surahNumber !== ayah.surahNumber || record.ayahNumber !== ayah.ayahNumber) {
      throw new Error(`Reference mismatch for ${record.stableId}; expected ${ayah.surahNumber}:${ayah.ayahNumber}.`);
    }
    if (seen.has(record.stableId)) throw new Error(`Duplicate Ayah ${record.stableId}.`);
    seen.add(record.stableId);
    return {
      updateOne: {
        filter: {
          ayahId: ayah._id,
          language: manifest.language,
          sourceId: source._id,
          contentVersion: manifest.version,
        },
        update: {
          $set: {
            surahNumber: ayah.surahNumber,
            ayahNumber: ayah.ayahNumber,
            languageId: languageDoc._id,
            text: record.text.trim(),
            translator: manifest.translator || manifest.name,
            source: manifest.name,
            sourceId: source._id,
            generationMethod: 'human',
            status: 'pending_review',
          },
          $setOnInsert: {
            ayahId: ayah._id,
            language: manifest.language,
            contentVersion: manifest.version,
          },
        },
        upsert: true,
      },
    };
  });

  if (seen.size !== 6236) throw new Error('Translation does not cover every Ayah.');
  const result = await Translation.bulkWrite(operations, { ordered: true });
  console.log(JSON.stringify({
    language: manifest.language,
    source: manifest.name,
    version: manifest.version,
    imported: result.upsertedCount + result.modifiedCount,
    status: 'pending_review',
    note: 'Records are not shown publicly until reviewed and published.',
  }));
} finally {
  await mongoose.disconnect();
}
