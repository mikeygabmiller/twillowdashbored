// The detailing tools: how each one travels over the photo, and the map of when every
// spot gets cleaned. Distances here are in "photo heights" (x runs 0 to the photo's
// width/height ratio, y runs 0 to 1), so a circle is a circle on any photo.
import { clamp, lerp, smooth, step, inOutSine, outCubic, wobble, inOutCubic } from './util.js';

export const NEVER = 90;

// The order is the order on the tool tray: the crowd-pleasers first.
export const TOOLS = [
  { id: 'spray', name: 'Pressure wash', short: 'Wash', best: ['exterior', 'mat', 'cargo'], hand: true },
  { id: 'foam', name: 'Foam and rinse', short: 'Foam', best: ['exterior', 'mat', 'cargo'], hand: true },
  { id: 'extract', name: 'Extractor', short: 'Extract', best: ['seat', 'floor'], hand: true },
  { id: 'squeegee', name: 'Squeegee', short: 'Squeegee', best: ['glass', 'exterior', 'dash'], hand: true },
  { id: 'tape', name: 'Pull the tape', short: 'Tape', best: ['any'], hand: false },
  { id: 'peel', name: 'Peel it off', short: 'Peel', best: ['any'], hand: false },
  { id: 'polish', name: 'Polisher', short: 'Polish', best: ['headlight', 'exterior'], hand: true },
  { id: 'steam', name: 'Steam', short: 'Steam', best: ['seat', 'dash'], hand: true },
  { id: 'slide', name: 'Slide', short: 'Slide', best: ['any'], hand: false },
  { id: 'snap', name: 'Quick cuts', short: 'Cuts', best: ['any'], hand: false },
];
export const toolById = (id) => TOOLS.find((t) => t.id === id) || TOOLS[0];

/* ---- the clean-time map --------------------------------------------------
 * For every spot, the first moment the tool's edge crosses it. Worked out from the
 * path exactly (not stamped in steps), so the edge stays smooth however fast it moves.
 * Just outside the tool's reach the time climbs steeply instead of jumping, which is
 * what keeps that edge clean when it's drawn. */
const EDGE = 0.07, CLIMB = 4;                                        // share of the tool's width that feathers
export function newMap(asp, size = 600) {
  const w = asp >= 1 ? size : Math.max(8, Math.round(size * asp));
  const h = asp >= 1 ? Math.max(8, Math.round(size / asp)) : size;
  return { w, h, asp, edge: EDGE, climb: CLIMB, data: new Float32Array(w * h).fill(NEVER) };
}

export function sweepBar(map, a, b, hw) {
  const { w, h, asp, data, edge: EDGE, climb: CLIMB } = map;
  // Each end measures with its own angle. Use one angle for both and a turning bar
  // leaves pinholes, because this step's end line isn't the next step's start line.
  const tx = Math.cos(a.ang), ty = Math.sin(a.ang), ux = Math.cos(b.ang), uy = Math.sin(b.ang), out = hw * (1 + EDGE);
  const x0 = Math.min(a.x - Math.abs(tx) * out, b.x - Math.abs(ux) * out), x1 = Math.max(a.x + Math.abs(tx) * out, b.x + Math.abs(ux) * out);
  const y0 = Math.min(a.y - Math.abs(ty) * out, b.y - Math.abs(uy) * out), y1 = Math.max(a.y + Math.abs(ty) * out, b.y + Math.abs(uy) * out);
  const px = 1.5 / h;
  const c0 = Math.max(0, Math.floor(((x0 - px) / asp) * w)), c1 = Math.min(w - 1, Math.ceil(((x1 + px) / asp) * w));
  const r0 = Math.max(0, Math.floor((y0 - px) * h)), r1 = Math.min(h - 1, Math.ceil((y1 + px) * h));
  for (let r = r0; r <= r1; r++) {
    const qy = (r + 0.5) / h;
    for (let c = c0; c <= c1; c++) {
      const qx = ((c + 0.5) / w) * asp;
      const d0 = (qy - a.y) * tx - (qx - a.x) * ty, d1 = (qy - b.y) * ux - (qx - b.x) * uy, den = d0 - d1;
      if (d0 * d1 > 0 || Math.abs(den) < 1e-9) continue;
      const s = d0 / den, cx = a.x + (b.x - a.x) * s, cy = a.y + (b.y - a.y) * s;
      const u = Math.abs((qx - cx) * (tx + (ux - tx) * s) + (qy - cy) * (ty + (uy - ty) * s));
      if (u > out) continue;
      const t = a.t + (b.t - a.t) * s + CLIMB * smooth((u / hw - (1 - EDGE)) / (2 * EDGE));
      const k = r * w + c;
      if (t < data[k]) data[k] = t;
    }
  }
}

