# Verified translation import

No Quran translation datasets are included in this repository. Do not use generated text or publish a translation unless its source permits redistribution and its alignment has been checked.

Prepare one JSON file per language, with exactly 6,236 records. Use each database Ayah's existing `stableId` and include its matching `surahNumber` and `ayahNumber`. The importer verifies the full Arabic corpus, references, duplicates, and required provenance before writing any translation records. It never changes Arabic Ayah records.

```json
{
  "manifest": {
    "language": "te",
    "name": "Translator and edition name",
    "sourceUrl": "https://source.example/edition",
    "version": "edition-version",
    "license": "license identifier and terms",
    "permissionEvidence": "URL or documented redistribution permission",
    "verifiedBy": "reviewer name",
    "verifiedAt": "2026-01-01T00:00:00.000Z"
  },
  "records": [
    { "stableId": "existing-id-from-Ayah", "surahNumber": 1, "ayahNumber": 1, "text": "licensed human translation text" }
  ]
}
```

Run `npm run import:translations -- /path/to/edition.json` from `backend/` for each language code `ur`, `en`, `te`, `ta`, `ml`, or `hi`. Imported entries are marked `pending_review`. After a bilingual reviewer verifies the edition, the review workflow must publish them (`status: published`, `approvedAt`, `publishedAt`, and reviewer) for public APIs to return them. The UI and APIs intentionally show an unavailable state for missing or unpublished translations.
