import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import Ayah from '../models/Ayah.js';
import Surah from '../models/Surah.js';
import Juz from '../models/Juz.js';
import { connectDatabase } from '../config/db.js';
import { JUZ_BOUNDARY_SOURCES, JUZ_STARTS } from '../data/juz-boundaries.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const reportPath = path.resolve(here, '../../data/juz-validation-report.json');
const sourcePath = process.argv[2] || '/home/jailabdin/Downloads/quran-uthmani.xml';
const key = (s, a) => `${s}:${a}`;

function decodeXml(value) {
  return value.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (entity, token) => {
    if (token[0] === '#') return String.fromCodePoint(token[1].toLowerCase() === 'x' ? parseInt(token.slice(2), 16) : parseInt(token.slice(1), 10));
    return ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[token.toLowerCase()];
  });
}

function parseQuran(xml) {
  const surahs = [];
  for (const suraMatch of xml.matchAll(/<sura\b([^>]*)>([\s\S]*?)<\/sura>/g)) {
    const attrs = Object.fromEntries([...suraMatch[1].matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], decodeXml(m[2])]));
    const number = Number(attrs.index);
    const ayahs = [...suraMatch[2].matchAll(/<aya\b([^>]*)\/?\s*>/g)].map((match) => {
      const ayaAttrs = Object.fromEntries([...match[1].matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], decodeXml(m[2])]));
      return { surahNumber: number, ayahNumber: Number(ayaAttrs.index), arabicText: ayaAttrs.text };
    });
    surahs.push({ number, arabicName: attrs.name, ayahs });
  }
  return surahs;
}

function validate(surahs) {
  const issues = { missing: [], duplicated: [], incorrectlyMapped: [], malformed: [] };
  const byKey = new Map();
  const expectedCounts = [0,7,286,200,176,120,165,206,75,129,109,123,111,43,52,99,128,111,110,98,135,112,78,118,64,77,227,93,88,69,60,34,30,73,54,45,83,182,88,75,85,54,53,89,59,37,35,38,29,18,45,60,49,62,55,78,96,29,22,24,13,14,11,11,18,12,12,30,52,52,44,28,28,20,56,40,31,50,40,46,42,29,19,36,25,22,17,19,26,30,20,15,21,11,8,8,19,5,8,8,11,11,8,3,9,5,4,7,3,6,3,5,4,5,6];
  if (surahs.length !== 114) issues.malformed.push(`Expected 114 Surahs; found ${surahs.length}.`);
  for (const [index, surah] of surahs.entries()) {
    if (surah.number !== index + 1) issues.malformed.push(`Surah sequence expected ${index + 1}; found ${surah.number}.`);
    if (!surah.arabicName) issues.malformed.push(`Surah ${surah.number} has no Arabic name.`);
    if (surah.ayahs.length !== expectedCounts[surah.number]) issues.malformed.push(`Surah ${surah.number} has ${surah.ayahs.length} Ayahs; expected ${expectedCounts[surah.number]}.`);
    for (const ayah of surah.ayahs) {
      const id = key(ayah.surahNumber, ayah.ayahNumber);
      if (byKey.has(id)) issues.duplicated.push(id);
      if (!ayah.ayahNumber || !ayah.arabicText) issues.malformed.push(`${id} is missing an index or Arabic text.`);
      byKey.set(id, ayah);
    }
  }
  for (const [s, count] of expectedCounts.entries()) if (s > 0) {
    for (let a = 1; a <= count; a++) if (!byKey.has(key(s, a))) issues.missing.push(key(s, a));
  }
  const starts = JUZ_STARTS.map(({ number, surahNumber, ayahNumber }) => ({ number, position: surahNumber * 1000 + ayahNumber, ref: key(surahNumber, ayahNumber) }));
  for (const start of starts) if (!byKey.has(start.ref)) issues.incorrectlyMapped.push(`Juz ${start.number} start ${start.ref} does not exist in source XML.`);
  const orderedAyahs = [...byKey.values()].sort((a,b) => a.surahNumber - b.surahNumber || a.ayahNumber - b.ayahNumber);
  const juzRanges = starts.map((start, i) => {
    const entries = orderedAyahs.filter((ayah) => {
      const pos = ayah.surahNumber * 1000 + ayah.ayahNumber;
      return pos >= start.position && (i === starts.length - 1 || pos < starts[i + 1].position);
    });
    const first = entries[0], last = entries.at(-1);
    return { number: start.number, start: { surahNumber: first?.surahNumber, ayahNumber: first?.ayahNumber }, end: { surahNumber: last?.surahNumber, ayahNumber: last?.ayahNumber }, ayahs: entries };
  });
  const assigned = new Map();
  for (const juz of juzRanges) for (const ayah of juz.ayahs) {
    const id = key(ayah.surahNumber, ayah.ayahNumber);
    if (assigned.has(id)) issues.incorrectlyMapped.push(`${id} assigned to Juz ${assigned.get(id)} and ${juz.number}.`);
    assigned.set(id, juz.number);
  }
  for (const ayah of orderedAyahs) if (!assigned.has(key(ayah.surahNumber, ayah.ayahNumber))) issues.missing.push(`${ayah.surahNumber}:${ayah.ayahNumber} has no Juz.`);
  for (const juz of juzRanges) {
    const expectedStart = JUZ_STARTS[juz.number - 1];
    if (!juz.ayahs.length || juz.start.surahNumber !== expectedStart.surahNumber || juz.start.ayahNumber !== expectedStart.ayahNumber) {
      issues.incorrectlyMapped.push(`Juz ${juz.number} starts at ${key(juz.start?.surahNumber, juz.start?.ayahNumber)} instead of ${key(expectedStart.surahNumber, expectedStart.ayahNumber)}.`);
    }
  }
  return { issues, byKey, juzRanges, ayahCount: orderedAyahs.length };
}

