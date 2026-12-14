/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
vi.mock('../services/api', () => ({ default: { get: vi.fn(), patch: vi.fn().mockResolvedValue({ data: { success: true } }) } }));
import api from '../services/api';
import App from '../App.jsx';

describe('independent language preferences', () => {
  let host, root;
  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    const data = new Map(); Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: key => data.get(key) ?? null, setItem: (key,value) => { data.set(key,String(value)); }, clear: () => data.clear() } });
    api.get.mockImplementation((path) => path === '/auth/me' ? Promise.reject(new Error('anonymous')) : Promise.resolve({ data: { data: [] } }));
    host = document.createElement('div'); document.body.append(host); root = createRoot(host);
  });
  afterEach(() => { act(() => root.unmount()); host.remove(); vi.clearAllMocks(); });
  it.each([['ur','rtl'],['en','ltr'],['te','ltr'],['ta','ltr'],['ml','ltr'],['hi','ltr'],['kn','ltr']])('switches the interface to %s with %s direction', async (code, dir) => {
    await act(async () => root.render(<MemoryRouter initialEntries={['/']}><App/></MemoryRouter>));
    await act(async () => { host.querySelectorAll('select')[0].value=code; host.querySelectorAll('select')[0].dispatchEvent(new Event('change',{bubbles:true})); });
    expect(document.documentElement.lang).toBe(code); expect(document.documentElement.dir).toBe(dir); expect(localStorage.getItem('qv-lang')).toBe(code); expect(localStorage.getItem('qv-content-lang')).toBe('en');
  });
  it.each(['ur','en','te','ta','ml','hi','kn'])('changes content to %s independently and persists both settings', async (code) => {
    await act(async () => root.render(<MemoryRouter initialEntries={['/']}><App/></MemoryRouter>));
    const selects=host.querySelectorAll('select');
    await act(async () => { selects[1].value=code; selects[1].dispatchEvent(new Event('change',{bubbles:true})); });
    expect(localStorage.getItem('qv-lang')).toBe('en'); expect(localStorage.getItem('qv-content-lang')).toBe(code); expect(document.documentElement.lang).toBe('en');
    await act(async () => { root.unmount(); root=createRoot(host); root.render(<MemoryRouter initialEntries={['/']}><App/></MemoryRouter>); });
    expect(host.querySelectorAll('select')[0].value).toBe('en'); expect(host.querySelectorAll('select')[1].value).toBe(code);
  });
});
