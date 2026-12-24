// Getting photos in: open them, shrink to a sensible size, work out which two belong
// together and which came first.
import { makeCanvas, wait } from './util.js';
import { grayOf, alignGray, alike, safeRect } from './align.js';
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
export async function lineUp(b, a, sure = -1) { // -1: somebody already said these two go together, so they get the benefit of the doubt
  const before = grayOf(b, 720), after = grayOf(a, 720); let f;
  const opt = { sure };
  try { f = await ask('align', { before, after, opt }); } catch (e) { await wait(20); f = alignGray(before, after, opt); }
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

/* One picture that's already a before-and-after side by side? Cut it in two.
   Two halves that look alike prove nothing: a dashboard's left and right do, and one in three
   of his ordinary photos got cut in half that way. What a side-by-side has is a hard line near
   the middle where the whole picture changes at once. On 293 of his photos all nine real ones
   scored 0.31 or more and nothing else got past 0.20. */
function cutLine(c) {
  const s = Math.min(1, 900 / Math.max(c.width, c.height)), w = Math.round(c.width * s), h = Math.round(c.height * s), m = makeCanvas(w, h), g = m.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data; let best = null;
  for (const way of ['x', 'y']) {
    const n = way === 'x' ? w : h, len = way === 'x' ? h : w, at = way === 'x' ? (i, j) => (j * w + i) * 4 : (i, j) => (i * w + j) * 4;
    const differ = (p, q) => { let k = 0; for (let j = 0; j < len; j++) { const a = at(p, j), b = at(q, j); if (Math.max(Math.abs(d[a] - d[b]), Math.abs(d[a + 1] - d[b + 1]), Math.abs(d[a + 2] - d[b + 2])) > 16) k++; } return k / len; };
    const mid = (n - 3) / 2, near = Math.round(n * 0.03), out = Math.round(n * 0.12), lo = Math.floor(mid - near), hi = Math.floor(mid + near), row = []; for (let i = Math.max(0, lo - out); i <= Math.min(n - 4, hi + out); i++) row[i] = differ(i, i + 3);
    let top = lo; for (let i = lo; i <= hi; i++) if (row[i] > row[top]) top = i;
    const others = row.filter((_, i) => i < top - 5 || i > top + 5).sort((a, b) => a - b), usual = others[Math.floor(others.length * 0.98)] || 0, apart = Math.max(4, Math.round(n * 0.05)), unlike = Math.max(0.05, differ(Math.round(mid) - apart, Math.round(mid) + apart));
    const score = row[top] - usual; if (score > 0.26 && row[top] > 0.5 && row[top] > unlike * 0.6 && (!best || score > best.score)) best = { way, at: (top + 1.5) / n, score };
  }
  return best;
}
export async function splitPicture(p) {
  const { c, w, h } = p, l = cutLine(c); if (!l) return null;
  const x = l.way === 'x', k = Math.round((x ? w : h) * l.at), in_ = Math.max(1, Math.round((x ? w : h) * 0.003)), half = (second) => { const from = second ? k + in_ : 0, size = second ? (x ? w : h) - from : k - in_, o = makeCanvas(x ? size : w, x ? h : size); o.getContext('2d').drawImage(c, x ? -from : 0, x ? 0 : -from); return trim(o); };
  const A = half(false), B = half(true), fit = await lineUp(A, B); if (!fit.ok && l.score < 0.34) return null; // a clear cut is enough: two angles of one spot still belong together
  const [b, a] = [A, B].map((q) => ({ c: q, w: q.width, h: q.height, taken: 0, mod: 0, name: p.name })); return { before: b, after: a, fit };
}

/* Which two are the same spot, and which came first?
   Nobody cleans a car in eight minutes, so shots closer together than that are two looks at
   the same moment, however alike they are. He often takes two or three afters in a row; going
   by likeness alone paired those with each other and left the before out. */
const WORK = 8 * 60000;
export async function pairUp(list, ontick) {
  const N = list.length, grays = list.map((p) => grayOf(p.c, 380)), far = [], near = [];
  for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { const a = list[i].taken, b = list[j].taken; (a && b && Math.abs(a - b) < WORK ? near : far).push([i, j]); }
  let k = 0; const look = async (tries, from, to) => {
    const tick = () => ontick && ontick(from + (to - from) * ++k / tries.length); k = 0;
    try { return await ask('pairs', { grays, tries }, tick); } catch (e) {
      const out = []; for (const [i, j] of tries) { const r = alike(grays[i], grays[j]); if (r) out.push({ i, j, ...r }); tick(); await wait(0); } return out;
    }
  };
  const links = await look(far.length ? far : near, 0, 0.8);                     // all of it inside eight minutes: a quick one
  links.sort((a, b) => b.worth - a.worth); const used = new Set(), pairs = [];
  for (const l of links) {
    if (used.has(l.i) || used.has(l.j)) continue;
    const p = inOrder(list[l.i], list[l.j]), fit = await lineUp(p.before.c, p.after.c, 0); if (!fit.ok) continue; // a closer look says no
    used.add(l.i); used.add(l.j); pairs.push({ ...p, fit }); if (ontick) ontick(0.8 + 0.2 * pairs.length / (N / 2));
  }
  // left over, but it does match one that's taken: another angle of a spot he already has
  const again = new Set(); links.forEach((l) => { if (!used.has(l.i) && used.has(l.j)) again.add(l.i); if (!used.has(l.j) && used.has(l.i)) again.add(l.j); });
  const rest = list.filter((_, i) => !used.has(i)), at = (p) => p.taken || p.mod || 0; pairs.sort((a, b) => at(a.before) - at(b.before));
  return { pairs, loose: rest.filter((p) => !again.has(list.indexOf(p))), extra: rest.filter((p) => again.has(list.indexOf(p))) };
}
export const samePicture = (a, b) => { const r = alike(grayOf(a.c, 300), grayOf(b.c, 300)); return !!r && r.sure > 4; };
export function inOrder(a, b) {
  if (a.taken && b.taken && a.taken !== b.taken) return { ...(a.taken < b.taken ? { before: a, after: b } : { before: b, after: a }), sure: true };
  const A = num(a.name), B = num(b.name); // no dates (texted or downloaded photos): go by the file's number, then by when it was saved
  if (A !== null && B !== null && A !== B) return A < B ? { before: a, after: b } : { before: b, after: a };
  if (a.mod && b.mod && Math.abs(a.mod - b.mod) > 1500) return a.mod < b.mod ? { before: a, after: b } : { before: b, after: a };
  if (/after|clean|done/i.test(a.name) || /before|dirty/i.test(b.name)) return { before: b, after: a };
  return { before: a, after: b };
}
const num = (s) => { const m = /(\d{3,})(?=\D*$)/.exec(s || ''); return m ? +m[1] : null; };
