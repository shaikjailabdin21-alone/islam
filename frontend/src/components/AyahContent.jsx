import { useEffect, useState } from 'react';
import api from '../services/api';
import { translate } from '../utils/i18n';
import { getLanguageDirection, getLanguageInfo, languages } from '../utils/languages';

function useContent(type, ayah, lang) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let live = true;
    setLoading(true);
    api
      .get(`/${type}/${ayah.surahNumber}/${ayah.ayahNumber}?lang=${lang}`)
      .then((r) => {
        if (live) setItems(r.data?.data?.items || []);
      })
      .catch(() => {
        if (live) setItems([]);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [type, ayah.surahNumber, ayah.ayahNumber, lang]);
  return { items, loading };
}

function normalizeTranslationPayload(payload) {
  if (!payload) return null;
  if (typeof payload.text === 'string' && payload.text.trim()) {
    const source = payload.source || (payload.sourceId && typeof payload.sourceId === 'object' ? payload.sourceId : null);
    return {
      text: payload.text,
      language: payload.language,
      translator: payload.translator || source?.translator || null,
      sourceName: payload.sourceName || source?.name || null,
      source,
    };
  }
  if (payload.translation && typeof payload.translation.text === 'string' && payload.translation.text.trim()) {
    return normalizeTranslationPayload(payload.translation);
  }
  return null;
}

function hasInlineTranslationForLang(ayah, lang) {
  if (!ayah || !Object.prototype.hasOwnProperty.call(ayah, 'translation')) return false;
  if (ayah.translation && ayah.translation.language) {
    return ayah.translation.language === lang;
  }
  if (ayah.translationLanguage) {
    return ayah.translationLanguage === lang;
  }
  return ayah.translation === null;
}

export function AyahTranslation({
  ayah,
  lang = 'en',
  uiLang = 'en',
  t = (key) => translate(uiLang, key),
  loading: externalLoading = false,
  error: externalError = false,
  showLanguageLabel = true,
  showSource = true,
}) {
  const hasInline = hasInlineTranslationForLang(ayah, lang);
  const [fetched, setFetched] = useState(null);
  const [fetchLoading, setFetchLoading] = useState(!hasInline);
  const [fetchError, setFetchError] = useState(false);

  useEffect(() => {
    if (hasInline) {
      setFetchLoading(false);
      setFetchError(false);
      return undefined;
    }
    let active = true;
    setFetched(null);
    setFetchError(false);

    const endpoint = ayah?._id
      ? `/translations/${ayah._id}?lang=${lang}`
      : ayah?.surahNumber && ayah?.ayahNumber
        ? `/translations/${ayah.surahNumber}/${ayah.ayahNumber}?language=${lang}`
        : null;

    if (!endpoint) {
      setFetchLoading(false);
      return undefined;
    }

    setFetchLoading(true);
    api
      .get(endpoint)
      .then((response) => {
        if (active) setFetched(normalizeTranslationPayload(response.data?.data));
      })
      .catch((err) => {
        if (active) {
          setFetched(null);
          setFetchError(err.response?.status !== 404);
        }
      })
      .finally(() => {
        if (active) setFetchLoading(false);
      });
    return () => {
      active = false;
    };
  }, [hasInline, ayah?._id, ayah?.surahNumber, ayah?.ayahNumber, lang]);

  const loading = externalLoading || (!hasInline && fetchLoading);
  const hasError = externalError || (!hasInline && fetchError);
  const translation = hasInline ? normalizeTranslationPayload(ayah?.translation) : fetched;
  const langInfo = getLanguageInfo(lang);
  const uiDir = getLanguageDirection(uiLang);

  if (loading) {
    return (
      <div className="translation-unavailable" role="status" lang={uiLang} dir={uiDir}>
        {t('loadingTranslation')}
      </div>
    );
  }

  if (hasError) {
    return (
      <div className="translation-unavailable" role="alert" lang={uiLang} dir={uiDir}>
        {t('translationError')}
      </div>
    );
  }

  if (!translation) {
    return (
      <div className="translation-unavailable" lang={uiLang} dir={uiDir}>
        {t('unavailable')} ({langInfo.name})
      </div>
    );
  }

  const displayLang = translation.language || lang;
  const displayInfo = getLanguageInfo(displayLang);
  const displayDir = getLanguageDirection(displayLang);
  const attribution = translation.translator || translation.source?.name || translation.sourceName;

  return (
    <div className="ayah-translation" lang={displayLang} dir={displayDir}>
      {showLanguageLabel && <strong>{displayInfo.name}: </strong>}
      <span className="ayah-translation-text">{translation.text}</span>
      {showSource && attribution && (
        <small>
          {attribution}
          {translation.source?.name && translation.source.name !== attribution ? ` · ${translation.source.name}` : ''}
          {translation.source?.license ? ` · ${translation.source.license}` : ''}
        </small>
      )}
    </div>
  );
}

