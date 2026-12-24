// Jobs and photos live on this phone, in its own database. Nothing is uploaded.
import { uid } from './util.js';
import { DEFAULT_REEL } from './engine.js';

let db = null; const mem = { jobs: new Map(), photos: new Map(), files: new Map() };
const ready = new Promise((ok) => {
  try {
    const r = indexedDB.open('fifty', 1);
    r.onupgradeneeded = () => { ['jobs', 'photos'].forEach((s) => r.result.createObjectStore(s, { keyPath: 'id' })); r.result.createObjectStore('files', { keyPath: 'job' }); };
    r.onsuccess = () => { db = r.result; db.onversionchange = () => db.close(); ok(); }; r.onerror = () => ok(); r.onblocked = () => ok();
  } catch (e) { ok(); }
});
const key = (s) => (s === 'files' ? 'job' : 'id');
async function run(s, mode, fn) {
  await ready;
  if (!db) return null;
  return new Promise((ok, no) => { const t = db.transaction(s, mode), q = fn(t.objectStore(s)); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error || new Error('db')); });
}
const put = async (s, v) => { await ready; if (!db) { mem[s].set(v[key(s)], v); return v; } await run(s, 'readwrite', (o) => o.put(v)); return v; };
const get = async (s, id) => { await ready; return db ? run(s, 'readonly', (o) => o.get(id)) : mem[s].get(id); };
const del = async (s, id) => { await ready; return db ? run(s, 'readwrite', (o) => o.delete(id)) : mem[s].delete(id); };
const all = async (s) => { await ready; return db ? run(s, 'readonly', (o) => o.getAll()) : [...mem[s].values()]; };

export const newJob = (o = {}) => ({ id: uid(), title: '', kind: '', town: '', created: Date.now(), updated: Date.now(), spots: [], reel: { ...DEFAULT_REEL, seed: 1 + Math.floor(Math.random() * 900) }, ...o });
export const newSpot = (o = {}) => ({ id: uid(), name: '', before: null, after: null, fit: null, light: 1, on: true, hand: null, tool: null, ...o });

export const listJobs = async () => (await all('jobs')).filter((j) => !j.gone).sort((a, b) => b.updated - a.updated);
export const getJob = (id) => get('jobs', id);
export async function saveJob(j, touch = true) {
  if (touch) j.updated = Date.now();
  await put('jobs', JSON.parse(JSON.stringify(j, (k, v) => (v instanceof Float32Array ? { f32: Array.from(v, (x) => +x.toFixed(5)) } : v))));
  if (navigator.storage && navigator.storage.persist && !saveJob.asked) { saveJob.asked = 1; navigator.storage.persist().catch(() => {}); }
  return j;
}
export const reviveFit = (f) => (f && f.net && f.net.f32 ? { ...f, net: Float32Array.from(f.net.f32) } : f);
// A recap borrows its photos from other jobs, so a photo only goes when nobody's using it.
export async function removeJob(j) {
  await del('jobs', j.id); await del('files', j.id); await del('files', j.id + ':voice'); const used = new Set((await all('jobs')).flatMap((x) => x.spots.flatMap((s) => [s.before, s.after])));
  for (const s of j.spots) for (const p of [s.before, s.after]) if (p && !used.has(p) && !String(p).startsWith('sample:')) await del('photos', p);
}

// Deleting: off every screen now, off the phone once there's been time to take it back. It's marked
// first, so closing the app in between can't bring it back. Hands back the way to undo it.
export async function deleteJob(j) {
  j.gone = Date.now(); await saveJob(j, false); const t = setTimeout(() => removeJob(j).catch(() => {}), 6200);
  return async () => { clearTimeout(t); delete j.gone; await saveJob(j, false); };
}
export async function sweep() { for (const j of await all('jobs')) if (j.gone && Date.now() - j.gone > 9000) await removeJob(j); }

export const addPhoto = (blob, meta) => put('photos', { id: uid(), blob, ...meta });
export const getPhoto = async (id) => (await get('photos', id)) || (String(id).startsWith('sample:') ? sample(String(id).slice(7)) : undefined);
export const savePhoto = (p) => put('photos', p);
export const removePhoto = (id) => del('photos', id);
async function sample(name) { const r = await fetch(new URL(`../samples/${name}.jpg`, import.meta.url)); if (!r.ok) throw new Error('sample ' + name); return { id: 'sample:' + name, blob: await r.blob() }; }

// The last finished video for a job, so sharing it again doesn't mean making it again.
export const keepFile = (job, blob, meta) => put('files', { job, blob, ...meta }).catch(() => {});
export const getFile = (job) => get('files', job).catch(() => null);
// His voice over a reel sits beside the video, under a name of its own.
export const keepVoice = (job, blob) => put('files', { job: job + ':voice', blob });
export const getVoice = (job) => get('files', job + ':voice').catch(() => null);
export const dropVoice = (job) => del('files', job + ':voice').catch(() => {});

const LS = 'fifty:';
export const pref = (k, d) => { try { const v = localStorage.getItem(LS + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } };
export const setPref = (k, v) => { try { localStorage.setItem(LS + k, JSON.stringify(v)); } catch (e) { /* full or private */ } };
