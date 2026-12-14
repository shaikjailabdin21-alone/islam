# Verified Quran Translation Sources

All translation datasets imported into MongoDB for QuranVerse 30 are retrieved from official, human-translated, versioned editions published by [QuranEnc.com](https://quranenc.com) (Encyclopedia of the Noble Qur'an). Original Arabic Uthmani text (`tanzil.net` v1.1) is stored separately in `ayahs` and is never modified.

| Language | Code | Edition ID | Version | Translator / Author | Source URL | License / Terms |
| --- | --- | --- | --- | --- | --- | --- |
| English | `en` | `english_rwwad` | `1.0.22` | Rowwad Translation Center | https://quranenc.com/en/browse/english_rwwad | Free Electronic Reference (attribution required, no textual alteration) |
| Telugu | `te` | `telugu_muhammad` | `1.0.9` | Abdurrahim ibn Muhammad | https://quranenc.com/en/browse/telugu_muhammad | Free Electronic Reference (attribution required, no textual alteration) |
| Urdu | `ur` | `urdu_junagarhi` | `1.1.3` | Muhammad Ibrahim Junagarhi | https://quranenc.com/en/browse/urdu_junagarhi | Free Electronic Reference (attribution required, no textual alteration) |
| Hindi | `hi` | `hindi_omari` | `1.1.5` | Azizul Haq Al-Omari | https://quranenc.com/en/browse/hindi_omari | Free Electronic Reference (attribution required, no textual alteration) |
| Tamil | `ta` | `tamil_omar` | `1.0.4` | Shaykh Omar Sharif ibn Abdussalam | https://quranenc.com/en/browse/tamil_omar | Free Electronic Reference (attribution required, no textual alteration) |
| Malayalam | `ml` | `malayalam_kunhi` | `1.0.3` | Abdul Hamid Haidar Al-Madani and Kunhi Muhammad | https://quranenc.com/en/browse/malayalam_kunhi | Free Electronic Reference (attribution required, no textual alteration) |
| Kannada | `kn` | `kannada_hamza` | `1.0.3` | Muhammad Hamza Batur (Rowwad Translation Center) | https://quranenc.com/en/browse/kannada_hamza | Free Electronic Reference (attribution required, no textual alteration) |

To re-verify or re-import from `backend/`:

```bash
npm run import:quranenc
```
