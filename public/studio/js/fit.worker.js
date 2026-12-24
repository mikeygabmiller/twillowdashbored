// Lining photos up is a second of hard maths, so it happens off to the side and the
// screen never freezes.
import { alignGray, alike, features } from './align.js';
const kept = new Map();
onmessage = (e) => {
  const { id, op, a } = e.data;
  try {
    if (op === 'align') postMessage({ id, r: alignGray(a.before, a.after, a.opt || {}) });
    else if (op === 'pairs') { // every photo against every other: which two are the same spot?
      const F = [], f = (i) => F[i] || (F[i] = features(a.grays[i])), out = [];
      for (const [i, j] of a.tries) { const r = alike(a.grays[i], a.grays[j], f(i), f(j)); if (r) out.push({ i, j, ...r }); postMessage({ id, tick: 1 }); }
      postMessage({ id, r: out });
    } else if (op === 'keep') { kept.set(a.key, { g: a.gray, f: features(a.gray, a.opt) }); postMessage({ id, r: true }); }
    else if (op === 'live') { const k = kept.get(a.key); if (!k) return postMessage({ id, r: null }); const r = alignGray(k.g, a.gray, { fb: k.f, fa: features(a.gray, a.opt), bend: false, reach: 0.5, sure: -1 }); postMessage({ id, r: r.ok ? { ok: true, H: r.H, n: r.n, conf: r.conf } : { ok: false } }); }
  } catch (err) { postMessage({ id, err: String(err && err.message || err) }); }
};
