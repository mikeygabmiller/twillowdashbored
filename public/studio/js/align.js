// Lines the after up with the before. Two hand-held photos never match, and a mismatch
// is what makes a reveal look fake. Three steps: find corners that look the same in both
// shots, work out the one tilt/zoom/shift that explains most of them, then bend gently
// where a flat fit can't follow (a cargo mat and a seat back are different distances
// away). No libraries and no network, so it runs in a truck with no signal.
import { clamp, inv3, mul3, apply3, rng, smooth } from './util.js';

/* ---- corners ------------------------------------------------------------- */
export function grayOf(src, max) {
  const sw = src.width || src.videoWidth, sh = src.height || src.videoHeight, s = Math.min(1, max / Math.max(sw, sh));
  const w = Math.max(16, Math.round(sw * s)), h = Math.max(16, Math.round(sh * s));
  const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, w, h);
  const p = g.getImageData(0, 0, w, h).data, d = new Float32Array(w * h);
  for (let i = 0, j = 0; i < d.length; i++, j += 4) d[i] = p[j] * 0.299 + p[j + 1] * 0.587 + p[j + 2] * 0.114;
  return { w, h, d };
}

function blur3(im) { // 1-2-1 both ways
  const { w, h, d } = im, t = new Float32Array(w * h), o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { const r = y * w; for (let x = 0; x < w; x++) t[r + x] = (d[r + Math.max(0, x - 1)] + 2 * d[r + x] + d[r + Math.min(w - 1, x + 1)]) * 0.25; }
  for (let y = 0; y < h; y++) { const r = y * w, u = Math.max(0, y - 1) * w, b = Math.min(h - 1, y + 1) * w; for (let x = 0; x < w; x++) o[r + x] = (t[u + x] + 2 * t[r + x] + t[b + x]) * 0.25; }
  return { w, h, d: o };
}
function shrink(im, f) {
  const w = Math.round(im.w * f), h = Math.round(im.h * f), o = new Float32Array(w * h), kx = im.w / w, ky = im.h / h;
  for (let y = 0; y < h; y++) {
    const fy = Math.min(im.h - 1.001, Math.max(0, (y + 0.5) * ky - 0.5)), y0 = fy | 0, ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = Math.min(im.w - 1.001, Math.max(0, (x + 0.5) * kx - 0.5)), x0 = fx | 0, tx = fx - x0, i = y0 * im.w + x0;
      o[y * w + x] = (im.d[i] * (1 - tx) + im.d[i + 1] * tx) * (1 - ty) + (im.d[i + im.w] * (1 - tx) + im.d[i + im.w + 1] * tx) * ty;
    }
  }
  return { w, h, d: o };
}

const HALF = 11, PAD = HALF + 3;
export function features(gray, { levels = 5, per = 5, cells = 9 } = {}) {
  const out = { x: [], y: [], s: [], lev: [], d: [], w: gray.w, h: gray.h };
  let im = blur3(gray), scale = 1;
  for (let L = 0; L < levels; L++) {
    if (L) { im = blur3(shrink(im, Math.SQRT1_2)); scale = gray.w / im.w; }
    const { w, h, d } = im; if (Math.min(w, h) < PAD * 2 + 8) break;
    const gx = new Float32Array(w * h), gy = new Float32Array(w * h);
    for (let y = 1; y < h - 1; y++) for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) { gx[i] = d[i + 1] - d[i - 1]; gy[i] = d[i + w] - d[i - w]; }
    // smaller eigenvalue of the 5x5 gradient matrix: high only where edges meet
    const R = new Float32Array(w * h), a = new Float32Array(w * h), b = new Float32Array(w * h), c = new Float32Array(w * h);
    for (let y = 1; y < h - 1; y++) { // sideways sums
      let sa = 0, sb = 0, sc = 0; const r = y * w;
      for (let x = 0; x < w; x++) {
        const p = r + Math.min(w - 1, x + 2), q = r + x - 3; sa += gx[p] * gx[p]; sb += gx[p] * gy[p]; sc += gy[p] * gy[p];
        if (x >= 3) { sa -= gx[q] * gx[q]; sb -= gx[q] * gy[q]; sc -= gy[q] * gy[q]; }
        a[r + x] = sa; b[r + x] = sb; c[r + x] = sc;
      }
    }
    for (let y = 3; y < h - 3; y++) for (let x = 3, i = y * w + 3; x < w - 3; x++, i++) {
      const A = a[i - 2 * w] + a[i - w] + a[i] + a[i + w] + a[i + 2 * w], B = b[i - 2 * w] + b[i - w] + b[i] + b[i + w] + b[i + 2 * w], C = c[i - 2 * w] + c[i - w] + c[i] + c[i + w] + c[i + 2 * w];
      R[i] = (A + C) * 0.5 - Math.sqrt((A - C) * (A - C) * 0.25 + B * B);
    }
    // the best few in every cell, so one busy corner of the photo can't take them all
    const nx = cells, ny = Math.max(3, Math.round(cells * h / w)), bins = Array.from({ length: nx * ny }, () => []);
    for (let y = PAD; y < h - PAD; y++) for (let x = PAD, i = y * w + PAD; x < w - PAD; x++, i++) {
      const v = R[i]; if (v < 60) continue;
      if (v <= R[i - 1] || v < R[i + 1] || v <= R[i - w] || v < R[i + w] || v <= R[i - w - 1] || v < R[i + w + 1] || v <= R[i - w + 1] || v < R[i + w - 1]) continue;
      bins[Math.floor(y / h * ny) * nx + Math.floor(x / w * nx)].push([v, x, y]);
    }
    const keep = Math.max(2, Math.round(per * (L === 0 ? 1.6 : L === 1 ? 1.3 : 1)));
    bins.forEach((bn) => {
      bn.sort((p, q) => q[0] - p[0]); const got = [];
      for (const k of bn) {
        if (got.length >= keep) break;
        if (got.some((g) => Math.abs(g[1] - k[1]) + Math.abs(g[2] - k[2]) < 5)) continue;
        got.push(k); out.x.push((k[1] + 0.5) * scale); out.y.push((k[2] + 0.5) * scale); out.s.push(scale); out.lev.push(L); out.d.push(describe(gx, gy, w, k[1], k[2]));
      }
    });
  }
  out.n = out.x.length; out.tiny = tiny(gray);
  return out;
}