export function sweepDisc(map, a, b, rad) {
  const { w, h, asp, data, edge: EDGE, climb: CLIMB } = map, out = rad * (1 + EDGE);
  const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
  const c0 = Math.max(0, Math.floor(((Math.min(a.x, b.x) - out) / asp) * w)), c1 = Math.min(w - 1, Math.ceil(((Math.max(a.x, b.x) + out) / asp) * w));
  const r0 = Math.max(0, Math.floor((Math.min(a.y, b.y) - out) * h)), r1 = Math.min(h - 1, Math.ceil((Math.max(a.y, b.y) + out) * h));
  for (let r = r0; r <= r1; r++) {
    const qy = (r + 0.5) / h;
    for (let c = c0; c <= c1; c++) {
      const qx = ((c + 0.5) / w) * asp;
      const s = L2 > 1e-9 ? clamp(((qx - a.x) * dx + (qy - a.y) * dy) / L2) : 0;
      const ex = qx - a.x - dx * s, ey = qy - a.y - dy * s, d = Math.sqrt(ex * ex + ey * ey);
      if (d > out) continue;
      const t = a.t + (b.t - a.t) * s + CLIMB * smooth((d / rad - (1 - EDGE)) / (2 * EDGE));
      const k = r * w + c;
      if (t < data[k]) data[k] = t;
    }
  }
}

function fillMap(map, path, brush) {
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    if (!a.on || !b.on) continue;
    if (brush.kind === 'bar') sweepBar(map, a, b, brush.hw); else sweepDisc(map, a, b, brush.r);
  }
  return map;
}

// Whatever a hand-drawn wash missed lets go right after it, top to bottom.
export function finishMap(map, dur, S) {
  const { w, h, data } = map;
  for (let r = 0, k = 0; r < h; r++) { const t = dur + 0.03 + 0.5 * clamp(((r + 0.5) / h - S.y0) / (S.y1 - S.y0)); for (let c = 0; c < w; c++, k++) if (data[k] > t) data[k] = t; }
}

/* ---- where the tool is at any moment ------------------------------------- */
const HZ = 60;
function track(dur, at) {
  const out = [];
  for (let i = 0, n = Math.ceil(dur * HZ); i <= n; i++) { const t = Math.min(dur, i / HZ); out.push(Object.assign({ t, on: 1, ang: 0 }, at(t))); }
  return out;
}
export function poseAt(path, t) {
  if (!path.length) return null;
  if (t <= path[0].t) return path[0];
  const last = path[path.length - 1];
  if (t >= last.t) return last;
  let lo = 0, hi = path.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (path[m].t <= t) lo = m; else hi = m; }
  const a = path[lo], b = path[hi], f = (t - a.t) / Math.max(1e-6, b.t - a.t);
  return { t, x: lerp(a.x, b.x, f), y: lerp(a.y, b.y, f), ang: lerp(a.ang, b.ang, f), on: Math.min(a.on, b.on), lift: lerp(a.lift || 0, b.lift || 0, f) };
}
// The camera's smooth version of the same path: averaged both ways in time, so it
// leads into a move instead of trailing behind it.
function drift(path, key, tau) {
  const v = path.map((p) => p[key]), k = 1 - Math.exp(-1 / (HZ * tau));
  let y = v[0]; for (let i = 0; i < v.length; i++) v[i] = y += (v[i] - y) * k;
  y = v[v.length - 1]; for (let i = v.length - 1; i >= 0; i--) v[i] = y += (v[i] - y) * k;
  return v;
}

