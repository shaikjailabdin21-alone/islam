/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../services/api', () => ({
  default: {
    get: vi.fn(),
    patch: vi.fn().mockResolvedValue({ data: { success: true } }),
  },
}));

import api from '../services/api';
import App from '../App.jsx';

const ARABIC_BISMILLAH = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ';
const TRANSLATIONS = {
  en: {
    text: 'In the name of Allah, the Most Compassionate, the Most Merciful.',
    language: 'en',
    translator: 'Rowwad Translation Center',
    source: { name: 'QuranEnc English', license: 'Free Electronic Reference' },
  },
  te: {
    text: 'అనంత కరుణామయుడు అపార కరుణా ప్రదాత అయిన అల్లాహ్ పేరుతో',
    language: 'te',
    translator: 'Abdurrahim ibn Muhammad',
    source: { name: 'QuranEnc Telugu', license: 'Free Electronic Reference' },
  },
  ur: {
    text: 'شروع کرتا ہوں اللہ تعالیٰ کے نام سے جو بڑا مہربان نہایت رحم واﻻ ہے۔',
    language: 'ur',
    translator: 'Muhammad Ibrahim Junagarhi',
    source: { name: 'QuranEnc Urdu', license: 'Free Electronic Reference' },
  },
  hi: {
    text: 'अल्लाह के नाम से, जो अत्यंत दयावान्, असीम दया वाला है।',
    language: 'hi',
    translator: 'Azizul Haq Al-Omari',
    source: { name: 'QuranEnc Hindi', license: 'Free Electronic Reference' },
  },
  ta: {
    text: 'பேரருளாளன் பேரன்பாளன் அல்லாஹ்வின் பெயரால்.',
    language: 'ta',
    translator: 'Shaykh Omar Sharif ibn Abdussalam',
    source: { name: 'QuranEnc Tamil', license: 'Free Electronic Reference' },
  },
  ml: {
    text: 'പരമകാരുണികനും കരുണാനിധിയുമായ അല്ലാഹുവിന്റെ തിരുനാമത്തില്‍',
    language: 'ml',
    translator: 'Abdul Hamid Haidar Al-Madani and Kunhi Muhammad',
    source: { name: 'QuranEnc Malayalam', license: 'Free Electronic Reference' },
  },
  kn: {
    text: 'ಪರಮ ದಯಾಮಯನೂ ಕರುಣಾನಿಧಿಯೂ ಆದ ಅಲ್ಲಾಹನ ನಾಮದಿಂದ.',
    language: 'kn',
    translator: 'Muhammad Hamza Batur',
    source: { name: 'QuranEnc Kannada', license: 'Free Electronic Reference' },
  },
};

function makeAyah(lang = 'en', unavailableLangs = []) {
  return {
    _id: 'ayah-1-1',
    stableId: '1:1',
    surahNumber: 1,
    ayahNumber: 1,
    arabicText: ARABIC_BISMILLAH,
    juzNumbers: [1],
    translationLanguage: lang,
    translation: unavailableLangs.includes(lang) ? null : (TRANSLATIONS[lang] || null),
  };
}

function getLangFromUrl(path) {
  const query = path.split('?')[1] || '';
  const params = new URLSearchParams(query);
  return params.get('language') || params.get('lang') || 'en';
}