// What the neighbourhood looks like: sixteen little compasses of edge direction. Ignores
// brightness and contrast, which is what lets a dirty photo match a clean one.
function describe(gx, gy, w, x, y) {
  const h = new Float32Array(128), step = (HALF * 2) / 16;
  for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) {
    const ox = (i - 7.5) * step, oy = (j - 7.5) * step, k = Math.round(y + oy) * w + Math.round(x + ox), gX = gx[k], gY = gy[k];
    const m = Math.sqrt(gX * gX + gY * gY) * Math.exp(-(ox * ox + oy * oy) / (HALF * HALF * 1.1)); if (m < 0.01) continue;
    const o = (Math.atan2(gY, gX) / (2 * Math.PI) + 1) * 8, o0 = Math.floor(o), fo = o - o0;
    const u = (i + 0.5) / 4 - 0.5, v = (j + 0.5) / 4 - 0.5, u0 = Math.floor(u), v0 = Math.floor(v), fu = u - u0, fv = v - v0;
    for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) {
      const U = u0 + a, V = v0 + b; if (U < 0 || V < 0 || U > 3 || V > 3) continue;
      const q = m * (a ? fu : 1 - fu) * (b ? fv : 1 - fv), base = (V * 4 + U) * 8;
      h[base + (o0 & 7)] += q * (1 - fo); h[base + ((o0 + 1) & 7)] += q * fo;
    }
  }
  let n = 0; for (let i = 0; i < 128; i++) n += h[i] * h[i]; n = Math.sqrt(n) || 1;
  let s = 0; for (let i = 0; i < 128; i++) { h[i] = Math.min(0.2, h[i] / n); s += h[i]; }
  for (let i = 0; i < 128; i++) h[i] = Math.sqrt(h[i] / (s || 1));
  return h;
}

const likeness = (a, b) => { let s = 0; for (let i = 0; i < 128; i += 4) s += a[i] * b[i] + a[i + 1] * b[i + 1] + a[i + 2] * b[i + 2] + a[i + 3] * b[i + 3]; return s; };