/* Back and forth, the way a hand does it: slows into each turn, drops to the next
 * row while turning, never perfectly straight. */
function passes(S, { n, along, per, over, seed, tilt = 0.09, wob = 1 }) {
  const w1 = wobble(seed), w2 = wobble(seed + 5), long = along === 'x' ? [S.x0 - over, S.x1 + over] : [S.y0 - over, S.y1 + over];
  const c0 = along === 'x' ? S.y0 : S.x0, cell = ((along === 'x' ? S.y1 - S.y0 : S.x1 - S.x0)) / n, turn = 0.15;
  return {
    cell, dur: n * per,
    at: (t) => {
      const p = Math.min(n - 1e-6, t / per), k = Math.floor(p), f = p - k, dir = k % 2 ? -1 : 1;
      const e = lerp(f, inOutSine(f), 0.72), m = dir > 0 ? lerp(long[0], long[1], e) : lerp(long[1], long[0], e);
      let c = c0 + cell * (k + 0.5);
      if (f > 1 - turn && k < n - 1) c += cell * smooth((f - (1 - turn)) / (2 * turn));
      if (f < turn && k > 0) c -= cell * (1 - smooth((f + turn) / (2 * turn)));
      const j = cell * 0.05 * wob, vel = Math.sin(Math.PI * f) * dir;
      const lean = tilt * vel + w2(t * 1.3) * 0.03;
      return along === 'x'
        ? { x: m, y: c + w1(t * 2.1) * j, ang: Math.PI / 2 + lean }
        : { x: c + w1(t * 2.1) * j, y: m, ang: -lean };
    },
  };
}

/* Straight pulls toward you, lifting between them. */
function pulls(S, { n, per, gap, over, seed, reach }) {
  const w1 = wobble(seed), cell = (S.x1 - S.x0) / n, each = per + gap;
  return {
    cell, dur: n * per + (n - 1) * gap,
    at: (t) => {
      const k = Math.min(n - 1, Math.floor(t / each)), f = t - k * each, y0 = S.y0 - over, y1 = S.y1 + reach;
      const cx = S.x0 + cell * (k + 0.5);
      if (f <= per) {
        const u = f / per, e = lerp(u, inOutSine(u), 0.45);
        return { x: cx + w1(t * 1.7) * cell * 0.012, y: lerp(y0, y1, e), ang: w1(t * 1.1 + 4) * 0.022, on: 1, lift: 0 };
      }
      const u = inOutCubic((f - per) / gap);
      return { x: cx + cell * u, y: lerp(y1, y0, u), ang: 0, on: 0, lift: Math.sin(Math.PI * u) };
    },
  };
}

// How wide each tool cleans when he's holding it.
export const REACH = { spray: 0.105, foam: 0.13, squeegee: 0.15, extract: 0.125, polish: 0.12, steam: 0.115 };
// Pads and steam don't have a hard edge. [how much of the width feathers, how slowly]
export const SOFT = { polish: [0.34, 1.5], steam: [0.30, 1.2] };
export const soften = (map, id) => { if (SOFT[id]) [map.edge, map.climb] = SOFT[id]; return map; };

// A path he drew with his finger, squeezed or stretched to fit the reel. Pauses go,
// speed changes stay. Between strokes the tool lifts and takes a moment to get there.
export function retime(pts, target) {
  const out = []; let t = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[i - 1];
    if (q && !p.on && !q.on) continue;
    if (q && q.on && p.on) t += Math.min(p.t - q.t, 0.05);
    else if (q) { const far = Math.hypot(p.x - q.x, p.y - q.y), gap = 0.10 + far * 0.30; if (far > 0.03) out.push({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, on: 0, lift: 1, t: t + gap / 2 }); t += gap; }
    out.push({ x: p.x, y: p.y, on: p.on, lift: 0, t });
  }
  const k = target / Math.max(0.2, t);
  out.forEach((p) => { p.t *= k; });
  return out;
}

