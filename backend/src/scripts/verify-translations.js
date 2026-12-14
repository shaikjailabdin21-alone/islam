import 'dotenv/config';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/db.js';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/languages.js';
import app from '../app.js';
import Ayah from '../models/Ayah.js';
import Surah from '../models/Surah.js';
import Juz from '../models/Juz.js';
import Language from '../models/Language.js';
import Translation from '../models/Translation.js';

async function main() {
  await connectDatabase();
  try {
    const ayahCount = await Ayah.countDocuments();
    const uniqueAyahs = (await Ayah.distinct('stableId')).length;
    const surahs = await Surah.find().sort({ number: 1 }).lean();
    const juzCount = await Juz.countDocuments();
    const storedLanguages = await Language.find({ enabled: true }).select('code direction').lean();

    assert.equal(ayahCount, 6236, `Expected 6236 Arabic Ayahs, found ${ayahCount}`);
    assert.equal(uniqueAyahs, 6236, `Expected 6236 unique Ayah stableIds, found ${uniqueAyahs}`);
    assert.equal(surahs.length, 114, `Expected 114 Surahs, found ${surahs.length}`);
    assert.equal(juzCount, 30, `Expected 30 Juz, found ${juzCount}`);

    const langSet = new Set(storedLanguages.map((l) => l.code));
    for (const code of SUPPORTED_LANGUAGE_CODES) {
      assert.ok(langSet.has(code), `Language ${code} is missing from Language collection`);
    }

    const dbSummary = {};
    for (const code of SUPPORTED_LANGUAGE_CODES) {
      const total = await Translation.countDocuments({ language: code, status: 'published' });
      const distinctAyahs = (await Translation.distinct('ayahId', { language: code, status: 'published' })).length;
      const incomplete = await Translation.countDocuments({
        language: code,
        status: 'published',
        $or: [
          { surahNumber: null },
          { ayahNumber: null },
          { text: { $in: [null, ''] } },
          { translator: { $in: [null, ''] } },
          { source: { $in: [null, ''] } },
        ],
      });
      const perSurah = await Translation.aggregate([
        { $match: { language: code, status: 'published' } },
        { $group: { _id: '$surahNumber', count: { $sum: 1 } } },
      ]);
      const surahMap = new Map(perSurah.map((row) => [row._id, row.count]));
      const mismatchedSurahs = surahs
        .filter((s) => (surahMap.get(s.number) || 0) !== s.ayahCount)
        .map((s) => ({ surah: s.number, expected: s.ayahCount, actual: surahMap.get(s.number) || 0 }));

      assert.equal(total, 6236, `Expected 6236 published translations for ${code}, found ${total}`);
      assert.equal(distinctAyahs, 6236, `Expected 6236 distinct Ayahs for ${code}, found ${distinctAyahs}`);
      assert.equal(incomplete, 0, `Found ${incomplete} incomplete translation records for ${code}`);
      assert.deepEqual(mismatchedSurahs, [], `Surah mismatch for ${code}: ${JSON.stringify(mismatchedSurahs)}`);

      dbSummary[code] = {
        published: total,
        distinctAyahs,
        incomplete,
        surahsComplete: surahs.length - mismatchedSurahs.length,
      };
    }

    const server = app.listen(0);
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const { port } = server.address();
    const get = (p) => fetch(`http://127.0.0.1:${port}${p}`).then(async (r) => ({ status: r.status, body: await r.json() }));

    try {
      const langsRes = await get('/api/languages');
      assert.equal(langsRes.status, 200);
      assert.equal(langsRes.body.data.length, 7);

      const defaultRes = await get('/api/translations/1/1');
      assert.equal(defaultRes.status, 200);
      assert.equal(defaultRes.body.data.language, 'en');

      const apiSummary = {};
      for (const code of SUPPORTED_LANGUAGE_CODES) {
        const t1 = await get(`/api/translations/1/1?language=${code}`);
        const t255 = await get(`/api/translations/2/255?language=${code}`);
        assert.equal(t1.status, 200);
        assert.equal(t255.status, 200);
        assert.equal(t1.body.data.language, code);
        assert.ok(t1.body.data.arabicText.includes('بِسْمِ'));
        assert.ok(t1.body.data.text.length > 0);
        assert.ok(t1.body.data.translator.length > 0);
        apiSummary[code] = {
          status: t1.status,
          translator: t1.body.data.translator,
          sample1_1: t1.body.data.text.slice(0, 60),
          ayah2_255_status: t255.status,
        };
      }

      for (const surahNum of [1, 36, 114]) {
        const res = await get(`/api/surahs/${surahNum}/ayahs?language=te`);
        assert.equal(res.status, 200);
        assert.ok(res.body.data.every((a) => a.arabicText && a.translation?.text && a.translation?.language === 'te'));
      }

      for (const juzNum of [1, 15, 30]) {
        const res = await get(`/api/juz/${juzNum}?language=kn`);
        assert.equal(res.status, 200);
        assert.ok(res.body.data.ayahs.every((a) => a.arabicText && a.translation?.text && a.translation?.language === 'kn'));
      }

      const searchRes = await get('/api/ayahs/search?q=2:255&language=kn');
      assert.equal(searchRes.status, 200);
      assert.equal(searchRes.body.data.ayahs[0].stableId, '2:255');
      assert.equal(searchRes.body.data.ayahs[0].translation.language, 'kn');

      const refsRes = await get('/api/ayahs/by-references?refs=1:1,2:255&language=te');
      assert.equal(refsRes.status, 200);
      assert.equal(refsRes.body.data.length, 2);
      assert.equal(refsRes.body.data[0].translation.language, 'te');

      console.log(JSON.stringify({
        verified: true,
        arabicAyahs: ayahCount,
        surahs: surahs.length,
        juz: juzCount,
        dbSummary,
        apiSummary,
      }, null, 2));
    } finally {
      server.closeAllConnections();
      server.close();
    }
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