/* ---- pairing them up ----------------------------------------------------- */
function firstMatches(P, Q, reach) {
  const best = new Int32Array(P.n).fill(-1), val = new Float32Array(P.n), sec = new Float32Array(P.n), back = new Int32Array(Q.n).fill(-1), bval = new Float32Array(Q.n);
  const R = reach * Math.max(P.w, P.h);
  for (let i = 0; i < P.n; i++) {
    let b = -1, v = 0, s = 0; const d = P.d[i], px = P.x[i] / P.w, py = P.y[i] / P.h;
    for (let j = 0; j < Q.n; j++) {
      if (Math.abs(P.lev[i] - Q.lev[j]) > 2) continue;
      const dx = (Q.x[j] / Q.w - px) * P.w, dy = (Q.y[j] / Q.h - py) * P.h; if (Math.abs(dx) > R || Math.abs(dy) > R) continue;
      const k = likeness(d, Q.d[j]);
      if (k > bval[j]) { bval[j] = k; back[j] = i; }
      if (k > v) { if (b < 0 || Math.hypot(Q.x[b] - Q.x[j], Q.y[b] - Q.y[j]) > 9) s = v; v = k; b = j; }
      else if (k > s && Math.hypot(Q.x[b] - Q.x[j], Q.y[b] - Q.y[j]) > 9) s = k;
    }
    best[i] = b; val[i] = v; sec[i] = s;
  }
  const m = [];
  for (let i = 0; i < P.n; i++) {
    const j = best[i]; if (j < 0) continue;
    const g = (1 - val[i]) / Math.max(1e-6, 1 - sec[i]); // how much better than the runner-up
    const mutual = back[j] === i || (back[j] >= 0 && Math.hypot(P.x[back[j]] - P.x[i], P.y[back[j]] - P.y[i]) < 6);
    if (val[i] < 0.70 || g > (mutual ? 0.90 : 0.72)) continue;
    m.push({ x: P.x[i], y: P.y[i], u: Q.x[j], v: Q.y[j], w: (1.02 - g) * (mutual ? 1 : 0.6), s: Q.s[j] / P.s[i] });
  }
  return m;
}

// Once we roughly know where things went, look again right there: finds many more.
function guided(P, Q, f, rad) {
  const cell = rad * 2, nx = Math.ceil(Q.w / cell) + 1, ny = Math.ceil(Q.h / cell) + 1, grid = Array.from({ length: nx * ny }, () => []);
  for (let j = 0; j < Q.n; j++) grid[Math.floor(Q.y[j] / cell) * nx + Math.floor(Q.x[j] / cell)].push(j);
  const m = [];
  for (let i = 0; i < P.n; i++) {
    const [u, v] = f(P.x[i], P.y[i]); if (!(u > -rad && v > -rad && u < Q.w + rad && v < Q.h + rad)) continue;
    let b = -1, bv = 0; const cx = Math.floor(u / cell), cy = Math.floor(v / cell);
    for (let y = cy - 1; y <= cy + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) {
      if (x < 0 || y < 0 || x >= nx || y >= ny) continue;
      for (const j of grid[y * nx + x]) {
        if (Math.abs(P.lev[i] - Q.lev[j]) > 1) continue;
        const r = Math.hypot(Q.x[j] - u, Q.y[j] - v) / rad; if (r > 1) continue;
        const k = likeness(P.d[i], Q.d[j]) - r * r * 0.05; if (k > bv) { bv = k; b = j; }
      }
    }
    if (b >= 0 && bv > 0.72) m.push({ x: P.x[i], y: P.y[i], u: Q.x[b], v: Q.y[b], w: smooth((bv - 0.68) / 0.22), s: 1 });
  }
  return m;
}

/* ---- one flat fit -------------------------------------------------------- */
// Weighted least squares for a homography, held toward plain zoom-and-shift by `stiff`
// so a handful of bad points can't fold the picture.
function fitH(m, w, h, stiff = 0) {
  const A = Array.from({ length: 8 }, () => new Float64Array(9)), n = Math.max(w, h);
  const add = (r, y, q) => { for (let i = 0; i < 8; i++) { if (!r[i]) continue; for (let j = 0; j < 8; j++) A[i][j] += q * r[i] * r[j]; A[i][8] += q * r[i] * y; } };
  let W = 0;
  for (const p of m) {
    const x = p.x / n - 0.5, y = p.y / n - 0.5, u = p.u / n - 0.5, v = p.v / n - 0.5, q = p.q === undefined ? p.w : p.q; if (q <= 0) continue; W += q;
    add([x, y, 1, 0, 0, 0, -u * x, -u * y], u, q); add([0, 0, 0, x, y, 1, -v * x, -v * y], v, q);
  }
  const e = Math.max(1e-9, W * 0.0008) * stiff;
  A[6][6] += e * 3; A[7][7] += e * 3; add([1, 0, 0, 0, -1, 0, 0, 0], 0, e * 0.5); add([0, 1, 0, 1, 0, 0, 0, 0], 0, e * 0.5);
  for (let i = 0; i < 8; i++) A[i][i] += 1e-10;
  for (let c = 0; c < 8; c++) {
    let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-12) return null; [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < 8; r++) { if (r === c) continue; const k = A[r][c] / A[c][c]; if (k) for (let j = c; j < 9; j++) A[r][j] -= k * A[c][j]; }
  }
  const s = A.map((r, i) => r[8] / r[i]), H = [s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7], 1];
  const N = [1 / n, 0, -0.5, 0, 1 / n, -0.5, 0, 0, 1], M = [n, 0, 0.5 * n, 0, n, 0.5 * n, 0, 0, 1];
  return mul3(M, mul3(H, N));
}

