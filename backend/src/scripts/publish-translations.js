import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/db.js';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/languages.js';
import Translation from '../models/Translation.js';
import ContentSource from '../models/ContentSource.js';

const [language, version, reviewer] = process.argv.slice(2);
if (!language || !version || !reviewer) {
  throw new Error('Usage: npm run publish:translations -- <lang> <version> "<reviewer>"');
}
if (!SUPPORTED_LANGUAGE_CODES.includes(language)) {
  throw new Error(`Unsupported language ${language}. Expected one of ${SUPPORTED_LANGUAGE_CODES.join(', ')}.`);
}

await connectDatabase();
try {
  const source = await ContentSource.findOne({ language, version }).lean();
  if (!source) {
    throw new Error(`No ContentSource found for language "${language}" and version "${version}".`);
  }
  const matchingCount = await Translation.countDocuments({
    language,
    contentVersion: version,
    sourceId: source._id,
  });
  if (matchingCount !== 6236) {
    throw new Error(`Expected 6,236 imported translation records for ${language} (${version}); found ${matchingCount}. Refusing partial publish.`);
  }
  const now = new Date();
  const result = await Translation.updateMany(
    { language, contentVersion: version, sourceId: source._id },
    { $set: { status: 'published', reviewer, approvedAt: now, publishedAt: now } },
  );
  console.log(JSON.stringify({
    language,
    version,
    source: source.name,
    reviewer,
    published: result.modifiedCount,
    total: matchingCount,
  }));
} finally {
  await mongoose.disconnect();
}
