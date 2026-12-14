import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

process.env.CLIENT_URL = 'http://localhost:5173';
const { default: app } = await import('../src/app.js');
const { default: Ayah } = await import('../src/models/Ayah.js');
const { default: Surah } = await import('../src/models/Surah.js');
const { default: Juz } = await import('../src/models/Juz.js');
const { default: Language } = await import('../src/models/Language.js');
const { default: Translation } = await import('../src/models/Translation.js');
const { default: ContentSource } = await import('../src/models/ContentSource.js');
const { AyahMeaning, Tafsir, WordByWordTranslation, AyahAudio } = await import('../src/models/AyahContent.js');
const { syncAyahAndLanguageRefs } = await import('../src/models/contentHooks.js');
const { attachTranslationsToAyahs, buildArabicSearchRegex } = await import('../src/services/translationService.js');

const ARABIC_BISMILLAH = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ';
const SAMPLE_BY_LANG = {
  en: { text: 'In the name of Allah, the Most Compassionate, the Most Merciful.', translator: 'Rowwad Translation Center' },
  te: { text: 'అనంత కరుణామయుడు అపార కరుణా ప్రదాత అయిన అల్లాహ్ పేరుతో', translator: 'Abdurrahim ibn Muhammad' },
  ur: { text: 'شروع کرتا ہوں اللہ تعالیٰ کے نام سے جو بڑا مہربان نہایت رحم واﻻ ہے۔', translator: 'Muhammad Ibrahim Junagarhi' },
  hi: { text: 'अल्लाह के नाम से, जो अत्यंत दयावान्, असीम दया वाला है।', translator: 'Azizul Haq Al-Omari' },
  ta: { text: 'பேரருளாளன் பேரன்பாளன் அல்லாஹ்வின் பெயரால்.', translator: 'Shaykh Omar Sharif ibn Abdussalam' },
  ml: { text: 'പരമകാരുണികനും കരുണാനിധിയുമായ അല്ലാഹുവിന്റെ തിരുനാമത്തില്‍', translator: 'Abdul Hamid Haidar Al-Madani and Kunhi Muhammad' },
  kn: { text: 'ಪರಮ ದಯಾಮಯನೂ ಕರುಣಾನಿಧಿಯೂ ಆದ ಅಲ್ಲಾಹನ ನಾಮದಿಂದ.', translator: 'Muhammad Hamza Batur (Rowwad Translation Center)' },
};

async function withServer(t, fn) {
  const server = app.listen(0);
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const { port } = server.address();
  return fn(`http://127.0.0.1:${port}`);
}

function stubConnectionReady(t) {
  const descriptor = Object.getOwnPropertyDescriptor(mongoose.connection, 'readyState');
  Object.defineProperty(mongoose.connection, 'readyState', { configurable: true, get: () => 1 });
  t.after(() => {
    if (descriptor) Object.defineProperty(mongoose.connection, 'readyState', descriptor);
    else delete mongoose.connection.readyState;
  });
}

function makeLeanChain(result) {
  return {
    select() { return this; },
    sort() { return this; },
    limit() { return this; },
    populate() { return this; },
    lean: async () => result,
  };
}

