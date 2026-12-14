# API

All API responses use `{ success, message, data }`; errors use `{ success:false, message, error:{code} }`.

- `GET /api/health`
- `GET /api/languages`
- `GET /api/surahs`, `GET /api/surahs/:number`
- `GET /api/juz`, `GET /api/juz/:number`
- `GET /api/ayah/:surahNumber/:ayahNumber`
- `GET /api/translations/coverage`
- `GET /api/translations/:ayahId?lang=en`
- `GET /api/explanations/ayah/:surahNumber/:ayahNumber?lang=te`
- `GET /api/tafsir/:ayahId?lang=te`

Explanations and Tafsir return a clear unavailable response until verified content storage exists. User authentication and privileged admin write routes are not yet implemented.
