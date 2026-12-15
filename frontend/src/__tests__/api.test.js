import { describe, expect, it } from 'vitest';
import api, { resolveApiBaseUrl } from '../services/api';
import { extractCatalogList, formatApiError } from '../utils/apiResponse';

describe('API client configuration', () => {
  it('resolves VITE_API_URL to the Render API base URL without duplicating /api', () => {
    expect(resolveApiBaseUrl({ VITE_API_URL: 'https://islam-f9wc.onrender.com' })).toBe(
      'https://islam-f9wc.onrender.com/api',
    );
    expect(resolveApiBaseUrl({ VITE_API_URL: 'https://islam-f9wc.onrender.com/' })).toBe(
      'https://islam-f9wc.onrender.com/api',
    );
    expect(resolveApiBaseUrl({ VITE_API_URL: 'https://islam-f9wc.onrender.com/api' })).toBe(
      'https://islam-f9wc.onrender.com/api',
    );
    expect(resolveApiBaseUrl({ VITE_API_BASE_URL: 'https://api.example.com/api/' })).toBe(
      'https://api.example.com/api',
    );
  });

  it('falls back to /api in dev/test and Render API URL in production when env vars are unset', () => {
    expect(resolveApiBaseUrl({})).toBe('/api');
    expect(resolveApiBaseUrl({ PROD: true })).toBe('https://islam-f9wc.onrender.com/api');
  });

  it('preserves credentials and JSON headers on the Axios client', () => {
    expect(api.defaults.withCredentials).toBe(true);
    expect(api.defaults.headers['Content-Type']).toBe('application/json');
  });

  it('extracts catalog arrays cleanly and flags HTML or malformed payloads clearly', () => {
    const sample = [{ number: 1, arabicName: 'الفاتحة' }];
    expect(extractCatalogList({ data: { success: true, data: sample } }, 'surahs')).toEqual(sample);
    expect(extractCatalogList({ data: sample }, 'surahs')).toEqual(sample);
    expect(extractCatalogList({ data: JSON.stringify({ success: true, data: sample }) }, 'surahs')).toEqual(sample);
    expect(() => extractCatalogList({ data: '<!doctype html><html></html>' }, 'surahs')).toThrow(
      /Received HTML instead of API JSON/,
    );
    expect(() => extractCatalogList({ data: { success: true, data: {} } }, 'surahs')).toThrow(
      /The Quran catalog response was invalid/,
    );
  });

  it('formats network and server errors cleanly', () => {
    expect(formatApiError({ response: { data: { message: 'Database unavailable' } } }, 'Fallback')).toBe(
      'Database unavailable',
    );
    expect(formatApiError({ code: 'ERR_NETWORK' }, 'Could not load Quran catalog.')).toContain(
      'Check the API connection or CORS settings.',
    );
  });
});
