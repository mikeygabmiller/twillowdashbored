// Getting photos in: open them, shrink to a sensible size, work out which two belong
// together and which came first.
import { makeCanvas, wait } from './util.js';
import { grayOf, alignGray, safeRect } from './align.js';
import { takenAt } from './exif.js';
import { addPhoto, getPhoto } from './store.js';

export const KEEP = 2400;                                 // longest side kept, plenty for a 1080p reel

/* ---- the worker ---------------------------------------------------------- */
let w = null, n = 0; const waiting = new Map();
function worker() {
  if (w !== null) return w;
  try {
    w = new Worker(new URL('./fit.worker.js', import.meta.url), { type: 'module' });
    w.onmessage = (e) => { const p = waiting.get(e.data.id); if (!p) return; if (e.data.tick) return p.tick && p.tick(); waiting.delete(e.data.id); if (e.data.err) p.no(new Error(e.data.err)); else p.ok(e.data.r); };
    w.onerror = () => { waiting.forEach((p) => p.no(new Error('worker'))); waiting.clear(); w = false; };
  } catch (e) { w = false; }
  return w;
}
export const ask = (op, a, tick) => new Promise((ok, no) => { const k = worker(); if (!k) return no(new Error('no-worker')); waiting.set(++n, { ok, no, tick }); k.postMessage({ id: n, op, a }); });

/* ---- opening ------------------------------------------------------------- */
export class CantOpen extends Error { constructor(name) { super('cant-open'); this.file = name; } }
async function decode(blob) {
  try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch (e) { /* older browsers, odd files */ }
  const u = URL.createObjectURL(blob);
  try { const i = new Image(); i.src = u; await i.decode(); const c = makeCanvas(i.naturalWidth, i.naturalHeight); c.getContext('2d').drawImage(i, 0, 0); return c; } finally { URL.revokeObjectURL(u); }
}
export const jpeg = (c, q = 0.92) => new Promise((ok) => c.toBlob(ok, 'image/jpeg', q));
// Shrinks and re-saves. Redrawing it is also what strips the location out.
export async function shrink(src, max = KEEP) {
  const s = Math.min(1, max / Math.max(src.width, src.height)), c = makeCanvas(src.width * s, src.height * s), g = c.getContext('2d');
  g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height); return c;
}
export async function readFile(file) {
  let b; try { b = await decode(file); } catch (e) { throw new CantOpen(file.name || 'that photo'); }
  const c = await shrink(b), taken = await takenAt(file); if (b.close) b.close();
  return { c, w: c.width, h: c.height, taken: taken || 0, mod: file.lastModified || 0, name: file.name || '' };
}
export async function keepShot(p) { const blob = await jpeg(p.c); return addPhoto(blob, { w: p.w, h: p.h, taken: p.taken || 0 }); }

/* ---- a photo ready to draw, blurred where he asked ------------------------ */
const cache = new Map();
export async function picture(id) {
  const hit = cache.get(id); if (hit) { cache.delete(id); cache.set(id, hit); return hit; }
  const job = (async () => { const p = await getPhoto(id); if (!p) throw new Error('missing-photo'); const b = await decode(p.blob); return p.hide && p.hide.length ? hideOn(b, p.hide) : b; })();
  cache.set(id, job); job.catch(() => cache.delete(id));
  if (cache.size > 14) { const k = cache.keys().next().value; cache.delete(k); }
  return job;
}
export const forget = (id) => cache.delete(id);
export const photoMeta = getPhoto;
// Plates, faces, names. Pixelated hard first, then softened, so it can't be undone.
export function hideOn(src, spots) {
  const W = src.width, H = src.height, c = makeCanvas(W, H), g = c.getContext('2d'); g.drawImage(src, 0, 0);
  const cell = Math.max(10, Math.max(W, H) / 46), t = makeCanvas(W / cell, H / cell), q = t.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(src, 0, 0, t.width, t.height);
  const m = makeCanvas(W, H), k = m.getContext('2d'), M = Math.max(W, H);
  spots.forEach((s) => { const x = s.x * W, y = s.y * H, r = s.r * M, f = k.createRadialGradient(x, y, r * 0.78, x, y, r); f.addColorStop(0, '#000'); f.addColorStop(1, 'rgba(0,0,0,0)'); k.fillStyle = f; k.fillRect(x - r, y - r, r * 2, r * 2); });
  k.globalCompositeOperation = 'source-in'; k.imageSmoothingEnabled = true; k.imageSmoothingQuality = 'high'; k.drawImage(t, 0, 0, W, H);
  g.drawImage(m, 0, 0); return c;
}

