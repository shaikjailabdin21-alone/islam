import axios from 'axios';

export function resolveApiBaseUrl(env = import.meta.env) {
  const raw = (env?.VITE_API_URL || env?.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  if (!raw) return '/api';
  return raw.endsWith('/api') ? raw : `${raw}/api`;
}

const api = axios.create({
  baseURL: resolveApiBaseUrl(),
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
  timeout: 60000,
});

export default api;