test('database schemas include Surah, Ayah, Language, Translator, Source, and duplicate-prevention indexes', () => {
  assert.ok(Translation.schema.path('surahNumber'), 'Translation must include surahNumber');
  assert.ok(Translation.schema.path('ayahNumber'), 'Translation must include ayahNumber');
  assert.ok(Translation.schema.path('language'), 'Translation must include language');
  assert.ok(Translation.schema.path('text'), 'Translation must include text');
  assert.ok(Translation.schema.path('translator'), 'Translation must include translator');
  assert.ok(Translation.schema.path('source'), 'Translation must include source');

  const translationIndexes = Translation.schema.indexes();
  assert.ok(
    translationIndexes.some(([fields, opts]) => fields.ayahId === 1 && fields.language === 1 && fields.sourceId === 1 && fields.contentVersion === 1 && opts.unique),
    'Translation schema must uniquely index ayahId + language + sourceId + contentVersion',
  );
  assert.ok(
    translationIndexes.some(([fields, opts]) => fields.surahNumber === 1 && fields.ayahNumber === 1 && fields.language === 1 && fields.sourceId === 1 && opts.unique),
    'Translation schema must uniquely index surahNumber + ayahNumber + language + sourceId',
  );

  const sourceIndexes = ContentSource.schema.indexes();
  assert.ok(
    sourceIndexes.some(([fields, opts]) => fields.name === 1 && fields.language === 1 && fields.version === 1 && opts.unique),
    'ContentSource schema must uniquely index name + language + version',
  );

  for (const Model of [AyahMeaning, Tafsir, WordByWordTranslation, AyahAudio]) {
    assert.ok(Model.schema.path('surahNumber'), `${Model.modelName} must include surahNumber`);
    assert.ok(Model.schema.path('ayahNumber'), `${Model.modelName} must include ayahNumber`);
    assert.ok(Model.schema.path('languageId'), `${Model.modelName} must include languageId`);
    const indexes = Model.schema.indexes();
    assert.ok(
      indexes.some(([fields, opts]) => fields.ayahId === 1 && fields.language === 1 && fields.sourceId === 1 && opts.unique),
      `${Model.modelName} must prevent duplicate records per ayah, language, and source`,
    );
  }
});

test('syncAyahAndLanguageRefs rejects mismatched Surah/Ayah coordinates', async (t) => {
  stubConnectionReady(t);
  const ayahId = new mongoose.Types.ObjectId();
  const originalFindById = Ayah.findById;
  Ayah.findById = () => makeLeanChain({ _id: ayahId, surahNumber: 1, ayahNumber: 1 });
  t.after(() => { Ayah.findById = originalFindById; });

  await assert.rejects(
    () => syncAyahAndLanguageRefs({
      ayahId,
      surahNumber: 2,
      ayahNumber: 1,
      isNew: true,
      isModified: () => true,
    }),
    /does not match Ayah 1:1/,
  );
});

test('buildArabicSearchRegex matches Uthmani text without PCRE2-unsupported \\u escapes', () => {
  const regex = buildArabicSearchRegex('الرحمن');
  assert.ok(regex instanceof RegExp);
  assert.equal(regex.source.includes('\\u'), false);
  assert.equal(regex.test(ARABIC_BISMILLAH), true);
  assert.equal(buildArabicSearchRegex('بسم الله').test(ARABIC_BISMILLAH), true);
});

