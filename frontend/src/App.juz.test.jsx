/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';

vi.mock('./services/api', () => ({ default: { get: vi.fn() } }));
import api from './services/api';
import App from './App.jsx';

const fixture = (number) => ({
  number,
  start: { surahNumber: number, ayahNumber: 1 },
  end: { surahNumber: number, ayahNumber: 2 },
  ayahCount: 2,
  ayahs: [1, 2].map((ayahNumber) => ({
    stableId: `${number}:${ayahNumber}`,
    surahNumber: number,
    ayahNumber,
    arabicText: `نص اختباري ${number}:${ayahNumber}`,
  })),
});

describe('Juz frontend integration', () => {
  let host;
  let root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => null, setItem: vi.fn(), clear: vi.fn() } });
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    api.get.mockImplementation(async (path) => {
      if (path === '/surahs') return { data: { data: [] } };
      if (path === '/juz') return { data: { data: Array.from({ length: 30 }, (_, i) => fixture(i + 1)) } };
      const number = Number(path.split('/').at(-1));
      return { data: { data: fixture(number) } };
    });
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.clearAllMocks();
  });

  it('loads the dedicated Juz catalog page and links each returned Juz', async () => {
    await act(async () => { root.render(<MemoryRouter initialEntries={['/juz']}><App /></MemoryRouter>); await new Promise((resolve) => setTimeout(resolve, 0)); });
    const link = host.querySelector('a[href="/juz/30"]');
    expect(link?.textContent).toContain('Juz 30');
    expect(host.querySelectorAll('.juz-card')).toHaveLength(30);
    expect(host.querySelector('nav a[href="/juz"]')?.textContent).toBe('Juz');
    expect(api.get).toHaveBeenCalledWith('/juz');
  });

  it.each(Array.from({ length: 30 }, (_, i) => i + 1))('renders Juz %i with its Ayahs in API order', async (number) => {
    await act(async () => { root.render(<MemoryRouter initialEntries={[`/juz/${number}`]}><App /></MemoryRouter>); await new Promise((resolve) => setTimeout(resolve, 0)); });
    expect(host.querySelector('h1')?.textContent).toBe(`Juz ${String(number).padStart(2, '0')}`);
    expect(host.querySelector('main')?.textContent).toContain('Start');
    const ayahs = [...host.querySelectorAll('.juz-ayah-card')];
    expect(ayahs).toHaveLength(2);
    expect(ayahs.map((ayah) => ayah.querySelector('.verse-marker')?.textContent)).toEqual([`${number}:1`, `${number}:2`]);
    expect(ayahs[0].querySelector('[lang="ar"]')?.getAttribute('dir')).toBe('rtl');
    expect(api.get).toHaveBeenCalledWith(`/juz/${number}`);
  });
});
