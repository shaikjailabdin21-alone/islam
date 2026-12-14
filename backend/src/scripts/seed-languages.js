import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/db.js';
import Language, { ensureLanguagesSeeded } from '../models/Language.js';
import ContentSource from '../models/ContentSource.js';
import Translation from '../models/Translation.js';
import { AyahMeaning, Tafsir, WordByWordTranslation, AyahAudio } from '../models/AyahContent.js';

await connectDatabase();
try {
  const languages = await ensureLanguagesSeeded();
  await Promise.all([
    Language.syncIndexes(),
    ContentSource.syncIndexes(),
    Translation.syncIndexes(),
    AyahMeaning.syncIndexes(),
    Tafsir.syncIndexes(),
    WordByWordTranslation.syncIndexes(),
    AyahAudio.syncIndexes(),
  ]);
  console.log(JSON.stringify({
    seededLanguages: languages.map((lang) => lang.code),
    count: languages.length,
    indexesSynced: true,
  }));
} finally {
  await mongoose.disconnect();
}