export function sane(H, w, h, w2 = w, h2 = h) {
  if (!H || H.some((v) => !isFinite(v))) return false;
  const c = [[0, 0], [w, 0], [w, h], [0, h]].map(([x, y]) => { const k = H[6] * x + H[7] * y + H[8]; return k > 0.2 ? apply3(H, x, y) : null; });
  if (c.some((p) => !p)) return false;
  let area = 0; for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4], d = c[(i + 2) % 4]; area += a[0] * b[1] - b[0] * a[1]; if ((b[0] - a[0]) * (d[1] - b[1]) - (b[1] - a[1]) * (d[0] - b[0]) <= 0) return false; }
  const r = Math.abs(area / 2) / (w2 * h2);
  const tilt = Math.abs(Math.atan2(c[1][1] - c[0][1], c[1][0] - c[0][0]));
  return r > 0.25 && r < 3.6 && tilt < 0.60;
}

function ransac(m, w, h) {
  if (m.length < 8) return null;
  const r = rng(4242), n = Math.max(w, h), T = 0.040 * n; let best = null, bs = 0;
  const cum = []; let tot = 0; m.forEach((p) => cum.push(tot += p.w * p.w));
  const pick = () => { const v = r() * tot; let lo = 0, hi = cum.length - 1; while (lo < hi) { const k = (lo + hi) >> 1; if (cum[k] < v) lo = k + 1; else hi = k; } return m[lo]; };
  const score = (H, t) => { let s = 0; for (const p of m) { const k = H[6] * p.x + H[7] * p.y + H[8], dx = (H[0] * p.x + H[1] * p.y + H[2]) / k - p.u, dy = (H[3] * p.x + H[4] * p.y + H[5]) / k - p.v, e = (dx * dx + dy * dy) / (t * t); if (e < 1) s += p.w * (1 - e); } return s; };
  for (let it = 0; it < 2600; it++) {
    const a = pick(), b = pick(), dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy; if (L < n * n * 0.02) continue;
    const eu = b.u - a.u, ev = b.v - a.v, c = (dx * eu + dy * ev) / L, s = (dx * ev - dy * eu) / L, z = Math.hypot(c, s); if (z < 0.6 || z > 1.7 || Math.abs(s / z) > 0.45) continue;
    const H = [c, -s, a.u - c * a.x + s * a.y, s, c, a.v - s * a.x - c * a.y, 0, 0, 1], q = score(H, T);
    if (q > bs) {
      bs = q; best = H;
      // polish on the spot: a good start gets better quickly, a lucky one doesn't
      for (const [t, st] of [[T, 6], [T * 0.75, 2]]) {
        const G = refit(m, best, t, w, h, st); if (G && sane(G, w, h)) { const g = score(G, T); if (g > bs) { bs = g; best = G; } }
      }
    }
  }
  return best && { H: best, score: bs };
}
const errOf = (H, p) => { const [u, v] = apply3(H, p.x, p.y); return Math.hypot(u - p.u, v - p.v); };
function refit(m, H, t, w, h, stiff) {
  let G = H;
  for (let i = 0; i < 3; i++) { const q = m.map((p) => { const e = errOf(G, p) / t; return { ...p, q: e < 2.2 ? p.w / (1 + e * e * e * e) : 0 }; }).filter((p) => p.q > 0); if (q.length < 6) return null; const K = fitH(q, w, h, stiff); if (!K) return null; G = K; }
  return G;
}

