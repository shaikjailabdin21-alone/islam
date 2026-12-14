/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
vi.mock('../services/api', () => ({ default: { get: vi.fn(), patch: vi.fn().mockResolvedValue({ data: {} }) } }));
import api from '../services/api'; import App from '../App.jsx';

describe('Ayah bookmarks and reading history', () => {
 let host, root;
 beforeEach(() => { globalThis.IS_REACT_ACT_ENVIRONMENT=true; const data=new Map([['qv-history',JSON.stringify(['3:8'])]]); Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>data.get(k)??null,setItem:(k,v)=>{data.set(k,String(v))},clear:()=>data.clear()}}); api.get.mockImplementation(path=>{if(path==='/auth/me')return Promise.reject(new Error('anonymous'));if(path.startsWith('/ayah/')){const [,s,a]=path.split('/');return Promise.resolve({data:{data:{_id:`id-${s}-${a}`,stableId:`${s}:${a}`,surahNumber:Number(s),ayahNumber:Number(a),arabicText:'Arabic text',juzNumbers:[1]}}})}if(path.startsWith('/surahs/'))return Promise.resolve({data:{data:{number:1,transliteration:'Al-Fatihah',arabicName:'الفاتحة'}}});return Promise.resolve({data:{data:{items:[]}}})});host=document.createElement('div');document.body.append(host);root=createRoot(host); });
 afterEach(()=>{act(()=>root.unmount());host.remove();vi.clearAllMocks()});
 it('adds once, opens the exact Ayah from bookmarks, removes it, and preserves history',async()=>{
  await act(async()=>root.render(<MemoryRouter initialEntries={['/ayah/1/1']}><App/></MemoryRouter>));
  await act(async()=>new Promise(r=>setTimeout(r,0)));
  await act(async()=>[...host.querySelectorAll('button')].find(b=>b.textContent.includes('Bookmark Ayah'))?.click());
  expect(JSON.parse(localStorage.getItem('qv-bookmarks'))).toEqual(['1:1']);
  expect(JSON.parse(localStorage.getItem('qv-history'))).toEqual(['1:1','3:8']);
  await act(async()=>host.querySelector('nav a[href="/bookmarks"]').click());
  expect(host.querySelector('a[href="/ayah/1/1"]')).not.toBeNull();
  await act(async()=>host.querySelector('a[href="/ayah/1/1"]').click());
  expect(host.querySelector('.ayah-detail-ar')?.textContent).toBe('Arabic text');
  await act(async()=>[...host.querySelectorAll('button')].find(b=>b.textContent.includes('Remove bookmark'))?.click());
  await act(async()=>host.querySelector('nav a[href="/bookmarks"]').click());
  expect(host.textContent).toContain('No saved Ayahs');
 });
});
