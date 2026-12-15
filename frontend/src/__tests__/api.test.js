import { describe, expect, it } from 'vitest';
import api, { resolveApiBaseUrl } from '../services/api';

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

  it('falls back to /api during local dev/test when env vars are unset', () => {
    expect(resolveApiBaseUrl({})).toBe('/api');
  });

  it('preserves credentials and JSON headers on the Axios client', () => {
    expect(api.defaults.withCredentials).toBe(true);
    expect(api.defaults.headers['Content-Type']).toBe('application/json');
  });
});