/* ---- then bend ----------------------------------------------------------- */
// A loose net over the photo. Each match tugs its spot; the net resists bending, so
// lone bad matches lose and a whole seat back moves together.
export const NET = { w: 17, h: 17 };
function net(m, H, w, h, { bend = 0.55, tol = 0.012, rounds = 5 } = {}) {
  const nx = NET.w, ny = NET.h, N = nx * ny, n = Math.max(w, h), dx = new Float64Array(N), dy = new Float64Array(N);
  const pts = m.map((p) => { const [u, v] = apply3(H, p.x, p.y), gx = clamp(p.x / w, 0, 0.9999) * (nx - 1), gy = clamp(p.y / h, 0, 0.9999) * (ny - 1), i = Math.floor(gx), j = Math.floor(gy), a = gx - i, b = gy - j; return { k: j * nx + i, c: [(1 - a) * (1 - b), a * (1 - b), (1 - a) * b, a * b], rx: (p.u - u) / n, ry: (p.v - v) / n, w: p.w }; });
  const at = (p, d) => d[p.k] * p.c[0] + d[p.k + 1] * p.c[1] + d[p.k + nx] * p.c[2] + d[p.k + nx + 1] * p.c[3];
  let c = tol * 5;
  for (let it = 0; it < rounds; it++) {
    pts.forEach((p) => { const e = Math.hypot(at(p, dx) - p.rx, at(p, dy) - p.ry) / c; p.q = p.w / (1 + e * e) ** 2; });
    for (const [d, key] of [[dx, 'rx'], [dy, 'ry']]) solve(d, key);
    c = Math.max(tol, c * 0.62);
  }
  function solve(d, key) { // conjugate gradient on: data + bending + a slight pull to flat
    const mul = (v) => {
      const o = new Float64Array(N);
      for (const p of pts) { const e = p.q * at(p, v); o[p.k] += e * p.c[0]; o[p.k + 1] += e * p.c[1]; o[p.k + nx] += e * p.c[2]; o[p.k + nx + 1] += e * p.c[3]; }
      const st = (i, j, k) => { const e = bend * (v[i] - 2 * v[j] + v[k]); o[i] += e; o[j] -= 2 * e; o[k] += e; };
      for (let y = 0; y < ny; y++) for (let x = 1; x < nx - 1; x++) { const k = y * nx + x; st(k - 1, k, k + 1); }
      for (let y = 1; y < ny - 1; y++) for (let x = 0; x < nx; x++) { const k = y * nx + x; st(k - nx, k, k + nx); }
      const s2 = (i, j) => { const e = 0.030 * (v[i] - v[j]); o[i] += e; o[j] -= e; };
      for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const k = y * nx + x; if (x < nx - 1) s2(k, k + 1); if (y < ny - 1) s2(k, k + nx); o[k] += 0.0025 * v[k]; }
      return o;
    };
    const b = new Float64Array(N); for (const p of pts) { const e = p.q * p[key]; b[p.k] += e * p.c[0]; b[p.k + 1] += e * p.c[1]; b[p.k + nx] += e * p.c[2]; b[p.k + nx + 1] += e * p.c[3]; }
    const Ad = mul(d), r = new Float64Array(N), q = new Float64Array(N); let rr = 0; for (let i = 0; i < N; i++) { r[i] = b[i] - Ad[i]; q[i] = r[i]; rr += r[i] * r[i]; }
    for (let k = 0; k < 90 && rr > 1e-16; k++) { const Aq = mul(q); let qa = 0; for (let i = 0; i < N; i++) qa += q[i] * Aq[i]; const al = rr / qa; let r2 = 0; for (let i = 0; i < N; i++) { d[i] += al * q[i]; r[i] -= al * Aq[i]; r2 += r[i] * r[i]; } const be = r2 / rr; rr = r2; for (let i = 0; i < N; i++) q[i] = r[i] + be * q[i]; }
  }
  return { dx, dy, pts, at };
}
const netAt = (g, x, y, w, h) => { const nx = NET.w, ny = NET.h, gx = clamp(x / w, 0, 0.99999) * (nx - 1), gy = clamp(y / h, 0, 0.99999) * (ny - 1), i = Math.floor(gx), j = Math.floor(gy), a = gx - i, b = gy - j, k = j * nx + i, c = [(1 - a) * (1 - b), a * (1 - b), (1 - a) * b, a * b], n = Math.max(w, h); return [(g.dx[k] * c[0] + g.dx[k + 1] * c[1] + g.dx[k + nx] * c[2] + g.dx[k + nx + 1] * c[3]) * n, (g.dy[k] * c[0] + g.dy[k + 1] * c[1] + g.dy[k + nx] * c[2] + g.dy[k + nx + 1] * c[3]) * n]; };

