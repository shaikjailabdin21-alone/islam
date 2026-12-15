import axios from 'axios';

const PRODUCTION_API_URL = 'https://islam-f9wc.onrender.com/api';

export function resolveApiBaseUrl(env = import.meta.env) {
  const raw = (env?.VITE_API_URL || env?.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  if (!raw) {
    return env?.PROD ? PRODUCTION_API_URL : '/api';
  }
  return raw.endsWith('/api') ? raw : `${raw}/api`;
}

const api = axios.create({
  baseURL: resolveApiBaseUrl(),
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
  timeout: 60000,
});

export default api;