/**
 * Reusable component for displaying an Ayah with original RTL Arabic text first
 * and its verified translation in the user's selected content language second.
 */
export function AyahDisplay({
  ayah,
  contentLang = 'en',
  uiLang = 'en',
  t = (key) => translate(uiLang, key),
  loadingTranslation = false,
  translationError = false,
  as: Wrapper = 'article',
  className = '',
  arabicTag: ArabicTag = 'p',
  arabicClassName = 'verse-text',
  bodyClassName = '',
  header = null,
  footer = null,
  showLanguageLabel = true,
  showSource = true,
}) {
  if (!ayah) return null;
  const translationBlock = (
    <AyahTranslation
      ayah={ayah}
      lang={contentLang}
      uiLang={uiLang}
      t={t}
      loading={loadingTranslation}
      error={translationError}
      showLanguageLabel={showLanguageLabel}
      showSource={showSource}
    />
  );

  return (
    <Wrapper className={className}>
      {header}
      {bodyClassName ? (
        <div className={bodyClassName}>
          <ArabicTag className={arabicClassName} lang="ar" dir="rtl">
            {ayah.arabicText}
          </ArabicTag>
          {translationBlock}
        </div>
      ) : (
        <>
          <ArabicTag className={arabicClassName} lang="ar" dir="rtl">
            {ayah.arabicText}
          </ArabicTag>
          {translationBlock}
        </>
      )}
      {footer}
    </Wrapper>
  );
}

export function AyahMeaning({ ayah, lang, uiLang = 'en' }) {
  const { items, loading } = useContent('meanings', ayah, lang);
  if (loading) return <p>{translate(uiLang, 'loading')}</p>;
  return (
    <p dir={getLanguageDirection(lang)} lang={lang}>
      {items.length
        ? items.map((x, i) => (
            <span key={x._id || i}>
              {x.text} <small>{x.source?.name}</small>
            </span>
          ))
        : translate(uiLang, 'unavailable')}
    </p>
  );
}

export function WordByWord({ ayah, lang, uiLang = 'en' }) {
  const { items, loading } = useContent('word-by-word', ayah, lang);
  if (loading) return <p>{translate(uiLang, 'loading')}</p>;
  if (!items.length) return <p>{translate(uiLang, 'unavailable')}</p>;
  return (
    <div>
      {items.map((x, idx) => (
        <div key={x._id || idx} dir="rtl">
          {[...(x.words || [])]
            .sort((a, b) => a.position - b.position)
            .map((w, i) => (
              <span key={i} className="wbw-word">
                {w.arabic} <small dir={getLanguageDirection(lang)}>{w.meaning}</small>
              </span>
            ))}
        </div>
      ))}
    </div>
  );
}