/* ---- is it really the same spot? ----------------------------------------- */
// Corners that agree prove little: any two car interiors manage a few dozen by luck. On 391
// pairs of his job photos that show different spots, the first version said yes to 390. So two
// more questions. Does the match fall apart when it's nudged? A true one does, a lucky one
// doesn't care. And do the big shapes agree (seat edges, door frames, the console), whatever
// the dirt or the light? The numbers in `sure` were fitted to those photos and scored on days
// they had never seen: at 0 it finds 94 true ones in 100 and is fooled by 12 in 770.
function hits(P, Q, H, w, h, rad, grid, sx, sy) {
  let c = 0, seen = 0; const cell = grid.cell, nx = grid.nx, ny = grid.ny, R = rad * rad;
  for (let i = 0; i < P.n; i++) {
    const p = apply3(H, P.x[i], P.y[i]), u = p[0] + sx, v = p[1] + sy; if (!(u > 0 && v > 0 && u < w && v < h)) continue; seen++;
    const cx = Math.floor(u / cell), cy = Math.floor(v / cell); let hit = false;
    for (let y = Math.max(0, cy - 1); y <= Math.min(ny - 1, cy + 1) && !hit; y++) for (let x = Math.max(0, cx - 1); x <= Math.min(nx - 1, cx + 1) && !hit; x++) for (const j of grid.b[y * nx + x]) {
      if (Math.abs(P.lev[i] - Q.lev[j]) > 1) continue; const dx = Q.x[j] - u, dy = Q.y[j] - v; if (dx * dx + dy * dy > R) continue;
      if (likeness(P.d[i], Q.d[j]) > 0.82) { hit = true; break; }
    }
    if (hit) c++;
  }
  return [c, seen];
}
function nudge(P, Q, H, w, h) {
  const n = Math.max(w, h), rad = 0.012 * n, cell = rad * 2, nx = Math.ceil(w / cell) + 1, ny = Math.ceil(h / cell) + 1, grid = { cell, nx, ny, b: Array.from({ length: nx * ny }, () => []) };
  for (let j = 0; j < Q.n; j++) grid.b[Math.min(ny - 1, Math.floor(Q.y[j] / cell)) * nx + Math.min(nx - 1, Math.floor(Q.x[j] / cell))].push(j);
  const [here, seen] = hits(P, Q, H, w, h, rad, grid, 0, 0); let off = 0;
  for (let q = 0; q < 8; q++) for (const d of [0.05, 0.08]) { const [c, s] = hits(P, Q, H, w, h, rad, grid, Math.cos(q * Math.PI / 4) * d * n, Math.sin(q * Math.PI / 4) * d * n); off += c / Math.max(1, s) / 16; }
  off *= seen; return (here - off) / Math.sqrt(Math.max(4, off));
}
function tiny(im, S = 112) { // small and blurred: just the big shapes
  const s = S / Math.max(im.w, im.h), w = Math.max(8, Math.round(im.w * s)), h = Math.max(8, Math.round(im.h * s)), d = new Float32Array(w * h), kx = im.w / w, ky = im.h / h;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let t = 0, c = 0; const x0 = Math.floor(x * kx), x1 = Math.min(im.w, Math.max(x0 + 1, Math.floor((x + 1) * kx))), y0 = Math.floor(y * ky), y1 = Math.min(im.h, Math.max(y0 + 1, Math.floor((y + 1) * ky)));
    for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { t += im.d[j * im.w + i]; c++; } d[y * w + x] = t / Math.max(1, c);
  }
  return { w, h, d };
}
function compass(d, ok, w, h, cell) {
  const nx = Math.floor(w / cell), ny = Math.floor(h / cell), H = new Float32Array(nx * ny * 8), C = new Float32Array(nx * ny);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, cx = Math.floor(x / cell), cy = Math.floor(y / cell); if (cx >= nx || cy >= ny || !(ok[i] && ok[i - 1] && ok[i + 1] && ok[i - w] && ok[i + w])) continue; const c = cy * nx + cx; C[c]++;
    const gx = d[i + 1] - d[i - 1], gy = d[i + w] - d[i - w], m = Math.hypot(gx, gy); if (m < 2) continue; const o = (Math.atan2(gy, gx) / Math.PI + 1) * 4, o0 = Math.floor(o), f = o - o0; H[c * 8 + (o0 & 7)] += m * (1 - f); H[c * 8 + ((o0 + 1) & 7)] += m * f;
  }
  for (let c = 0; c < nx * ny; c++) { let n = 0; for (let k = 0; k < 8; k++) n += H[c * 8 + k] ** 2; n = Math.sqrt(n) + cell * cell * 0.6; for (let k = 0; k < 8; k++) H[c * 8 + k] /= n; }
  return { H, C, n: nx * ny };
}
function shapes(a, b, H, cell = 7) { // H in 0-1 coordinates
  const { w, h } = a, d = new Float32Array(w * h), ok = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = apply3(H, (x + 0.5) / w, (y + 0.5) / h), X = p[0] * b.w - 0.5, Y = p[1] * b.h - 0.5; if (!(X >= 0 && Y >= 0 && X < b.w - 1.001 && Y < b.h - 1.001)) continue;
    const x0 = X | 0, y0 = Y | 0, fx = X - x0, fy = Y - y0, i = y0 * b.w + x0, k = y * w + x; ok[k] = 1; d[k] = (b.d[i] * (1 - fx) + b.d[i + 1] * fx) * (1 - fy) + (b.d[i + b.w] * (1 - fx) + b.d[i + b.w + 1] * fx) * fy;
  }
  const A = compass(a.d, ok, w, h, cell), B = compass(d, ok, w, h, cell); let s = 0, W = 0;
  for (let c = 0; c < A.n; c++) { if (A.C[c] < cell * cell * 0.5) continue; let t = 0, p = 0, q = 0; for (let k = 0; k < 8; k++) { const u = A.H[c * 8 + k], v = B.H[c * 8 + k]; t += u * v; p += u * u; q += v * v; } s += t; W += Math.max(p, q); }
  return W ? s / W : 0;
}