describe('Arabic + 7-language verified translations across all Quran sections', () => {
  let host;
  let root;
  let unavailableLangs;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    unavailableLangs = [];
    const store = new Map();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (key) => store.get(key) ?? null,
        setItem: (key, val) => { store.set(key, String(val)); },
        clear: () => store.clear(),
      },
    });
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);

    api.get.mockImplementation(async (path) => {
      if (path === '/auth/me') throw new Error('anonymous');
      const lang = getLangFromUrl(path);
      if (path === '/surahs') {
        return { data: { data: [{ number: 1, arabicName: 'الفاتحة', transliteration: 'Al-Fatihah', ayahCount: 1 }] } };
      }
      if (path === '/surahs/1') {
        return { data: { data: { number: 1, arabicName: 'الفاتحة', transliteration: 'Al-Fatihah', ayahCount: 1 } } };
      }
      if (path.startsWith('/surahs/1/ayahs')) {
        return { data: { data: [makeAyah(lang, unavailableLangs)] } };
      }
      if (path.startsWith('/juz/1')) {
        return {
          data: {
            data: {
              number: 1,
              start: { surahNumber: 1, ayahNumber: 1 },
              end: { surahNumber: 1, ayahNumber: 1 },
              ayahCount: 1,
              ayahs: [makeAyah(lang, unavailableLangs)],
            },
          },
        };
      }
      if (path.startsWith('/ayah/1/1')) {
        const { translation, translationLanguage, ...rawAyah } = makeAyah(lang, unavailableLangs);
        return { data: { data: rawAyah } };
      }
      if (path.startsWith('/translations/ayah-1-1') || path.startsWith('/translations/1/1')) {
        const entry = unavailableLangs.includes(lang) ? null : TRANSLATIONS[lang];
        if (!entry) {
          const err = new Error('Not found');
          err.response = { status: 404 };
          throw err;
        }
        return {
          data: {
            data: {
              text: entry.text,
              language: entry.language,
              translator: entry.translator,
              sourceId: entry.source,
            },
          },
        };
      }
      if (path.startsWith('/ayahs/search')) {
        return {
          data: {
            data: {
              query: '1:1',
              language: lang,
              surahs: [],
              ayahs: [{ ...makeAyah(lang, unavailableLangs), surah: { number: 1, arabicName: 'الفاتحة', transliteration: 'Al-Fatihah' } }],
            },
          },
        };
      }
      if (path.startsWith('/ayahs/by-references')) {
        return { data: { data: [makeAyah(lang, unavailableLangs)] } };
      }
      return { data: { data: { items: [] } } };
    });
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.clearAllMocks();
  });

  async function selectContentLanguage(code) {
    const contentSelect = host.querySelectorAll('select')[1];
    await act(async () => {
      contentSelect.value = code;
      contentSelect.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 0));
    });
  }

  async function selectUiLanguage(code) {
    const uiSelect = host.querySelectorAll('select')[0];
    await act(async () => {
      uiSelect.value = code;
      uiSelect.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 0));
    });
  }

  it('displays Arabic RTL first and updates only translation across all 7 languages (EN, TE, UR, HI, TA, ML, KN) without page reload', async () => {
    await act(async () => {
      root.render(<MemoryRouter initialEntries={['/surah/1']}><App /></MemoryRouter>);
      await new Promise((r) => setTimeout(r, 0));
    });

    const row = host.querySelector('.surah-ayah-row');
    expect(host.querySelectorAll('.surah-ayah-row')).toHaveLength(1);
    expect(row.querySelector('[lang="ar"]')?.getAttribute('dir')).toBe('rtl');
    expect(row.querySelector('[lang="ar"]')?.textContent).toBe(ARABIC_BISMILLAH);

    for (const [code, expectedDir] of [['en', 'ltr'], ['te', 'ltr'], ['ur', 'rtl'], ['hi', 'ltr'], ['ta', 'ltr'], ['ml', 'ltr'], ['kn', 'ltr']]) {
      await selectContentLanguage(code);
      expect(row.querySelector('[lang="ar"]')?.textContent).toBe(ARABIC_BISMILLAH);
      const transEl = row.querySelector('.ayah-translation');
      expect(transEl?.getAttribute('lang')).toBe(code);
      expect(transEl?.getAttribute('dir')).toBe(expectedDir);
      expect(transEl?.textContent).toContain(TRANSLATIONS[code].text);
      expect(transEl?.textContent).toContain(TRANSLATIONS[code].translator);
    }

    // Interface language (Urdu RTL) stays independent from Quran translation language (Kannada LTR)
    await selectUiLanguage('ur');
    await selectContentLanguage('kn');
    expect(document.documentElement.lang).toBe('ur');
    expect(document.documentElement.dir).toBe('rtl');
    expect(row.querySelector('.ayah-translation')?.getAttribute('lang')).toBe('kn');
    expect(row.querySelector('.ayah-translation')?.getAttribute('dir')).toBe('ltr');

    // Missing translation for a specific language shows clear message without falling back to Urdu or English
    await selectUiLanguage('en');
    unavailableLangs = ['ta'];
    await selectContentLanguage('ta');
    expect(row.querySelector('[lang="ar"]')?.textContent).toBe(ARABIC_BISMILLAH);
    expect(row.querySelector('.ayah-translation')).toBeNull();
    expect(row.querySelector('.translation-unavailable')?.textContent).toContain('Verified translation is unavailable in this language.');
    expect(row.textContent).not.toContain(TRANSLATIONS.ur.text);
    expect(row.textContent).not.toContain(TRANSLATIONS.en.text);
  });

  it('displays Arabic + Kannada/Telugu/English and handles missing translations on Juz reading', async () => {
    await act(async () => {
      root.render(<MemoryRouter initialEntries={['/juz/1']}><App /></MemoryRouter>);
      await new Promise((r) => setTimeout(r, 0));
    });

    const card = host.querySelector('.juz-ayah-card');
    expect(card?.querySelector('[lang="ar"]')?.textContent).toBe(ARABIC_BISMILLAH);
    expect(card?.querySelector('.ayah-translation')?.textContent).toContain(TRANSLATIONS.en.text);

    await selectContentLanguage('kn');
    expect(host.querySelectorAll('.juz-ayah-card')).toHaveLength(1);
    expect(host.querySelector('.juz-ayah-card [lang="ar"]')?.textContent).toBe(ARABIC_BISMILLAH);
    expect(host.querySelector('.juz-ayah-card .ayah-translation')?.textContent).toContain(TRANSLATIONS.kn.text);

    await selectContentLanguage('te');
    expect(host.querySelector('.juz-ayah-card .ayah-translation')?.textContent).toContain(TRANSLATIONS.te.text);
  });

  it('displays Arabic + selected translation on Search results, Bookmarks, Reading History, and Single Ayah page', async () => {
    localStorage.setItem('qv-bookmarks', JSON.stringify(['1:1']));
    localStorage.setItem('qv-history', JSON.stringify(['1:1']));
    localStorage.setItem('qv-content-lang', 'kn');

    // 1. Search results
    await act(async () => {
      root.render(<MemoryRouter initialEntries={['/ayah-explorer']}><App /></MemoryRouter>);
      await new Promise((r) => setTimeout(r, 0));
    });
    const input = host.querySelector('input[aria-label="Search Ayah or translation"]');
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '1:1');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      host.querySelector('form[role="search"]').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(host.querySelector('.search-ayah-card [lang="ar"]')?.textContent).toBe(ARABIC_BISMILLAH);
    expect(host.querySelector('.search-ayah-card .ayah-translation')?.textContent).toContain(TRANSLATIONS.kn.text);

    // 2. Bookmarks
    await act(async () => {
      host.querySelector('nav a[href="/bookmarks"]').click();
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(host.querySelector('.juz-ayah-card [lang="ar"]')?.textContent).toBe(ARABIC_BISMILLAH);
    expect(host.querySelector('.juz-ayah-card .ayah-translation')?.textContent).toContain(TRANSLATIONS.kn.text);

    // 3. Reading History
    await act(async () => {
      host.querySelector('nav a[href="/history"]').click();
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(host.querySelector('.juz-ayah-card [lang="ar"]')?.textContent).toBe(ARABIC_BISMILLAH);
    expect(host.querySelector('.juz-ayah-card .ayah-translation')?.textContent).toContain(TRANSLATIONS.kn.text);

    // 4. Single Ayah detail and live language switching
    await act(async () => {
      host.querySelector('.juz-ayah-card a[href="/ayah/1/1"]').click();
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(host.querySelector('.ayah-detail-ar')?.textContent).toBe(ARABIC_BISMILLAH);
    expect(host.querySelector('.ayah-translation')?.textContent).toContain(TRANSLATIONS.kn.text);

    await selectContentLanguage('te');
    expect(host.querySelector('.ayah-detail-ar')?.textContent).toBe(ARABIC_BISMILLAH);
    expect(host.querySelector('.ayah-translation')?.textContent).toContain(TRANSLATIONS.te.text);
  });
});