export function TafsirViewer({ ayah, lang, uiLang = 'en' }) {
  const { items, loading } = useContent('tafsir', ayah, lang);
  if (loading) return <p>{translate(uiLang, 'loading')}</p>;
  return items.length ? (
    items.map((x, i) => (
      <article key={x._id || i} lang={lang} dir={getLanguageDirection(lang)}>
        <p>{x.text}</p>
        <small>
          {x.author} · {x.book} · {x.source?.name} · {x.source?.license}
        </small>
        {x.context && <p>{x.context}</p>}
      </article>
    ))
  ) : (
    <p>{translate(uiLang, 'unavailable')}</p>
  );
}

export function AyahAudioPlayer({ ayah, lang, uiLang = 'en' }) {
  const { items, loading } = useContent('audio', ayah, lang);
  const translated = useContent('translation-audio', ayah, lang);
  return (
    <>
      {loading ? (
        <p>{translate(uiLang, 'loading')}</p>
      ) : items.length ? (
        items.map((x, i) => <audio key={x._id || i} controls preload="none" src={x.url} />)
      ) : (
        <p>{translate(uiLang, 'unavailable')}</p>
      )}
      {translated.loading ? (
        <p>{translate(uiLang, 'loading')}</p>
      ) : translated.items.length ? (
        translated.items.map((x, i) => <audio key={x._id || i} controls preload="none" src={x.url} />)
      ) : (
        <p>{translate(uiLang, 'unavailable')}</p>
      )}
    </>
  );
}

export function ContentAvailability() {
  const [rows, setRows] = useState([]);
  useEffect(() => {
    api
      .get('/translations/coverage')
      .then((r) => setRows(r.data.data || []))
      .catch(() => setRows([]));
  }, []);
  return (
    <div>
      {rows.map((x) => (
        <span key={x.code}>
          {x.name}: {x.publishedAyahs} verified translations ·{' '}
        </span>
      ))}
    </div>
  );
}

export function LanguageSelector({
  label,
  value,
  onChange,
  className = 'language',
  ariaLabel,
  icon = null,
  id,
}) {
  return (
    <label className={className} htmlFor={id}>
      {icon}
      {label ? <span>{label}</span> : null}
      <select
        id={id}
        aria-label={ariaLabel || (typeof label === 'string' ? label : 'Language')}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {languages.map((l) => (
          <option key={l.code} value={l.code}>
            {l.code === 'en' ? l.name : `${l.name} (${l.englishName})`}
          </option>
        ))}
      </select>
    </label>
  );
}

export function AyahContentSections({ ayah, lang, uiLang = 'en' }) {
  return (
    <details className="ayah-content">
      <summary>Translation · Meaning · Word by Word · Tafsir · Context · Audio</summary>
      <section>
        <h3>Translation</h3>
        <AyahTranslation ayah={ayah} lang={lang} uiLang={uiLang} />
        <h3>Simple Meaning</h3>
        <AyahMeaning ayah={ayah} lang={lang} uiLang={uiLang} />
        <h3>Word by Word</h3>
        <WordByWord ayah={ayah} lang={lang} uiLang={uiLang} />
        <h3>Tafsir</h3>
        <TafsirViewer ayah={ayah} lang={lang} uiLang={uiLang} />
        <h3>Context</h3>
        <ContextViewer ayah={ayah} lang={lang} uiLang={uiLang} />
        <h3>Audio</h3>
        <AyahAudioPlayer ayah={ayah} lang={lang} uiLang={uiLang} />
      </section>
    </details>
  );
}

export function ContextViewer({ ayah, lang, uiLang = 'en' }) {
  const { items, loading } = useContent('context', ayah, lang);
  if (loading) return <p>{translate(uiLang, 'loading')}</p>;
  return items.length ? (
    items.map((x, i) => (
      <article key={x._id || i} lang={lang} dir={getLanguageDirection(lang)}>
        <p>{x.context}</p>
        <small>
          {x.author} · {x.book} · {x.source?.name} · {x.source?.license}
        </small>
      </article>
    ))
  ) : (
    <p>{translate(uiLang, 'unavailable')}</p>
  );
}