/* ---- the whole job ------------------------------------------------------- */
// before, after: {w,h,d} greys. Gives back where each spot of the before is found in the
// after, in 0-1 coordinates: H (flat part) and net (the bend, as RG pairs), plus how sure.
export function alignGray(B, A, opt = {}) {
  const P = opt.fb || features(B), Q = opt.fa || features(A), w = B.w, h = B.h;
  const fail = (why) => ({ ok: false, sure: -9, conf: 0, why, H: null, net: null, safe: null, n: 0 });
  // Work in the before's pixels for both, so one tolerance means one thing.
  const kx = w / A.w, ky = h / A.h, Qn = { ...Q, x: Q.x.map((v) => v * kx), y: Q.y.map((v) => v * ky), w, h };
  let m = firstMatches(P, Qn, opt.reach || 0.34);
  let r = ransac(m, w, h); if (!r) return fail('few');
  const n = Math.max(w, h);
  let H = r.H;
  for (const [rad, t, st] of [[0.045, 0.022, 3], [0.032, 0.014, 1.5]]) {
    const g = guided(P, Qn, (x, y) => apply3(H, x, y), rad * n), G = refit(g, H, t * n, w, h, st);
    if (G && sane(G, w, h)) { H = G; m = g; }
  }
  const near = m.filter((p) => errOf(H, p) < 0.012 * n).length;
  const strong = near / Math.max(1, m.length);
  if (near < 14 || !sane(H, w, h)) return fail('weak');
  const HU = mul3([1 / w, 0, 0, 0, 1 / h, 0, 0, 0, 1], mul3(H, [w, 0, 0, 0, h, 0, 0, 0, 1])), sure = 2.8 * Math.log1p(Math.max(0, nudge(P, Qn, H, w, h))) + 32.5 * shapes(P.tiny, Q.tiny, HU) + 1.4 * Math.log(near / P.n) - 22.9;
  if (sure < (opt.sure || 0)) return fail('other');           // looks alike, but it's a different spot
  let bend = null, used = near;
  if (opt.bend !== false) {
    let g = net(m, H, w, h);
    const f = (x, y) => { const p = apply3(H, x, y), q = netAt(g, x, y, w, h); return [p[0] + q[0], p[1] + q[1]]; };
    const m2 = guided(P, Qn, f, 0.020 * n);
    g = net(m2, H, w, h, { bend: 0.34, tol: 0.007 });
    // a bend that folds or runs wild is worse than none
    if (netOk(g, H, w, h)) { bend = g; used = m2.filter((p) => { const q = f(p.x, p.y); return Math.hypot(q[0] - p.u, q[1] - p.v) < 0.010 * n; }).length; }
  }
  const N = NET.w * NET.h, nd = new Float32Array(N * 2);
  if (bend) for (let i = 0; i < N; i++) { nd[i * 2] = bend.dx[i] * n / w; nd[i * 2 + 1] = bend.dy[i] * n / h; }
  const conf = clamp(smooth((used - 14) / 110) * 0.7 + strong * 0.3);
  return { ok: true, sure, conf, H: HU, net: nd, safe: safeRect(HU, nd), n: used, tries: m.length, flat: near };
}

// For sorting a pile: are these two the same spot, and how good a before-and-after would they
// make? A closer crop can match harder than the shot from the same place, so how much of the
// picture both of them show counts for more. A tall shot against a wide one is tried both ways
// round: he shoots the before tall and the after wide as often as not.
export function alike(A, B, fa = features(A), fb = features(B)) {
  let r = alignGray(A, B, { fb: fa, fa: fb, bend: false }); const k = A.w / A.h / (B.w / B.h);
  if ((!r.ok || r.sure < 2) && (k > 1.3 || k < 0.77)) { const q = alignGray(B, A, { fb, fa, bend: false }); if (q.ok && q.sure > r.sure) r = q; }
  if (!r.ok) return null; const s = r.safe; return { sure: r.sure, worth: Math.min(4, r.sure) + (s ? 10 * (s.x1 - s.x0) * (s.y1 - s.y0) : -6) };
}

function netOk(g, H, w, h) {
  const nx = NET.w, ny = NET.h, n = Math.max(w, h), P = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const p = apply3(H, i / (nx - 1) * w, j / (ny - 1) * h), k = j * nx + i; if (Math.hypot(g.dx[k], g.dy[k]) > 0.12) return false; P.push([p[0] + g.dx[k] * n, p[1] + g.dy[k] * n]); }
  const cw = w / (nx - 1), ch = h / (ny - 1);
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = P[j * nx + i], b = P[j * nx + i + 1], c = P[(j + 1) * nx + i], ar = ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / (cw * ch); if (ar < 0.18 || ar > 5) return false; }
  return true;
}

