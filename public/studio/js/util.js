// Small shared maths. Everything that moves in a reel is a pure function of time,
// so a video can be scrubbed, previewed at half size and exported at full size and
// always show the same thing at the same second.

export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const inv = (a, b, x) => clamp((x - a) / (b - a));
export const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
export const smoother = (t) => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); };
export const step = (a, b, x) => smooth(inv(a, b, x));
export const outCubic = (t) => 1 - Math.pow(1 - clamp(t), 3);
export const outQuint = (t) => 1 - Math.pow(1 - clamp(t), 5);
export const inCubic = (t) => Math.pow(clamp(t), 3);
export const inOutCubic = (t) => { t = clamp(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
export const inOutSine = (t) => 0.5 - 0.5 * Math.cos(Math.PI * clamp(t));
// Overshoots once and settles: a hand slapping tape down, not a cartoon spring.
export const outBack = (t, s = 1.4) => { t = clamp(t) - 1; return 1 + (s + 1) * t * t * t + s * t * t; };

export function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// One smooth wandering value, for hand wobble. Same seed, same wobble.
export function wobble(seed) {
  const r = rng(seed), k = [];
  for (let i = 0; i < 4; i++) k.push([0.7 + r() * 2.6, r() * 6.283, (0.5 + r() * 0.5) / (i + 1)]);
  return (t) => k.reduce((s, q) => s + Math.sin(t * q[0] + q[1]) * q[2], 0) / 1.6;
}

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

// 3x3 matrices, row major, for homographies on [x, y, 1].
export const I3 = () => [1, 0, 0, 0, 1, 0, 0, 0, 1];
export function mul3(a, b) {
  const o = new Array(9);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
  }
  return o;
}
export function inv3(m) {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h, B = c * h - b * i, C = b * f - c * e;
  const D = f * g - d * i, E = a * i - c * g, F = c * d - a * f;
  const G = d * h - e * g, H = b * g - a * h, I = a * e - b * d;
  const det = a * A + b * D + c * G;
  return [A, B, C, D, E, F, G, H, I].map((v) => v / det);
}
export function apply3(m, x, y) {
  const w = m[6] * x + m[7] * y + m[8];
  return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w];
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const fmtTime = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
// Straight apostrophes inside words become the curled ones a printer sets.
export const typeset = (t) => t.replace(/(\w)'(\w)/g, '$1\u2019$2');
