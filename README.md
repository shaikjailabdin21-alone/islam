# QuranVerse 30

A text-only multilingual Quran reading platform with an emerald and antique-gold interface, centralized Express API, strict CORS allowlist, and Mongoose content models.

## Start

- `npm install`
- `npm install --prefix backend`
- `npm install --prefix frontend`
- Copy `backend/.env.example` to `backend/.env`; run MongoDB locally.
- `npm run dev` (web on 5173, API on 5000)

Use `npm run dev:backend` and `npm run dev:frontend` separately if preferred. `GET /api/health` verifies the API process.

## Import the Quran text and Juz

The supplied source is Tanzil Quran Text (Uthmani, Version 1.1), under CC BY 3.0. Keep its copyright block with source copies; the website credits Tanzil and links to [tanzil.net](https://tanzil.net).

Configure `MONGODB_URI`, then run `npm run import:quran -- /path/to/quran-uthmani.xml` from `backend/` (the default input is `/home/jailabdin/Downloads/quran-uthmani.xml`). The importer verifies 114 Surahs, all 6,236 Ayahs, and all verse mappings before writing anything. Upserts keyed by Surah/Ayah make repeated imports safe. It imports Arabic Surah names and Ayah text without normalizing or rewriting the text.

Juz starts follow Quran Foundation's [Juz API metadata](https://api-docs.quran.com/docs/content_apis_versioned/4.0.0/list-juzs/) and are cross-referenced with the [Quranic Universal Library metadata guide](https://qul.tarteel.ai/resources/quran-metadata/juz?tab=docs). The importer derives each end from the next verified start and the complete Surah/Ayah sequence. Its validation report is written to `backend/data/juz-validation-report.json`, including source hash, ranges, totals, and any missing, duplicate, or incorrectly mapped Ayahs.

Public endpoints: `GET /api/juz` lists the 30 ranges; `GET /api/juz/:number` returns the range and complete ordered Arabic Ayah content. The React reader is available at `/juz` and `/juz/:number`.

The six interface languages are supported; Urdu is RTL. Only published translation records are exposed publicly. AI translations must remain drafts until qualified review and approval.

## Current implementation boundary

The reader shell, language direction, Surah listing integration, basic public API and data models are in place. Authentication, admin workflows, source-aware import/backup, AI batch generation, explanations/Tafsir storage, bookmarks/history, and deployment-grade test coverage remain to be built. See `docs/`.