/* ---- lining up ----------------------------------------------------------- */
const small = (f) => f && { ok: f.ok, conf: +(f.conf || 0).toFixed(3), H: f.H, net: f.net, safe: f.safe, n: f.n };
export async function lineUp(b, a) {
  const before = grayOf(b, 720), after = grayOf(a, 720); let f;
  try { f = await ask('align', { before, after }); } catch (e) { await wait(20); f = alignGray(before, after); }
  if (f.ok && !f.safe) f = { ...f, ok: false };             // lines up, but hardly any of it overlaps
  return f.ok ? small(f) : { ok: false, conf: 0, H: null, net: null, safe: null };
}
// From the hand tool: a plain shift, turn and zoom of the after under the before.
export function handFit(H) { const safe = safeRect(H, null, 0.004); return safe ? { ok: true, conf: 1, H, net: null, safe, n: 0, byHand: true } : null; }

// Thin borders and blurred margins from whatever app made a side-by-side: find the line
// within the first few percent where the picture really starts.
export function trim(c) {
  const w = 160, hh = Math.max(8, Math.round(160 * c.height / c.width)), m = makeCanvas(w, hh), g = m.getContext('2d', { willReadFrequently: true }); g.drawImage(c, 0, 0, w, hh); const d = g.getImageData(0, 0, w, hh).data, L = (x, y) => d[(y * w + x) * 4 + 1];
  const side = (n, across, at) => { let cut = 0; const lim = Math.max(2, Math.round(n * 0.045)); for (let i = 1; i <= lim; i++) { let hit = 0, flat = 0; for (let j = 1; j < across; j++) { if (Math.abs(at(i, j) - at(i - 1, j)) > 26) hit++; if (Math.abs(at(i - 1, j) - at(i - 1, j - 1)) < 9) flat++; } if (hit > across * 0.45 && flat > across * 0.8) cut = i; } return cut ? (cut + 1) / n : 0; };
  const t = side(hh, w, (i, j) => L(j, i)), b = side(hh, w, (i, j) => L(j, hh - 1 - i)), l = side(w, hh, (i, j) => L(i, j)), r = side(w, hh, (i, j) => L(w - 1 - i, j)); if (!(t || b || l || r)) return c;
  const o = makeCanvas(c.width * (1 - l - r), c.height * (1 - t - b)); o.getContext('2d').drawImage(c, -c.width * l, -c.height * t); return o;
}

/* One picture that's already a before-and-after side by side? Cut it in two. */
export async function splitPicture(p) {
  const { c, w, h } = p, ways = w >= h ? ['x', 'y'] : ['y', 'x'];
  for (const d of ways) {
    const hw = d === 'x' ? Math.floor(w / 2) : w, hh = d === 'x' ? h : Math.floor(h / 2), in_ = Math.round((d === 'x' ? w : h) * 0.004);
    const cut = (k) => { const o = makeCanvas(d === 'x' ? hw - in_ : w, d === 'x' ? h : hh - in_); o.getContext('2d').drawImage(c, d === 'x' && k ? -(w - hw + in_) : 0, d === 'y' && k ? -(h - hh + in_) : 0); return o; };
    const A = trim(cut(0)), B = trim(cut(1)), f = await lineUp(A, B);
    if (f.ok && f.n > 60) return [A, B].map((x) => ({ c: x, w: x.width, h: x.height, taken: 0, mod: 0, name: p.name }));
  }
  return null;
}

/* Which two are the same spot, and which came first? */
export async function pairUp(list, ontick) {
  const N = list.length, grays = list.map((p) => grayOf(p.c, 380)), total = N * (N - 1) / 2; let k = 0, links;
  const tick = () => ontick && ontick(++k / total);
  try { links = await ask('pairs', { grays }, tick); } catch (e) {
    links = []; for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { const r = alignGray(grays[i], grays[j], { bend: false }); if (r.ok) links.push({ i, j, conf: r.conf, n: r.n }); tick(); await wait(0); }
  }
  links.sort((a, b) => b.n - a.n); const used = new Set(), pairs = [];
  links.forEach((l) => { if (used.has(l.i) || used.has(l.j)) return; used.add(l.i); used.add(l.j); pairs.push(inOrder(list[l.i], list[l.j])); });
  const loose = list.filter((_, i) => !used.has(i));
  const at = (p) => p.taken || p.mod || 0; pairs.sort((a, b) => at(a.before) - at(b.before));
  return { pairs, loose };
}
export function inOrder(a, b) {
  if (a.taken && b.taken && a.taken !== b.taken) return { ...(a.taken < b.taken ? { before: a, after: b } : { before: b, after: a }), sure: true };
  const A = num(a.name), B = num(b.name); // no dates (texted or downloaded photos): go by the file's number, then by when it was saved
  if (A !== null && B !== null && A !== B) return A < B ? { before: a, after: b } : { before: b, after: a };
  if (a.mod && b.mod && Math.abs(a.mod - b.mod) > 1500) return a.mod < b.mod ? { before: a, after: b } : { before: b, after: a };
  if (/after|clean|done/i.test(a.name) || /before|dirty/i.test(b.name)) return { before: b, after: a };
  return { before: a, after: b };
}
const num = (s) => { const m = /(\d{3,})(?=\D*$)/.exec(s || ''); return m ? +m[1] : null; };
