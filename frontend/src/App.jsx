import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Route, Routes, useParams } from 'react-router-dom';
import {
  BookOpen,
  Compass,
  Search,
  Globe2,
  Bookmark,
  Clock,
  Menu,
  ArrowRight,
  BookMarked,
  X,
  Sun,
  Moon,
  UserCircle,
  Home as HomeIcon,
  GraduationCap,
  Info,
} from 'lucide-react';
import api from './services/api';
import { AyahDisplay, LanguageSelector } from './components/AyahContent';
import { isSupportedLanguage, languages } from './utils/languages';
import { translate } from './utils/i18n';

const LanguageContext = createContext({
  lang: 'en',
  contentLang: 'en',
  setContentLang: () => {},
  t: (key) => translate('en', key),
});
const useLanguage = () => useContext(LanguageContext);

function mergeTranslationsPreservingArabic(previousAyahs, incomingAyahs) {
  if (!Array.isArray(previousAyahs) || previousAyahs.length === 0) return incomingAyahs;
  const byKey = new Map(
    (incomingAyahs || []).map((item) => [item.stableId || `${item.surahNumber}:${item.ayahNumber}`, item]),
  );
  return previousAyahs.map((prev) => {
    const key = prev.stableId || `${prev.surahNumber}:${prev.ayahNumber}`;
    const match = byKey.get(key);
    return {
      ...prev,
      translationLanguage: match?.translationLanguage || prev.translationLanguage,
      translation: match ? (match.translation ?? null) : null,
    };
  });
}

function parseRefsFromStorage(storageKey) {
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey) || '[]');
    return Array.isArray(raw) ? raw.filter((v) => typeof v === 'string' && /^\d+:\d+$/.test(v)) : [];
  } catch {
    return [];
  }
}