test('GET /api/languages returns all seven supported languages including Kannada with RTL/LTR metadata', async (t) => {
  await withServer(t, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/languages`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.success, true);
    const byCode = new Map(body.data.map((row) => [row.code, row]));
    assert.deepEqual([...byCode.keys()].sort(), ['en', 'hi', 'kn', 'ml', 'ta', 'te', 'ur']);
    assert.equal(byCode.get('ur').direction, 'rtl');
    assert.equal(byCode.get('te').direction, 'ltr');
    assert.equal(byCode.get('en').direction, 'ltr');
    assert.equal(byCode.get('kn').direction, 'ltr');
  });
});

test('attachTranslationsToAyahs preserves Arabic, rejects mismatched refs, and never fakes missing languages', async (t) => {
  const ayah1Id = new mongoose.Types.ObjectId();
  const ayah2Id = new mongoose.Types.ObjectId();
  const ayahs = [
    { _id: ayah1Id, stableId: '1:1', surahNumber: 1, ayahNumber: 1, arabicText: ARABIC_BISMILLAH, juzNumbers: [1] },
    { _id: ayah2Id, stableId: '1:2', surahNumber: 1, ayahNumber: 2, arabicText: 'ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَـٰلَمِينَ', juzNumbers: [1] },
  ];

  const originalFind = Translation.find;
  t.after(() => { Translation.find = originalFind; });

  Translation.find = (query) => {
    assert.equal(query.status, 'published');
    if (query.language === 'te') {
      return makeLeanChain([
        {
          ayahId: ayah1Id,
          surahNumber: 1,
          ayahNumber: 1,
          language: 'te',
          contentVersion: '1.0.9',
          text: SAMPLE_BY_LANG.te.text,
          translator: SAMPLE_BY_LANG.te.translator,
          source: 'QuranEnc',
          status: 'published',
          sourceId: { name: 'Telugu Translation', translator: SAMPLE_BY_LANG.te.translator, sourceUrl: 'https://quranenc.com', version: '1.0.9', license: 'Free' },
        },
        {
          ayahId: ayah2Id,
          surahNumber: 99,
          ayahNumber: 2,
          language: 'te',
          contentVersion: '1.0.9',
          text: 'Mismatched verse',
          status: 'published',
        },
      ]);
    }
    return makeLeanChain([]);
  };

  const teResult = await attachTranslationsToAyahs(ayahs, 'te');
  assert.equal(teResult[0].arabicText, ARABIC_BISMILLAH);
  assert.equal(teResult[0].translation.text, SAMPLE_BY_LANG.te.text);
  assert.equal(teResult[0].translation.translator, SAMPLE_BY_LANG.te.translator);
  assert.equal(teResult[0].translation.language, 'te');
  assert.equal(teResult[1].translation, null);

  const knResult = await attachTranslationsToAyahs(ayahs, 'kn');
  assert.equal(knResult[0].arabicText, ARABIC_BISMILLAH);
  assert.equal(knResult[0].translation, null);
  assert.equal(knResult[1].translation, null);
});

test('translation endpoints return all 7 languages, support GET /api/translations/:surah/:ayah?language=..., and never default to Urdu', async (t) => {
  stubConnectionReady(t);
  const ayahId = new mongoose.Types.ObjectId();
  const sampleAyah = {
    _id: ayahId,
    stableId: '1:1',
    surahNumber: 1,
    ayahNumber: 1,
    arabicText: ARABIC_BISMILLAH,
    juzNumbers: [1],
  };

  const orig = {
    surahFindOne: Surah.findOne,
    surahFind: Surah.find,
    ayahFind: Ayah.find,
    ayahFindOne: Ayah.findOne,
    ayahFindById: Ayah.findById,
    juzFindOne: Juz.findOne,
    langFind: Language.find,
    transFind: Translation.find,
  };
  t.after(() => {
    Surah.findOne = orig.surahFindOne;
    Surah.find = orig.surahFind;
    Ayah.find = orig.ayahFind;
    Ayah.findOne = orig.ayahFindOne;
    Ayah.findById = orig.ayahFindById;
    Juz.findOne = orig.juzFindOne;
    Language.find = orig.langFind;
    Translation.find = orig.transFind;
  });

  Language.find = () => makeLeanChain([
    { code: 'en', name: 'English', englishName: 'English', direction: 'ltr', enabled: true },
    { code: 'te', name: 'తెలుగు', englishName: 'Telugu', direction: 'ltr', enabled: true },
    { code: 'ur', name: 'اردو', englishName: 'Urdu', direction: 'rtl', enabled: true },
    { code: 'hi', name: 'हिन्दी', englishName: 'Hindi', direction: 'ltr', enabled: true },
    { code: 'ta', name: 'தமிழ்', englishName: 'Tamil', direction: 'ltr', enabled: true },
    { code: 'ml', name: 'മലയാളം', englishName: 'Malayalam', direction: 'ltr', enabled: true },
    { code: 'kn', name: 'ಕನ್ನಡ', englishName: 'Kannada', direction: 'ltr', enabled: true },
  ]);
  Surah.findOne = () => makeLeanChain({ number: 1, arabicName: 'الفاتحة', transliteration: 'Al-Fatihah', ayahCount: 1 });
  Surah.find = () => makeLeanChain([{ number: 1, arabicName: 'الفاتحة', transliteration: 'Al-Fatihah' }]);
  Ayah.find = () => makeLeanChain([sampleAyah]);
  Ayah.findOne = () => makeLeanChain(sampleAyah);
  Ayah.findById = () => makeLeanChain(sampleAyah);
  Juz.findOne = () => makeLeanChain({
    number: 1,
    start: { surahNumber: 1, ayahNumber: 1 },
    end: { surahNumber: 1, ayahNumber: 1 },
    ayahCount: 1,
    ayahs: [sampleAyah, { ...sampleAyah }],
  });

  let hideKannada = false;
  Translation.find = (query) => {
    if (hideKannada && query.language === 'kn') return makeLeanChain([]);
    const sample = SAMPLE_BY_LANG[query.language];
    if (!sample) return makeLeanChain([]);
    return makeLeanChain([{
      _id: new mongoose.Types.ObjectId(),
      ayahId,
      surahNumber: 1,
      ayahNumber: 1,
      language: query.language,
      contentVersion: '1.0',
      text: sample.text,
      translator: sample.translator,
      source: `QuranEnc (${query.language})`,
      status: 'published',
      sourceId: {
        name: `QuranEnc (${query.language})`,
        translator: sample.translator,
        sourceUrl: 'https://quranenc.com',
        version: '1.0',
        license: 'Free Electronic Reference',
      },
    }]);
  };

  await withServer(t, async (baseUrl) => {
    // 1. Default without ?language defaults to 'en', NOT 'ur'
    const defaultRes = await fetch(`${baseUrl}/api/translations/1/1`);
    assert.equal(defaultRes.status, 200);
    const defaultBody = await defaultRes.json();
    assert.equal(defaultBody.data.language, 'en');
    assert.equal(defaultBody.data.text, SAMPLE_BY_LANG.en.text);

    // 2. All 7 languages via GET /api/translations/:surah/:ayah?language=<code>
    for (const code of ['en', 'te', 'ur', 'hi', 'ta', 'ml', 'kn']) {
      const res = await fetch(`${baseUrl}/api/translations/1/1?language=${code}`);
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.data.language, code);
      assert.equal(body.data.arabicText, ARABIC_BISMILLAH);
      assert.equal(body.data.text, SAMPLE_BY_LANG[code].text);
      assert.equal(body.data.translator, SAMPLE_BY_LANG[code].translator);
    }

    // 3. Surah Ayahs with ?language=kn
    const knSurah = await fetch(`${baseUrl}/api/surahs/1/ayahs?language=kn`);
    assert.equal(knSurah.status, 200);
    const knSurahBody = await knSurah.json();
    assert.equal(knSurahBody.data[0].translation.text, SAMPLE_BY_LANG.kn.text);

    // 4. Juz deduplicates Ayahs and supports ?language=te
    const teJuz = await fetch(`${baseUrl}/api/juz/1?language=te`);
    assert.equal(teJuz.status, 200);
    const teJuzBody = await teJuz.json();
    assert.equal(teJuzBody.data.ayahs.length, 1);
    assert.equal(teJuzBody.data.ayahs[0].translation.text, SAMPLE_BY_LANG.te.text);

    // 5. Missing Kannada translation handled individually (404, no Urdu or English fallback)
    hideKannada = true;
    const missingKn = await fetch(`${baseUrl}/api/translations/1/1?language=kn`);
    assert.equal(missingKn.status, 404);
    assert.equal((await missingKn.json()).error.code, 'TRANSLATION_UNAVAILABLE');

    const missingById = await fetch(`${baseUrl}/api/translations/${ayahId}?language=kn`);
    assert.equal(missingById.status, 404);
    assert.equal((await missingById.json()).error.code, 'TRANSLATION_UNAVAILABLE');

    // 6. Invalid Ayah ID & invalid language validation
    const invalidId = await fetch(`${baseUrl}/api/translations/not-an-object-id?language=en`);
    assert.equal(invalidId.status, 400);
    assert.equal((await invalidId.json()).error.code, 'INVALID_AYAH_ID');

    const badLang = await fetch(`${baseUrl}/api/translations/1/1?language=fr`);
    assert.equal(badLang.status, 422);
    assert.equal((await badLang.json()).error.code, 'UNSUPPORTED_LANGUAGE');

    // 7. Search & by-references
    const searchRes = await fetch(`${baseUrl}/api/ayahs/search?q=1:1&language=hi`);
    assert.equal(searchRes.status, 200);
    const searchBody = await searchRes.json();
    assert.equal(searchBody.data.ayahs[0].translation.text, SAMPLE_BY_LANG.hi.text);

    const refsRes = await fetch(`${baseUrl}/api/ayahs/by-references?refs=1:1,1:1&language=ta`);
    assert.equal(refsRes.status, 200);
    const refsBody = await refsRes.json();
    assert.equal(refsBody.data.length, 1);
    assert.equal(refsBody.data[0].translation.text, SAMPLE_BY_LANG.ta.text);
  });
});