async function main() {
  const xml = await fs.readFile(sourcePath, 'utf8');
  const sourceHash = crypto.createHash('sha256').update(xml).digest('hex');
  const parsed = parseQuran(xml);
  const { issues, byKey, juzRanges, ayahCount } = validate(parsed);
  const hasIssues = Object.values(issues).some((items) => items.length);
  const report = {
    generatedAt: new Date().toISOString(), sourceFile: path.basename(sourcePath), sourceSha256: sourceHash,
    sourceAttribution: 'Tanzil Quran Text (Uthmani), Version 1.1. Source: https://tanzil.net. Copyright (C) 2007-2026 Tanzil Project. CC BY 3.0.',
    boundarySources: JUZ_BOUNDARY_SOURCES, totals: { surahs: parsed.length, ayahs: ayahCount, juz: juzRanges.length },
    boundaries: juzRanges.map(({ number, start, end, ayahs }) => ({ number, start, end, ayahCount: ayahs.length })),
    issues, valid: !hasIssues,
  };
  if (hasIssues) {
    await fs.mkdir(path.dirname(reportPath), { recursive: true });
    await fs.writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`);
    throw new Error(`Source validation failed. See ${reportPath}`);
  }

  await fs.mkdir(path.dirname(reportPath), { recursive: true });
  await fs.writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`);
  try {
    await connectDatabase();
  } catch (error) {
    report.database = { status: 'unavailable', error: error.message };
    await fs.writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`);
    throw error;
  }
  await Surah.bulkWrite(parsed.map(({ number, arabicName, ayahs }) => ({
    updateOne: { filter: { number }, update: { $set: { arabicName, ayahCount: ayahs.length } }, upsert: true },
  })), { ordered: true });
  const juzByAyah = new Map();
  for (const juz of juzRanges) for (const ayah of juz.ayahs) juzByAyah.set(key(ayah.surahNumber, ayah.ayahNumber), juz.number);
  await Ayah.bulkWrite([...byKey.values()].map((ayah) => ({
    updateOne: { filter: { stableId: key(ayah.surahNumber, ayah.ayahNumber) }, update: { $set: { ...ayah, stableId: key(ayah.surahNumber, ayah.ayahNumber), juzNumbers: [juzByAyah.get(key(ayah.surahNumber, ayah.ayahNumber))] } }, upsert: true },
  })), { ordered: true });
  const dbAyahs = await Ayah.find({}, { _id: 1, surahNumber: 1, ayahNumber: 1 }).sort({ surahNumber: 1, ayahNumber: 1 }).lean();
  const idByKey = new Map(dbAyahs.map((ayah) => [key(ayah.surahNumber, ayah.ayahNumber), ayah._id]));
  const allJuz = juzRanges.map(({ number, start, end, ayahs }) => ({
    number, start, end, ayahCount: ayahs.length, ayahs: ayahs.map((ayah) => idByKey.get(key(ayah.surahNumber, ayah.ayahNumber))), boundarySource: JUZ_BOUNDARY_SOURCES.join(' | '),
  }));
  if (allJuz.some((juz) => juz.ayahs.some((id) => !id))) throw new Error('Database validation failed: one or more imported Ayahs could not be resolved.');
  await Juz.bulkWrite(allJuz.map((juz) => ({ updateOne: { filter: { number: juz.number }, update: { $set: juz }, upsert: true } })), { ordered: true });

  const storedJuz = await Juz.find().sort({ number: 1 }).lean();
  const storedAssignments = new Map();
  for (const juz of storedJuz) for (const id of juz.ayahs) {
    const ayah = dbAyahs.find((row) => String(row._id) === String(id));
    if (!ayah) issues.incorrectlyMapped.push(`Juz ${juz.number} references an unknown Ayah record.`);
    else {
      const ayahKey = key(ayah.surahNumber, ayah.ayahNumber);
      if (storedAssignments.has(ayahKey)) issues.duplicated.push(`${ayahKey} appears in Juz ${storedAssignments.get(ayahKey)} and ${juz.number} in MongoDB.`);
      storedAssignments.set(ayahKey, juz.number);
    }
  }
  for (const ayahKey of byKey.keys()) if (!storedAssignments.has(ayahKey)) issues.missing.push(`${ayahKey} is missing from MongoDB Juz assignments.`);
  report.valid = Object.values(issues).every((items) => items.length === 0);
  report.database = { surahs: await Surah.countDocuments(), ayahs: await Ayah.countDocuments(), juz: storedJuz.length, assignedAyahs: storedAssignments.size };
  await fs.mkdir(path.dirname(reportPath), { recursive: true });
  await fs.writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify({ reportPath, valid: report.valid, totals: report.totals, database: report.database }, null, 2));
  if (!report.valid) process.exitCode = 1;
}

main().catch(async (error) => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(async () => { if (mongoose.connection.readyState) await mongoose.disconnect(); });