function useAyahRefsData(refs, contentLang) {
  const [ayahsByRef, setAyahsByRef] = useState({});
  const [loading, setLoading] = useState(false);
  const [translationLoading, setTranslationLoading] = useState(false);
  const [error, setError] = useState(false);
  const refsKey = refs.join(',');

  useEffect(() => {
    let active = true;
    if (!refs.length) {
      setAyahsByRef({});
      setLoading(false);
      setTranslationLoading(false);
      setError(false);
      return undefined;
    }

    const hasCachedArabic = refs.every((ref) => ayahsByRef[ref]?.arabicText);
    if (hasCachedArabic) {
      setTranslationLoading(true);
    } else {
      setLoading(true);
    }
    setError(false);

    api
      .get(`/ayahs/by-references?refs=${encodeURIComponent(refsKey)}&lang=${contentLang}`)
      .then(async (response) => {
        if (!active) return;
        const rows = response.data?.data;
        if (Array.isArray(rows)) {
          setAyahsByRef((prev) => {
            const next = {};
            for (const row of rows) {
              const key = row.stableId || `${row.surahNumber}:${row.ayahNumber}`;
              const existing = prev[key];
              next[key] = existing?.arabicText
                ? {
                    ...existing,
                    translationLanguage: row.translationLanguage || contentLang,
                    translation: row.translation ?? null,
                    surah: row.surah || existing.surah,
                  }
                : row;
            }
            return next;
          });
          return;
        }

        // Fallback when running against minimal endpoint mocks or partial APIs.
        const resolved = await Promise.all(
          refs.map(async (ref) => {
            const [s, a] = ref.split(':');
            try {
              const res = await api.get(`/ayah/${s}/${a}`);
              return [ref, res.data?.data || null];
            } catch {
              return [ref, null];
            }
          }),
        );
        if (!active) return;
        setAyahsByRef((prev) => {
          const next = {};
          for (const [ref, row] of resolved) {
            if (row) next[ref] = prev[ref]?.arabicText ? { ...prev[ref], ...row, arabicText: prev[ref].arabicText } : row;
          }
          return next;
        });
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          setTranslationLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [refsKey, contentLang]);

  return { ayahsByRef, loading, translationLoading, error };
}

function Header({ lang, setLang }) {
  const [dark, setDark] = useState(localStorage.getItem('qv-theme') !== 'light');
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    localStorage.setItem('qv-theme', dark ? 'dark' : 'light');
  }, [dark]);
  return (
    <header className="nav">
      <Link className="brand" to="/">
        <span className="brand-mark">
          <img src="/quranverse-logo.svg" alt="" />
        </span>
        <span>
          QuranVerse <b>30</b>
        </span>
      </Link>
      <div className="nav-actions">
        <Link className="nav-tool" to="/ayah-explorer" aria-label="Search Quran">
          <Search size={18} />
        </Link>
        <button className="nav-tool" aria-label="Toggle dark or light theme" onClick={() => setDark(!dark)}>
          {dark ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        <LanguageSelector
          className="language"
          icon={<Globe2 size={16} />}
          label={`${translate(lang, 'language')}:`}
          ariaLabel={translate(lang, 'language')}
          value={lang}
          onChange={setLang}
        />
        <Link className="nav-tool profile-link" to="/profile" aria-label="User profile">
          <UserCircle size={19} />
        </Link>
      </div>
    </header>
  );
}

function Footer() {
  return (
    <footer>
      <Link className="brand" to="/">
        <span className="brand-mark">
          <img src="/quranverse-logo.svg" alt="" />
        </span>
        <span>
          QuranVerse <b>30</b>
        </span>
      </Link>
      <span>© UI/UX Designer "SHAIK.JAILABDIN"</span>
    </footer>
  );
}

function Sidebar() {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const items = [
    ['/', 'home', HomeIcon],
    ['/surahs', 'surah', BookMarked],
    ['/juz', 'juz', Compass],
    ['/bookmarks', 'bookmarks', Bookmark],
    ['/history', 'history', Clock],
    ['/learn', 'learn', GraduationCap],
    ['/about', 'about', Info],
  ];
  return (
    <>
      <button className="side-toggle" onClick={() => setOpen(!open)} aria-label="Toggle sidebar">
        {open ? <X /> : <Menu />}
      </button>
      <nav className={`app-sidebar ${open ? 'sidebar-open' : ''}`} aria-label="Primary">
        {items.map(([to, label, Icon]) => (
          <NavLink key={to} to={to} end={to === '/'} onClick={() => setOpen(false)}>
            <Icon size={18} />
            <span>{t(label)}</span>
          </NavLink>
        ))}
      </nav>
      {open && <button className="sidebar-backdrop" aria-label="Close sidebar" onClick={() => setOpen(false)} />}
    </>
  );
}

function getInitialLanguage(storageKey) {
  const stored = localStorage.getItem(storageKey);
  return isSupportedLanguage(stored) ? stored : 'en';
}

function App() {
  const [lang, setLang] = useState(() => getInitialLanguage('qv-lang'));
  const [contentLang, setContentLang] = useState(() => getInitialLanguage('qv-content-lang'));
  const rtl = lang === 'ur';

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = rtl ? 'rtl' : 'ltr';
    localStorage.setItem('qv-lang', lang);
  }, [lang, rtl]);

  useEffect(() => localStorage.setItem('qv-content-lang', contentLang), [contentLang]);

  useEffect(() => {
    let active = true;
    api
      .get('/auth/me')
      .then((r) => {
        if (active) {
          const u = r.data?.data;
          if (isSupportedLanguage(u?.preferredLanguage)) setLang(u.preferredLanguage);
          if (isSupportedLanguage(u?.preferredContentLanguage)) setContentLang(u.preferredContentLanguage);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const updateLang = (value) => {
    const next = isSupportedLanguage(value) ? value : 'en';
    setLang(next);
    api.patch('/auth/preferences', { preferredLanguage: next }).catch(() => {});
  };

  const updateContentLang = (value) => {
    const next = isSupportedLanguage(value) ? value : 'en';
    setContentLang(next);
    api.patch('/auth/preferences', { preferredContentLanguage: next }).catch(() => {});
  };

  return (
    <LanguageContext.Provider
      value={{
        lang,
        t: (key) => translate(lang, key),
        contentLang,
        setContentLang: updateContentLang,
      }}
    >
      <Header lang={lang} setLang={updateLang} />
      <LanguageSelector
        className="content-language"
        label={translate(lang, 'contentLanguage')}
        ariaLabel="Quran content language"
        value={contentLang}
        onChange={updateContentLang}
      />
      <Sidebar />
      <div className="app-main">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/quran" element={<Explore />} />
          <Route path="/explore" element={<Explore />} />
          <Route path="/surahs" element={<Explore />} />
          <Route path="/bookmarks" element={<BookmarkPage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/ayah-explorer" element={<AyahExplorerPage />} />
          <Route path="/juz" element={<JuzCatalogPage />} />
          <Route path="/juz/:number" element={<JuzPage />} />
          <Route path="/about" element={<About />} />
          <Route path="/tafsir" element={<TafsirPage />} />
          <Route path="/learn" element={<LearnPage />} />
          <Route path="/profile" element={<FeaturePage title="Your profile" text="Profile and account features are not available yet." />} />
          <Route path="/surah/:number" element={<SurahPage />} />
          <Route path="/ayah/:surahNumber/:ayahNumber" element={<AyahPage />} />
          <Route
            path="*"
            element={
              <main className="not-found">
                <h1>Page not found</h1>
                <Link className="button gold" to="/explore">
                  Explore the Quran
                </Link>
              </main>
            }
          />
        </Routes>
        <Footer />
      </div>
    </LanguageContext.Provider>
  );
}

function Home() {
  const { t } = useLanguage();
  return (
    <main id="home">
      <section className="hero">
        <div className="hero-pattern" />
        <div className="hero-content">
          <span className="eyebrow">
            <span /> {t('welcome')}
          </span>
          <h1>{t('heroTitle')}</h1>
          <p>{t('heroText')}</p>
          <div className="hero-actions">
            <Link className="button gold" to="/explore">
              <BookOpen size={18} /> {t('begin')} <ArrowRight size={17} />
            </Link>
            <Link className="button outline" to="/explore">
              {t('explore')}
            </Link>
          </div>
          <div className="hero-note">
            <span className="arabic-small">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</span>
            <span>In the name of Allah, the Most Compassionate, Most Merciful</span>
          </div>
        </div>
        <div className="hero-seal">
          <div className="seal-inner">
            <span>القرآن الكريم</span>
            <i>ٱلْقُرْآنُ ٱلْكَرِيمُ</i>
            <small>114 SURAHS · 30 JUZ</small>
          </div>
        </div>
        <div className="hero-bottom">
          <span>01 — BEGIN YOUR JOURNEY</span>
          <span>✳ &nbsp; A LIBRARY FOR EVERY HEART</span>
        </div>
      </section>
      <section className="home-explore">
        <h2>{t('ready')}</h2>
        <p>{t('browse')}</p>
        <Link className="button gold" to="/explore">
          {t('openExplore')} <ArrowRight size={17} />
        </Link>
      </section>
    </main>
  );
}

function Explore() {
  const { t } = useLanguage();
  const [surahs, setSurahs] = useState([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [tab] = useState('surahs');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api
      .get('/surahs')
      .then((r) => {
        if (!Array.isArray(r.data?.data)) throw new Error('The Quran catalog response was invalid.');
        if (active) setSurahs(r.data.data);
      })
      .catch((e) => {
        if (active) {
          setError(
            e.response?.data?.message ||
              (e.code === 'ERR_NETWORK'
                ? 'Could not load Quran catalog. Check the API connection or CORS settings.'
                : e.message || 'Could not load Quran catalog. Check the API connection.'),
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reload]);

  const filtered = surahs.filter((s) => `${s.number} ${s.arabicName} ${s.transliteration || ''}`.toLowerCase().includes(query.toLowerCase()));

  return (
    <main className="explore-page">
      <div className="explore-heading">
        <div>
          <span className="eyebrow dark">{t('readingSpace')}</span>
          <h1>{t('explore')}</h1>
          <p>{t('browse')}</p>
        </div>
        <Link className="button gold" to="/surah/1">
          {t('continue')} <ArrowRight size={16} />
        </Link>
      </div>
      <div className="dashboard dashboard-no-side">
        <section className="dashboard-content">
          {tab === 'surahs' ? (
            <>
              <div className="search-box">
                <Search size={19} />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('searchPlaceholder')} aria-label="Search Surah" />
              </div>
              <div className="list-title">
                <strong>{t('surahIndex')}</strong>
                <span>{filtered.length} of 114 · Arabic names and verified metadata</span>
              </div>
              {loading ? (
                <div className="notice">Loading Surah catalog…</div>
              ) : error ? (
                <div className="notice error">
                  <p>{error}</p>
                  <button onClick={() => setReload((v) => v + 1)}>
                    Try again
                  </button>
                </div>
              ) : filtered.length === 0 ? (
                <div className="notice">{query ? 'No Surahs match your search.' : 'Surah catalog is empty.'}</div>
              ) : (
                <div className="surah-grid">
                  {filtered.map((s) => (
                    <Link className="surah-card" key={s.number} to={`/surah/${s.number}`}>
                      <span className="number">{String(s.number).padStart(3, '0')}</span>
                      <span className="surah-name">
                        <b>{s.transliteration || `Surah ${s.number}`}</b>
                      </span>
                      <span className="surah-ar" lang="ar" dir="rtl">
                        {s.arabicName}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </>
          ) : tab === 'juz' ? (
            <Juz />
          ) : tab === 'ayah' ? (
            <AyahSearch surahs={surahs} />
          ) : (
            <Saved tab={tab} />
          )}
        </section>
      </div>
    </main>
  );
}

function JuzCatalogPage() {
  const { t } = useLanguage();
  return (
    <main className="explore-page juz-catalog-page">
      <div className="explore-heading">
        <div>
          <span className="eyebrow dark">{t('quranSections')}</span>
          <h1>{t('juzCatalog')}</h1>
          <p>{t('allThirty')}</p>
        </div>
      </div>
      <section className="dashboard-content">
        <Juz />
      </section>
    </main>
  );
}

function Juz() {
  const { t } = useLanguage();
  const [juz, setJuz] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api
      .get('/juz')
      .then((r) => {
        if (!Array.isArray(r.data?.data)) throw new Error('The Juz catalog response was invalid.');
        if (active) setJuz(r.data.data);
      })
      .catch((e) => {
        if (active) setError(e.response?.data?.message || e.message || 'Unable to load Juz catalog.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reload]);

  return loading ? (
    <div className="notice" role="status">
      {t('loadingJuz')}
    </div>
  ) : error ? (
    <div className="notice error" role="alert">
      <p>{error}</p>
      <button onClick={() => setReload((v) => v + 1)}>{t('tryAgain')}</button>
    </div>
  ) : juz.length === 0 ? (
    <div className="notice">{t('noJuz')}</div>
  ) : (
    <div className="juz-grid">
      {juz.map((info) => (
        <Link className="juz-card" key={info.number} to={`/juz/${info.number}`}>
          <b>Juz {String(info.number).padStart(2, '0')}</b>
          <span>
            {info.start?.surahNumber}:{info.start?.ayahNumber} – {info.end?.surahNumber}:{info.end?.ayahNumber} · {info.ayahCount} Ayahs
          </span>
          <span className="juz-open">
            Open section <ArrowRight size={14} />
          </span>
        </Link>
      ))}
    </div>
  );
}

function JuzPage() {
  const { lang, contentLang, t } = useLanguage();
  const { number } = useParams();
  const [juz, setJuz] = useState(null);
  const [error, setError] = useState('');
  const [translationLoading, setTranslationLoading] = useState(false);
  const [translationError, setTranslationError] = useState(false);
  const [reload, setReload] = useState(0);
  const loadedNumberRef = useRef(null);

  useEffect(() => {
    let active = true;
    const parsed = Number(number);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 30) {
      loadedNumberRef.current = null;
      setJuz(null);
      setError('Choose a Juz number from 1 to 30.');
      return () => {
        active = false;
      };
    }

    const sameJuz = loadedNumberRef.current === parsed;
    if (sameJuz) {
      setTranslationLoading(true);
      setTranslationError(false);
    } else {
      setJuz(null);
      setError('');
      setTranslationLoading(false);
      setTranslationError(false);
    }

    api
      .get(contentLang === 'en' ? `/juz/${parsed}` : `/juz/${parsed}?lang=${contentLang}`)
      .then((r) => {
        const data = r.data?.data;
        if (!data || !Array.isArray(data.ayahs)) throw new Error('The Juz response did not contain Ayah data.');
        if (!active) return;
        loadedNumberRef.current = parsed;
        setJuz((prev) => {
          if (sameJuz && prev && prev.number === parsed) {
            return { ...prev, ayahs: mergeTranslationsPreservingArabic(prev.ayahs, data.ayahs) };
          }
          return data;
        });
      })
      .catch((e) => {
        if (!active) return;
        if (sameJuz) {
          setTranslationError(true);
        } else {
          setError(e.response?.data?.message || e.message || 'Juz content is unavailable.');
        }
      })
      .finally(() => {
        if (active) setTranslationLoading(false);
      });

    return () => {
      active = false;
    };
  }, [number, reload, contentLang]);

  const current = `Juz ${String(Number(number) || 0).padStart(2, '0')}`;

  return (
    <main className="surah-page juz-page">
      <h1>{current}</h1>
      <p className="juz-start">
        Start · {juz?.start?.surahNumber}:{juz?.start?.ayahNumber}
      </p>
      {!juz && !error ? (
        <div className="notice" role="status">
          Loading Juz catalog…
        </div>
      ) : (
        <>
          <div className="reading-breadcrumb">
            <Link to="/juz" className="reading-crumb-back">
              {t('allJuz')}
            </Link>
            <span className="reading-crumb-current" aria-current="page">
              {current}
            </span>
          </div>
          {error ? (
            <div className="notice error" role="alert">
              <p>{error}</p>
              {Number(number) >= 1 && Number(number) <= 30 && <button onClick={() => setReload((v) => v + 1)}>Try again</button>}
            </div>
          ) : (
            juz && (
              <>
                {juz.ayahs.length === 0 ? (
                  <div className="notice">No Ayah data is available for this Juz.</div>
                ) : (
                  <div className="juz-ayah-list">
                    {juz.ayahs.map((ayah) => (
                      <AyahDisplay
                        key={ayah.stableId}
                        ayah={ayah}
                        contentLang={contentLang}
                        uiLang={lang}
                        t={t}
                        loadingTranslation={translationLoading}
                        translationError={translationError}
                        className="juz-ayah-card"
                        arabicClassName="verse-text"
                        header={
                          <span className="verse-marker" aria-label={`Surah ${ayah.surahNumber}, Ayah ${ayah.ayahNumber}`}>
                            {ayah.surahNumber}:{ayah.ayahNumber}
                          </span>
                        }
                      />
                    ))}
                  </div>
                )}
                <p className="text-attribution">
                  Arabic text:{' '}
                  <a href="https://tanzil.net" target="_blank" rel="noreferrer">
                    Tanzil Project
                  </a>
                  , CC BY 3.0.
                </p>
              </>
            )
          )}
        </>
      )}
    </main>
  );
}

function AyahSearch() {
  const { lang, contentLang, t } = useLanguage();
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [translationLoading, setTranslationLoading] = useState(false);
  const [translationError, setTranslationError] = useState(false);
  const [error, setError] = useState('');

  const runSearch = async (searchText, targetLang, isLangSwitch = false) => {
    const trimmed = searchText.trim();
    if (!trimmed) {
      setError(t('invalidReference'));
      setResults(null);
      return;
    }
    setError('');
    setTranslationError(false);
    if (isLangSwitch) {
      setTranslationLoading(true);
    } else {
      setLoading(true);
    }
    try {
      const response = await api.get(`/ayahs/search?q=${encodeURIComponent(trimmed)}&lang=${targetLang}`);
      const payload = response.data?.data;
      if (payload && Array.isArray(payload.ayahs)) {
        setResults((prev) => {
          if (isLangSwitch && prev && Array.isArray(prev.ayahs) && prev.ayahs.length > 0) {
            return {
              ...prev,
              language: targetLang,
              ayahs: mergeTranslationsPreservingArabic(prev.ayahs, payload.ayahs),
            };
          }
          return payload;
        });
        return;
      }

      // Fallback for exact Surah:Ayah references when search endpoint is mocked/unavailable.
      const refMatch = trimmed.match(/^(\d+):([1-9]\d*)$/);
      if (refMatch) {
        const ayahRes = await api.get(`/ayah/${refMatch[1]}/${refMatch[2]}`);
        const ayah = ayahRes.data?.data;
        setResults({ query: trimmed, language: targetLang, surahs: [], ayahs: ayah ? [ayah] : [] });
      } else {
        setResults({ query: trimmed, language: targetLang, surahs: [], ayahs: [] });
      }
    } catch (err) {
      if (isLangSwitch) {
        setTranslationError(true);
      } else {
        setError(err.response?.data?.message || 'Search is currently unavailable.');
      }
    } finally {
      setLoading(false);
      setTranslationLoading(false);
    }
  };

  useEffect(() => {
    if (submittedQuery) {
      runSearch(submittedQuery, contentLang, true);
    }
  }, [contentLang]);

  const onSubmit = (e) => {
    e.preventDefault();
    const trimmed = query.trim();
    setSubmittedQuery(trimmed);
    runSearch(trimmed, contentLang, false);
  };

  return (
    <section className="ayah-search-section">
      <p className="muted">{t('ayahSearchText')}</p>
      <form className="ayah-form" role="search" onSubmit={onSubmit}>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('referencePlaceholder')}
          aria-label="Search Ayah or translation"
        />
        <button className="button gold" disabled={loading}>
          {loading ? t('loading') : t('findAyah')}
        </button>
      </form>
      {error && (
        <div className="notice error" role="alert">
          {error}
        </div>
      )}
      {loading ? (
        <div className="notice" role="status">
          {t('loading')}
        </div>
      ) : results ? (
        results.ayahs.length === 0 && (!results.surahs || results.surahs.length === 0) ? (
          <div className="notice">{t('noAyahMatches')}</div>
        ) : (
          <div className="juz-ayah-list">
            {results.surahs?.length > 0 && (
              <div className="surah-grid">
                {results.surahs.map((s) => (
                  <Link className="surah-card" key={s.number} to={`/surah/${s.number}`}>
                    <span className="number">{String(s.number).padStart(3, '0')}</span>
                    <span className="surah-name">
                      <b>{s.transliteration || `Surah ${s.number}`}</b>
                    </span>
                    <span className="surah-ar" lang="ar" dir="rtl">
                      {s.arabicName}
                    </span>
                  </Link>
                ))}
              </div>
            )}
            {results.ayahs.map((ayah) => (
              <AyahDisplay
                key={ayah.stableId || `${ayah.surahNumber}:${ayah.ayahNumber}`}
                ayah={ayah}
                contentLang={contentLang}
                uiLang={lang}
                t={t}
                loadingTranslation={translationLoading}
                translationError={translationError}
                className="juz-ayah-card search-ayah-card"
                arabicClassName="verse-text"
                header={
                  <div className="ayah-card-header">
                    <Link className="verse-marker" to={`/ayah/${ayah.surahNumber}/${ayah.ayahNumber}`}>
                      {ayah.surahNumber}:{ayah.ayahNumber}
                    </Link>
                    {ayah.surah && (
                      <span className="ayah-row-juz">
                        {ayah.surah.transliteration || `Surah ${ayah.surahNumber}`}
                      </span>
                    )}
                  </div>
                }
              />
            ))}
          </div>
        )
      ) : null}
    </section>
  );
}

function Saved() {
  const { lang, contentLang, t } = useLanguage();
  const [history, setHistory] = useState(() => parseRefsFromStorage('qv-history'));
  const { ayahsByRef, loading, translationLoading, error } = useAyahRefsData(history, contentLang);

  const clearHistory = () => {
    setHistory([]);
    localStorage.setItem('qv-history', JSON.stringify([]));
  };

  return (
    <section className="reading-history-section">
      <div className="list-title">
        <h2>{t('history')}</h2>
        {history.length > 0 && (
          <button type="button" onClick={clearHistory}>
            {t('clearHistory')}
          </button>
        )}
      </div>
      {history.length === 0 ? (
        <div className="notice">{t('noHistory')}</div>
      ) : loading ? (
        <div className="notice" role="status">
          {t('loading')}
        </div>
      ) : (
        <div className="juz-ayah-list">
          {history.map((x) => {
            const [s, a] = x.split(':');
            const ayah = ayahsByRef[x];
            if (!ayah) {
              return (
                <article className="juz-ayah-card" key={x}>
                  <Link className="verse-marker" to={`/ayah/${s}/${a}`}>
                    Surah {s} · Ayah {a}
                  </Link>
                </article>
              );
            }
            return (
              <AyahDisplay
                key={x}
                ayah={ayah}
                contentLang={contentLang}
                uiLang={lang}
                t={t}
                loadingTranslation={translationLoading}
                translationError={error}
                className="juz-ayah-card"
                arabicClassName="verse-text"
                header={
                  <Link className="verse-marker" to={`/ayah/${s}/${a}`}>
                    Surah {s} · Ayah {a}
                  </Link>
                }
              />
            );
          })}
        </div>
      )}
    </section>
  );
}

function HistoryPage() {
  const { t } = useLanguage();
  return (
    <main className="surah-page">
      <span className="eyebrow">YOUR LIBRARY</span>
      <h1>{t('history')}</h1>
      <Saved />
    </main>
  );
}

function BookmarkPage() {
  const { lang, contentLang, t } = useLanguage();
  const [saved, setSaved] = useState(() => parseRefsFromStorage('qv-bookmarks'));
  const { ayahsByRef, loading, translationLoading, error } = useAyahRefsData(saved, contentLang);

  const remove = (x) => {
    const next = saved.filter((v) => v !== x);
    setSaved(next);
    localStorage.setItem('qv-bookmarks', JSON.stringify(next));
  };

  return (
    <main className="surah-page">
      <span className="eyebrow">YOUR LIBRARY</span>
      <h1>{t('bookmarks')}</h1>
      {saved.length ? (
        loading ? (
          <div className="notice" role="status">
            {t('loading')}
          </div>
        ) : (
          <div className="juz-ayah-list">
            {saved.map((x) => {
              const [s, a] = String(x).split(':');
              const ayah = ayahsByRef[x];
              const header = (
                <div className="ayah-card-header">
                  <Link className="verse-marker" to={`/ayah/${s}/${a}`}>
                    Surah {s} · Ayah {a}
                  </Link>
                  <button type="button" onClick={() => remove(x)}>
                    {t('remove')}
                  </button>
                </div>
              );
              if (!ayah) {
                return (
                  <article className="juz-ayah-card" key={x}>
                    {header}
                  </article>
                );
              }
              return (
                <AyahDisplay
                  key={x}
                  ayah={ayah}
                  contentLang={contentLang}
                  uiLang={lang}
                  t={t}
                  loadingTranslation={translationLoading}
                  translationError={error}
                  className="juz-ayah-card"
                  arabicClassName="verse-text"
                  header={header}
                />
              );
            })}
          </div>
        )
      ) : (
        <div className="notice">{t('noBookmarks')}</div>
      )}
      <Saved />
    </main>
  );
}

function AyahExplorerPage() {
  const { t } = useLanguage();
  return (
    <main className="explore-page">
      <span className="eyebrow">SEARCH THE QURAN</span>
      <h1>{t('ayahExplorer')}</h1>
      <AyahSearch />
    </main>
  );
}

function TafsirPage() {
  const { contentLang } = useLanguage();
  const [ref, setRef] = useState('2:255');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const lookup = async (e) => {
    e.preventDefault();
    const m = ref.match(/^(\d+):([1-9]\d*)$/);
    if (!m) {
      setError('Use a reference like 2:255.');
      return;
    }
    setError('');
    setResult(null);
    setLoading(true);
    try {
      const r = await api.get(`/explanations/ayah/${m[1]}/${m[2]}?lang=${contentLang}`);
      setResult(r.data.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Explanation service is unavailable.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="surah-page">
      <span className="eyebrow">VERIFIED EXPLANATIONS</span>
      <h1>Tafsir</h1>
      <p>Look up a reference to check whether a verified explanation is available.</p>
      <form className="ayah-form" onSubmit={lookup}>
        <input value={ref} onChange={(e) => setRef(e.target.value)} aria-label="Ayah reference" />
        <button className="button gold" disabled={loading}>
          {loading ? 'Loading…' : 'Find Tafsir'}
        </button>
      </form>
      {loading ? (
        <div className="notice" role="status">
          Loading verified explanations…
        </div>
      ) : error ? (
        <div className="notice" role="alert">
          {error}
        </div>
      ) : result?.items?.length ? (
        result.items.map((item, i) => (
          <article className="ayah-result" key={`${item._id || i}`}>
            <p>{item.text}</p>
            {item.author && <p>{item.author}</p>}
            {item.source && (
              <small>
                {item.source.name}
                {item.source.license ? ` · ${item.source.license}` : ''}
              </small>
            )}
          </article>
        ))
      ) : (
        result && <div className="notice">No published verified explanation is available for this Ayah yet.</div>
      )}
    </main>
  );
}

function LearnPage() {
  const { t } = useLanguage();
  return (
    <main className="surah-page">
      <span className="eyebrow">LEARNING SPACE</span>
      <h1>Learn the Quran</h1>
      <p>{t('learnIntro')}</p>
      <div className="feature-links">
        <Link className="surah-card" to="/quran">
          <BookOpen /> Read Quran <span>Browse the available Surah catalog and open verified text.</span>
        </Link>
        <Link className="surah-card" to="/ayah-explorer">
          <Search /> Explore an Ayah <span>Look up an Ayah by Surah and verse reference.</span>
        </Link>
        <Link className="surah-card" to="/juz">
          <Compass /> Read by Juz <span>Browse the 30 reading sections when backend data is available.</span>
        </Link>
      </div>
    </main>
  );
}

function FeaturePage({ title, text }) {
  return (
    <main className="surah-page">
      <span className="eyebrow">QURANVERSE</span>
      <h1>{title}</h1>
      <div className="notice">{text}</div>
      <Link className="button gold" to="/explore">
        Explore Quran
      </Link>
    </main>
  );
}

function About() {
  return (
    <main className="surah-page about-page">
      <span className="eyebrow dark">HISTORY OF ISLAM</span>
      <h1>A brief history of Islam</h1>
      <p>
        Islam began in the seventh century CE in the Arabian Peninsula. Muslims believe that God revealed the Quran to the Prophet Muhammad over a period
        of years, beginning around 610 CE.
      </p>
      <h2>Mecca and the Hijra</h2>
      <p>
        Muhammad preached in Mecca. In 622 CE, he and his followers migrated to Yathrib, later known as Medina. This migration, the Hijra, marks the
        beginning of the Islamic calendar. In Medina, the Muslim community developed into a broader religious and social community.
      </p>
      <h2>Early Muslim communities</h2>
      <p>
        Muhammad died in 632 CE. The community was subsequently led by caliphs. During the following centuries, Muslim societies spread across parts
        of Asia, Africa, and Europe, developing diverse traditions, institutions, scholarship, and cultures.
      </p>
      <h2>A diverse global faith</h2>
      <p>
        Today, Islam is practiced around the world by communities with varied languages, histories, and cultures. This short overview highlights a few
        formative milestones; the history of Islam spans many regions and continues to the present.
      </p>
      <p>
        Further reading:{' '}
        <a href="https://openstax.org/books/world-history-volume-1/pages/11-1-the-rise-and-message-of-islam" target="_blank" rel="noreferrer">
          OpenStax, “The Rise and Message of Islam”
        </a>
        .
      </p>
      <Link className="button gold" to="/explore">
        Explore the Quran
      </Link>
    </main>
  );
}

function SurahPage() {
  const { lang, contentLang, t } = useLanguage();
  const { number } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [translationLoading, setTranslationLoading] = useState(false);
  const [translationError, setTranslationError] = useState(false);
  const loadedSurahRef = useRef(null);

  useEffect(() => {
    let active = true;
    const sameSurah = loadedSurahRef.current === String(number);

    if (sameSurah) {
      setTranslationLoading(true);
      setTranslationError(false);
      api
        .get(`/surahs/${number}/ayahs?lang=${contentLang}`)
        .then((verses) => {
          if (!active) return;
          setData((prev) =>
            prev
              ? { ...prev, ayahs: mergeTranslationsPreservingArabic(prev.ayahs, verses.data.data || []) }
              : prev,
          );
        })
        .catch(() => {
          if (active) setTranslationError(true);
        })
        .finally(() => {
          if (active) setTranslationLoading(false);
        });
    } else {
      setLoading(true);
      setError('');
      setTranslationError(false);
      setTranslationLoading(false);
      Promise.all([api.get(`/surahs/${number}`), api.get(`/surahs/${number}/ayahs?lang=${contentLang}`)])
        .then(([meta, verses]) => {
          if (!active) return;
          loadedSurahRef.current = String(number);
          setData({ surah: meta.data.data, ayahs: verses.data.data || [] });
        })
        .catch((e) => {
          if (active) setError(e.response?.data?.message || 'Verified Surah text is unavailable.');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }

    return () => {
      active = false;
    };
  }, [number, contentLang]);

  return (
    <main className="surah-page surah-reading-page">
      {loading ? (
        <div className="notice" role="status">
          {t('loadingSurah')}
        </div>
      ) : error ? (
        <div className="notice error" role="alert">
          {error}
        </div>
      ) : (
        data && (
          <>
            <div className="reading-breadcrumb">
              <Link to="/surahs" className="reading-crumb-back">
                {t('allSurahs')}
              </Link>
              <span className="reading-crumb-current" aria-current="page">
                Surah {data.surah.number} · {data.surah.transliteration || data.surah.arabicName}
              </span>
            </div>
            <p lang="ar" dir="rtl" className="surah-page-ar">
              {data.surah.arabicName}
            </p>
            <section className="surah-ayah-list">
              {data.ayahs.map((ayah) => (
                <Link className="surah-ayah-row" key={ayah.stableId} to={`/ayah/${ayah.surahNumber}/${ayah.ayahNumber}`}>
                  <AyahDisplay
                    as="div"
                    ayah={ayah}
                    contentLang={contentLang}
                    uiLang={lang}
                    t={t}
                    loadingTranslation={translationLoading}
                    translationError={translationError}
                    bodyClassName="ayah-reading-text"
                    arabicClassName="surah-ayah-ar"
                    header={
                      <>
                        <span className="verse-marker">{ayah.ayahNumber}</span>
                        <span className="ayah-row-juz">Juz {ayah.juzNumbers?.join(', ') || '—'}</span>
                      </>
                    }
                  />
                </Link>
              ))}
            </section>
            <p className="text-attribution">
              Arabic text:{' '}
              <a href="https://tanzil.net" target="_blank" rel="noreferrer">
                Tanzil Project
              </a>
              , CC BY 3.0.
            </p>
          </>
        )
      )}
    </main>
  );
}

function AyahPage() {
  const { lang, contentLang, t } = useLanguage();
  const { surahNumber, ayahNumber } = useParams();
  const [bookmarked, setBookmarked] = useState(false);
  const [ayah, setAyah] = useState(null);
  const [surah, setSurah] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setAyah(null);
    setError('');
    Promise.all([api.get(`/ayah/${surahNumber}/${ayahNumber}`), api.get(`/surahs/${surahNumber}`)])
      .then(([a, s]) => {
        if (active) {
          setAyah(a.data.data);
          setSurah(s.data.data);
          const key = `${surahNumber}:${ayahNumber}`;
          const marks = parseRefsFromStorage('qv-bookmarks');
          setBookmarked(marks.includes(key));
          const history = parseRefsFromStorage('qv-history').filter((x) => x !== key);
          localStorage.setItem('qv-history', JSON.stringify([key, ...history].slice(0, 100)));
        }
      })
      .catch((e) => {
        if (active) setError(e.response?.data?.message || 'Verified Ayah text is unavailable.');
      });
    return () => {
      active = false;
    };
  }, [surahNumber, ayahNumber]);

  return (
    <main className="surah-page">
      <Link className="text-link" to={`/surah/${surahNumber}`}>
        ← {surah?.transliteration || `Surah ${surahNumber}`}
      </Link>
      {error ? (
        <div className="notice error">{error}</div>
      ) : (
        ayah && (
          <AyahDisplay
            as="article"
            ayah={ayah}
            contentLang={contentLang}
            uiLang={lang}
            t={t}
            arabicTag="h1"
            arabicClassName="ayah-detail-ar"
            header={
              <>
                <span className="eyebrow">
                  {surah?.transliteration || `Surah ${surahNumber}`} · AYAH {ayah.ayahNumber}
                </span>
              </>
            }
            footer={
              <>
                <p>
                  {t('surah')} {ayah.surahNumber} · {t('ayat')} {ayah.ayahNumber} · {t('juz')} {ayah.juzNumbers?.join(', ') || '—'}
                </p>
                <button
                  onClick={() => {
                    const key = `${surahNumber}:${ayahNumber}`;
                    const marks = parseRefsFromStorage('qv-bookmarks');
                    const next = bookmarked ? marks.filter((x) => x !== key) : [...new Set([...marks, key])];
                    localStorage.setItem('qv-bookmarks', JSON.stringify(next));
                    setBookmarked(!bookmarked);
                  }}
                >
                  {bookmarked ? t('removeBookmark') : t('bookmarkAyah')}
                </button>
              </>
            }
          />
        )
      )}
    </main>
  );
}

export default App;