// Where a spot of the before lands in the after, both 0-1. Reads the net with a smooth
// curve rather than straight joins, or long straight trim lines would show a kink.
const cub = (t) => { const a = t * t * t, b = t * t; return [-0.5 * a + b - 0.5 * t, 1.5 * a - 2.5 * b + 1, -1.5 * a + 2 * b + 0.5 * t, 0.5 * a - 0.5 * b]; };
export function where(H, nd, x, y) {
  const p = H ? apply3(H, x, y) : [x, y]; if (!nd) return p;
  const nx = NET.w, ny = NET.h, gx = clamp(x, 0, 0.99999) * (nx - 1), gy = clamp(y, 0, 0.99999) * (ny - 1), i = Math.floor(gx), j = Math.floor(gy), a = cub(gx - i), b = cub(gy - j);
  let u = 0, v = 0;
  for (let q = 0; q < 4; q++) { const r = clamp(j + q - 1, 0, ny - 1) * nx; for (let k = 0; k < 4; k++) { const w = a[k] * b[q], o = (r + clamp(i + k - 1, 0, nx - 1)) * 2; u += w * nd[o]; v += w * nd[o + 1]; } }
  return [p[0] + u, p[1] + v];
}

// The biggest upright box where both photos have a picture. Lines up to 2% outside are
// let through: the edge pixel stretched that far is invisible, a tighter crop isn't.
export function safeRect(H, nd, slack = 0.012) {
  const G = 48, ok = new Uint8Array(G * G);
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const [u, v] = where(H, nd, (i + 0.5) / G, (j + 0.5) / G); ok[j * G + i] = u >= -slack && v >= -slack && u <= 1 + slack && v <= 1 + slack ? 1 : 0; }
  let best = { x0: 0, y0: 0, x1: 1, y1: 1 }, bs = -1; const up = new Int32Array(G);
  for (let j = 0; j < G; j++) {
    for (let i = 0; i < G; i++) up[i] = ok[j * G + i] ? up[i] + 1 : 0;
    for (let i = 0; i < G; i++) { let lo = 99; for (let k = i; k < G; k++) { lo = Math.min(lo, up[k]); if (!lo) break; const w = k - i + 1, s = w * lo; if (s > bs) { bs = s; best = { x0: i / G, x1: (k + 1) / G, y0: (j + 1 - lo) / G, y1: (j + 1) / G }; } } }
  }
  if (bs < G * G * 0.16) return null;
  return best;
}

/* ---- light --------------------------------------------------------------- */
// Phones re-guess exposure and colour every shot. This nudges both photos to meet in the
// middle, judged by the parts that didn't change much, and never far: a clean car should
// look cleaner because it is, not because this turned it up.
export function matchLight(b, a) { // two same-size RGBA arrays, already lined up
  const n = b.length / 4, d = [];
  for (let i = 0; i < n; i++) { const k = i * 4, lb = b[k] * 0.3 + b[k + 1] * 0.59 + b[k + 2] * 0.11, la = a[k] * 0.3 + a[k + 1] * 0.59 + a[k + 2] * 0.11; if (lb < 14 || la < 14 || lb > 242 || la > 242) continue; d.push([Math.log(la / lb), i]); }
  const one = { gain: [1, 1, 1], gamma: [1, 1, 1], sat: 1 };
  if (d.length < n * 0.15) return { b: one, a: one };
  d.sort((x, y) => x[0] - y[0]);
  // cleaning darkens (dust off) far more than it lightens, so the honest exposure shift
  // sits above the middle of the pack
  const mid = d.slice(Math.floor(d.length * 0.48), Math.floor(d.length * 0.80)), sum = [0, 0, 0, 0, 0, 0];
  mid.forEach(([, i]) => { for (let c = 0; c < 3; c++) { sum[c] += b[i * 4 + c]; sum[c + 3] += a[i * 4 + c]; } });
  const lin = (v) => Math.pow(v / mid.length / 255, 2.2), rat = [0, 1, 2].map((c) => lin(sum[c + 3]) / Math.max(1e-4, lin(sum[c])));
  const all = Math.pow(rat[0] * rat[1] * rat[2], 1 / 3), lim = (v, k) => clamp(v, 1 / k, k);
  const g = rat.map((r) => lim(all, 1.9) * lim(r / all, 1.10)), f = (r) => Math.pow(r, 1 / 2.2);
  return { b: { gain: g.map((r) => f(Math.pow(r, 0.42))), gamma: [1, 1, 1], sat: 1 }, a: { gain: g.map((r) => f(Math.pow(r, -0.50))), gamma: [1, 1, 1], sat: 1 } };
}
export { inv3 };