/* Everything a tool needs to play: how long, the map, and where it is. `S` is the part
 * of the photo both shots share, `vw`/`vh` what the screen shows of it at once. */
export function plan(id, ctx) {
  const { asp, S, vw, vh, seed = 7, speed = 1, hand } = ctx;
  const W = S.x1 - S.x0, H = S.y1 - S.y0, wide = W > vw * 1.36, k = 1 / speed;
  const map = newMap(asp);
  let out = { id, pre: 0, dur: 3, path: [], brush: null, wide };

  if (hand && hand.length > 8) {
    const target = clamp(hand[hand.length - 1].t, 3.4, 6.2) * k, pts = retime(hand, target), rad = (REACH[id] || 0.11) * Math.min(1, vh);
    let ang = 0;
    out.path = pts.map((p, i) => {
      const q = pts[Math.max(0, i - 3)], dx = p.x - q.x, dy = p.y - q.y;
      if (Math.hypot(dx, dy) > 0.004) { const want = Math.atan2(dx * 0.35, 1) * -0.5; ang = lerp(ang, want, 0.2); }
      return { t: p.t, x: p.x, y: p.y, on: p.on, lift: p.lift || 0, ang };
    });
    out.brush = { kind: 'disc', r: rad, hw: rad };
    soften(map, id);
    out.dur = target; out.hand = true;
    out.pre = id === 'foam' ? 1.5 * Math.max(1, k) : id === 'squeegee' || id === 'extract' ? 0.55 : 0;
  } else if (id === 'spray') {
    const p = wide
      ? passes(S, { n: Math.max(4, Math.round(W / (vw * 0.46))), along: 'y', per: 0.66 * k, over: 0.05, seed })
      : passes(S, { n: 5, along: 'x', per: 0.80 * k, over: 0.05, seed });
    out.dur = p.dur; out.path = track(p.dur, p.at); out.brush = { kind: 'bar', hw: p.cell * 0.5 * 1.26 };
  } else if (id === 'foam') {
    const p = wide
      ? passes(S, { n: Math.max(3, Math.round(W / (vw * 0.62))), along: 'y', per: 0.74 * k, over: 0.06, seed, tilt: 0.07 })
      : passes(S, { n: 4, along: 'x', per: 0.72 * k, over: 0.06, seed, tilt: 0.07 });
    out.pre = 1.75 * k; out.dur = p.dur; out.path = track(p.dur, p.at); out.brush = { kind: 'bar', hw: p.cell * 0.5 * 1.28 };
  } else if (id === 'squeegee') {
    const n = wide ? Math.max(3, Math.round(W / (vw * 0.60))) : 2;
    const p = pulls(S, { n, per: (wide ? 1.05 : 1.45) * k, gap: 0.34 * k, over: 0.03, seed, reach: 0.05 });
    out.pre = 0.75 * k; out.dur = p.dur; out.path = track(p.dur, p.at); out.brush = { kind: 'bar', hw: p.cell * 0.5 * 1.10 };
  } else if (id === 'extract') {
    const n = wide ? Math.max(4, Math.round(W / (vw * 0.42))) : 3;
    const p = pulls(S, { n, per: (wide ? 0.80 : 1.10) * k, gap: 0.26 * k, over: 0.03, seed: seed + 3, reach: 0.06 });
    out.pre = 0.65 * k; out.dur = p.dur; out.path = track(p.dur, p.at); out.brush = { kind: 'bar', hw: p.cell * 0.5 * 1.08 };
    out.nap = [1, S.x0, p.cell];
  } else if (id === 'polish') {
    const n = wide ? Math.max(4, Math.round(W / (vw * 0.44))) : 4;
    const p = passes(S, { n, along: wide ? 'y' : 'x', per: (wide ? 0.80 : 1.0) * k, over: 0.02, seed, tilt: 0 });
    const r = p.cell * 0.5 * 1.36;
    out.dur = p.dur;
    out.path = track(p.dur, (t) => { const q = p.at(t), a = t * 7.5; return { x: q.x + Math.cos(a) * r * 0.13, y: q.y + Math.sin(a) * r * 0.13, ang: 0 }; });
    out.brush = { kind: 'disc', r }; soften(map, id);
  } else if (id === 'steam') {
    const p = wide
      ? passes(S, { n: Math.max(4, Math.round(W / (vw * 0.44))), along: 'y', per: 0.78 * k, over: 0.02, seed, tilt: 0, wob: 1.6 })
      : passes(S, { n: 4, along: 'x', per: 0.92 * k, over: 0.02, seed, tilt: 0, wob: 1.6 });
    const r = p.cell * 0.5 * 1.42;
    out.dur = p.dur; out.path = track(p.dur, p.at); out.brush = { kind: 'disc', r, hw: r }; soften(map, id);
  } else if (id === 'tape') {
    // Right side first, stop on the 50/50, then the tape comes off and the rest follows.
    const cx = ctx.cx, t1 = 0.62 * k, hold = 1.25 * k, off = 0.85 * k, t2 = t1 + hold + off;
    out.dur = t2 + 0.75 * k; out.tape = { x: cx, slap: -0.42, off0: t1 + hold, off1: t1 + hold + off };
    out.marks = [0, t1, t2, out.dur];
    for (let r = 0; r < map.h; r++) for (let c = 0; c < map.w; c++) {
      const x = ((c + 0.5) / map.w) * asp, y = (r + 0.5) / map.h, slant = (y - 0.5) * 0.10;
      map.data[r * map.w + c] = x >= cx
        ? ((x - cx) / Math.max(0.05, S.x1 - cx)) * t1 * 0.9 + slant * 0.6 + 0.05
        : t2 + ((cx - x) / Math.max(0.05, cx - S.x0)) * (out.dur - t2) * 0.9 + slant * 0.5 + 0.03;
    }
    // Which side of the line each spot is on is drawn crisp by the shader, not by this map.
    out.hardX = cx;
    out.path = track(out.dur, (t) => ({ x: lerp(cx - 0.02, cx + 0.02, smooth(t / out.dur)), y: 0.5 }));
    map.done = true;
  } else if (id === 'peel') {
    out.dur = 2.5 * k;
    out.path = track(out.dur, (t) => ({ x: ctx.cx, y: 0.5, p: t / out.dur }));
    map.done = true;
  } else if (id === 'slide') {
    // In to the middle, stop, back a touch to tease, then all the way.
    out.dur = 4.3 * k;
    const line = (u) => u < 0.26 ? lerp(-0.06, 0.52, outCubic(u / 0.26))
      : u < 0.44 ? lerp(0.52, 0.46, smooth((u - 0.26) / 0.18))
      : u < 0.60 ? lerp(0.46, 0.30, inOutCubic((u - 0.44) / 0.16))
      : lerp(0.30, 1.08, inOutCubic((u - 0.60) / 0.40));
    out.line = (t) => line(clamp(t / out.dur));
    out.path = track(out.dur, (t) => ({ x: S.x0 + vw / 2 + (W - vw) * smooth(t / out.dur), y: 0.5 }));
    map.done = true;
  } else if (id === 'snap') {
    out.dur = 3.6 * k;
    out.path = track(out.dur, () => ({ x: (S.x0 + S.x1) / 2, y: 0.5 }));
    map.done = true;
  }

  // The mess goes last, so the reveal ends on it. When it's on the left, start from the right.
  if (wide && !out.hand && !map.done && ctx.cx < S.x0 + W * 0.46) out.path.forEach((p) => { p.x = S.x0 + S.x1 - p.x; p.ang = -p.ang; });
  if (!map.done) fillMap(map, out.path, out.brush);
  if (out.hand) finishMap(map, out.dur, S);
  out.map = map;
  const cam = drift(out.path, 'x', wide ? 0.55 : 0.8), camY = drift(out.path, 'y', 0.9);
  out.follow = (t) => {
    const i = clamp((t / Math.max(out.dur, 0.01)) * (cam.length - 1), 0, cam.length - 1), a = Math.floor(i), b = Math.min(cam.length - 1, a + 1);
    return [lerp(cam[a], cam[b], i - a), lerp(camY[a], camY[b], i - a)];
  };
  return out;
}

export { step };
