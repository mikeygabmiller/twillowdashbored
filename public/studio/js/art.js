// Everything drawn rather than photographed: painter's tape with marker on it, the tools
// in his hand, and the wall the finished prints get taped to.
import { clamp, lerp, rng, hash, makeCanvas, smooth, typeset } from './util.js';
import { balance } from './say.js';

export const MARKER = '"Covered By Your Grace"';
export const SIGN = '"Barlow Condensed"';
export const TYPE = 'Barlow';
export const INK = '#0c0f16';
export const TAPES = {
  blue: ['#4a9fe2', '#2f86cd', '#236fb0'],
  green: ['#a9d35c', '#8fbf3f', '#76a42e'],
  yellow: ['#ffd84a', '#f7c521', '#dda70f'],
  white: ['#fbfaf6', '#efede6', '#dcd9cf'],
};

/* ---- tape ---------------------------------------------------------------- */
function torn(r, h, amp) {
  // One ragged end: the crepe tears in little steps, not a zigzag.
  const pts = []; let y = 0, x = r() * amp;
  while (y < h) {
    pts.push([x, y]);
    const d = h * (0.03 + r() * 0.075);
    y += d; x = clamp(x + (r() - 0.5) * amp * 1.5, 0, amp);
    if (r() < 0.28) { pts.push([x, Math.min(h, y)]); x = clamp(x + (r() < 0.5 ? -1 : 1) * amp * 0.55, 0, amp); }
  }
  pts.push([x, h]);
  return pts;
}

export function tapePath(ctx, w, h, seed, amp = h * 0.12, cut = [true, true]) {
  const r = rng(seed), a = torn(r, h, amp), b = torn(r, h, amp);
  ctx.beginPath();
  ctx.moveTo(cut[0] ? a[0][0] : 0, 0);
  if (cut[1]) b.forEach(([x, y]) => ctx.lineTo(w - amp + x, y)); else { ctx.lineTo(w, 0); ctx.lineTo(w, h); }
  if (cut[0]) for (let i = a.length - 1; i >= 0; i--) ctx.lineTo(a[i][0], a[i][1]); else ctx.lineTo(0, h);
  ctx.closePath();
}

// The paper itself: fine wrinkles across the width, a few deeper ones, a soft sheen.
export function tapePaper(ctx, w, h, seed, color = 'blue') {
  const r = rng(seed ^ 0x51f1), [hi, mid, lo] = TAPES[color] || TAPES.blue;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, hi); g.addColorStop(0.18, mid); g.addColorStop(0.82, mid); g.addColorStop(1, lo);
  ctx.fillStyle = g; ctx.fillRect(-2, -2, w + 4, h + 4);
  const u = h / 100;
  for (let x = 0; x < w; x += (0.9 + r() * 2.2) * u) {
    const v = r(), len = 0.35 + r() * 0.75, y0 = (r() * 1.2 - 0.2) * h;
    ctx.globalAlpha = 0.035 + v * 0.10;
    ctx.fillStyle = r() < 0.52 ? '#fff' : '#06223d';
    ctx.fillRect(x, y0, (0.35 + r() * 0.9) * u, len * h);
  }
  for (let i = 0, n = Math.round(w / h * 2.2); i < n; i++) {
    const x = r() * w, k = (r() - 0.5) * 0.10 * h;
    ctx.globalAlpha = 0.10 + r() * 0.12; ctx.strokeStyle = '#06223d'; ctx.lineWidth = u * 0.9;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.quadraticCurveTo(x + k, h * 0.5, x + k * 0.4, h); ctx.stroke();
    ctx.globalAlpha *= 1.1; ctx.strokeStyle = '#fff';
    ctx.beginPath(); ctx.moveTo(x + u * 1.3, 0); ctx.quadraticCurveTo(x + k + u * 1.3, h * 0.5, x + k * 0.4 + u * 1.3, h); ctx.stroke();
  }
  ctx.globalAlpha = 0.16;
  const s = ctx.createLinearGradient(0, 0, 0, h);
  s.addColorStop(0, 'rgba(255,255,255,.9)'); s.addColorStop(0.10, 'rgba(255,255,255,0)');
  s.addColorStop(0.9, 'rgba(0,20,40,0)'); s.addColorStop(1, 'rgba(0,20,40,.9)');
  ctx.fillStyle = s; ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = 1;
}

/* Marker lettering: set letter by letter, each a hair off the line like a real hand. */
export function markerWidth(ctx, text, size) {
  ctx.font = `${size}px ${MARKER}`;
  return ctx.measureText(text).width;
}
export function markerText(ctx, text, x, y, size, { color = INK, seed = 1, weight = 0.05 } = {}) {
  const r = rng(hash(text) ^ seed);
  ctx.save();
  ctx.font = `${size}px ${MARKER}`; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.lineWidth = size * weight;
  const slope = (r() - 0.5) * 0.012;
  for (let i = 0; i < text.length; i++) {
    const cx = ctx.measureText(text.slice(0, i)).width, ch = text[i];
    if (ch === ' ') continue;
    ctx.save();
    ctx.translate(x + cx, y + cx * slope + (r() - 0.5) * size * 0.045);
    ctx.rotate((r() - 0.5) * 0.045);
    ctx.globalAlpha = 0.94;
    ctx.strokeText(ch, 0, 0); ctx.fillText(ch, 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

const cache = new Map();
export function remember(key, make) {
  let c = cache.get(key);
  if (!c) {
    c = make(); cache.set(key, c);
    if (cache.size > 90) cache.delete(cache.keys().next().value);
  } else { cache.delete(key); cache.set(key, c); }
  return c;
}
export const forgetArt = () => cache.clear();

// A strip with words on it, sized to the words. Returned canvas has `pad` round it for
// the shadow; `lift` 0 is stuck flat, 1 is still in the air.
export function tapeLabel(text, size, { color = 'blue', seed = 0, min = 0, k = 1 } = {}) {
  const px = Math.max(8, Math.round(size * k));
  return remember(`lab|${text}|${px}|${color}|${seed}|${Math.round(min * k)}`, () => {
    const probe = makeCanvas(4, 4).getContext('2d'), tw = markerWidth(probe, text, px);
    const h = px * 1.30, w = Math.max(min * k, tw + px * 1.05), pad = Math.ceil(px * 0.42);
    const c = makeCanvas(w + pad * 2, h + pad * 2), g = c.getContext('2d'), sd = hash(text) + seed;
    g.translate(pad, pad);
    tapePath(g, w, h, sd);
    g.shadowColor = 'rgba(8,16,28,.42)'; g.shadowBlur = px * 0.16; g.shadowOffsetY = px * 0.07;
    g.fillStyle = TAPES[color][1]; g.fill(); g.shadowColor = 'transparent';
    g.save(); tapePath(g, w, h, sd); g.clip(); tapePaper(g, w, h, sd, color); g.restore();
    markerText(g, text, (w - tw) / 2, h * 0.5 + px * 0.33, px, { seed: sd });
    c.pad = pad; c.w0 = w; c.h0 = h;
    return c;
  });
}
export function tapeBlank(w, h, { color = 'blue', seed = 3, cut = [true, true] } = {}) {
  w = Math.round(w); h = Math.round(h);
  return remember(`tape|${w}|${h}|${color}|${seed}|${cut}`, () => {
    const pad = Math.ceil(h * 0.35), c = makeCanvas(w + pad * 2, h + pad * 2), g = c.getContext('2d');
    g.translate(pad, pad);
    tapePath(g, w, h, seed, h * 0.10, cut);
    g.shadowColor = 'rgba(8,16,28,.40)'; g.shadowBlur = h * 0.14; g.shadowOffsetY = h * 0.05;
    g.fillStyle = TAPES[color][1]; g.fill(); g.shadowColor = 'transparent';
    g.save(); tapePath(g, w, h, seed, h * 0.10, cut); g.clip(); tapePaper(g, w, h, seed, color); g.restore();
    c.pad = pad; c.w0 = w; c.h0 = h;
    return c;
  });
}

// Centre a label at x,y. `s` scales it, `rot` turns it.
export function put(ctx, c, x, y, { rot = 0, s = 1, a = 1, sx = 1, sy = 1 } = {}) {
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= a; ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s * sx, s * sy);
  ctx.drawImage(c, -c.width / 2, -c.height / 2); ctx.restore();
}

/* ---- tools --------------------------------------------------------------- */
// Shading across a round bar seen from the side.
function bar(ctx, x0, x1, r0, r1, stops) {
  const R = Math.max(r0, r1), g = ctx.createLinearGradient(0, -R, 0, R);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(x0, -r0); ctx.lineTo(x1, -r1); ctx.lineTo(x1, r1); ctx.lineTo(x0, r0); ctx.closePath(); ctx.fill();
}
const BLACK = ['#3b4046', '#5b6168', '#23272b', '#14171a', '#0a0c0e'];
const STEEL = ['#8e979f', '#f3f6f8', '#b7bfc6', '#6d767e', '#4a525a'];
const BRASS = ['#8a6a24', '#f6dc92', '#c79a3c', '#8d6a22', '#5d4413'];
const WHITE = ['#d6d9db', '#ffffff', '#eceeef', '#b9bfc3', '#8f979c'];
const RED = ['#8d1018', '#ff4a55', '#e31924', '#a70f18', '#6d070e'];

// The lance. The white tip is the 40 degree one: the one that's safe on paint.
export function drawWand(k) {
  return remember('wand|' + k.toFixed(3), () => {
    const L = 1500 * k, c = makeCanvas(L + 80 * k, 220 * k), g = c.getContext('2d');
    g.translate(40 * k, 110 * k); g.scale(k, k);
    bar(g, 0, 10, 13, 15, WHITE); bar(g, 10, 52, 17, 17, WHITE);
    g.fillStyle = 'rgba(0,0,0,.18)'; for (let i = 0; i < 4; i++) g.fillRect(17 + i * 9, -17, 3, 34);
    g.fillStyle = '#20262b'; g.beginPath(); g.ellipse(1, 0, 3.5, 8, 0, 0, 7); g.fill();
    bar(g, 52, 72, 14, 14, STEEL); bar(g, 72, 118, 23, 23, BRASS);
    g.fillStyle = 'rgba(60,40,5,.35)'; for (let i = 0; i < 5; i++) g.fillRect(77 + i * 8, -23, 3.4, 46);
    bar(g, 118, 132, 18, 15, BRASS); bar(g, 132, 640, 13, 13, STEEL);
    bar(g, 640, 668, 22, 27, BLACK); bar(g, 668, 1130, 27, 27, BLACK);
    g.fillStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < 26; i++) g.fillRect(688 + i * 16.5, -27, 6, 54);
    bar(g, 1130, 1150, 29, 29, RED); bar(g, 1150, 1500, 30, 44, BLACK);
    c.ox = 40 * k; c.oy = 110 * k;
    return c;
  });
}

export function drawSqueegee(hw, k) {
  hw = Math.round(hw);
  return remember(`sq|${hw}|${k.toFixed(3)}`, () => {
    const W = hw * 2 + 60 * k, H = 200 * k, c = makeCanvas(W, H), g = c.getContext('2d');
    g.translate(W / 2, 30 * k);
    // brushed channel
    const g1 = g.createLinearGradient(0, 6 * k, 0, 46 * k);
    ['#6c757d', '#eef2f5', '#c9d0d6', '#9aa3ab', '#dfe4e8', '#7a838b'].forEach((s, i) => g1.addColorStop(i / 5, s));
    g.fillStyle = g1; g.beginPath(); g.roundRect(-hw, 6 * k, hw * 2, 40 * k, 7 * k); g.fill();
    const r = rng(4);
    for (let i = 0; i < 150; i++) { g.globalAlpha = 0.05 + r() * 0.07; g.fillStyle = r() < 0.5 ? '#fff' : '#2a3036'; const x = -hw + r() * hw * 1.8; g.fillRect(x, (8 + r() * 36) * k, Math.min(hw - x, (30 + r() * 120) * k), 1 * k); }
    g.globalAlpha = 1;
    // rubber
    const g2 = g.createLinearGradient(0, -14 * k, 0, 10 * k);
    g2.addColorStop(0, '#07090b'); g2.addColorStop(0.35, '#3a4046'); g2.addColorStop(1, '#14171a');
    g.fillStyle = g2; g.fillRect(-hw + 4 * k, -14 * k, hw * 2 - 8 * k, 24 * k);
    g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(-hw + 4 * k, -14 * k, hw * 2 - 8 * k, 1.6 * k);
    // centre clip
    g.fillStyle = '#1b1f23'; g.beginPath(); g.roundRect(-74 * k, 2 * k, 148 * k, 52 * k, 12 * k); g.fill();
    g.fillStyle = 'rgba(255,255,255,.10)'; g.fillRect(-70 * k, 6 * k, 140 * k, 4 * k);
    g.fillStyle = '#c3cad0'; [-46, 46].forEach((x) => { g.beginPath(); g.arc(x * k, 28 * k, 8 * k, 0, 7); g.fill(); });
    c.ox = W / 2; c.oy = 30 * k;
    return c;
  });
}
// The pole swings on the clip toward whoever is holding it, so it's its own piece.
export function drawPole(k) {
  return remember('pole|' + k.toFixed(3), () => {
    const L = 2500 * k, c = makeCanvas(L, 150 * k), g = c.getContext('2d');
    g.translate(0, 75 * k); g.scale(k, k);
    bar(g, 34, 128, 60, 34, BLACK); bar(g, 128, 176, 26, 24, STEEL); bar(g, 176, 196, 32, 32, RED);
    bar(g, 196, 760, 24, 26, STEEL); bar(g, 760, 790, 34, 36, BLACK); bar(g, 790, 2500, 33, 42, BLACK);
    g.fillStyle = 'rgba(255,255,255,.055)'; for (let i = 0; i < 70; i++) g.fillRect(810 + i * 22, -33, 8, 66);
    c.oy = 75 * k;
    return c;
  });
}

// Behind the clear head: a collar, a grip with a trigger, and the hose back to the machine.
export function drawGrip(k) {
  return remember('grip|' + k.toFixed(3), () => {
    const c = makeCanvas(520 * k, 260 * k), g = c.getContext('2d');
    g.translate(20 * k, 130 * k); g.scale(k, k);
    bar(g, 0, 40, 74, 68, BLACK); bar(g, 40, 58, 74, 74, RED); bar(g, 58, 96, 62, 54, BLACK);
    bar(g, 96, 430, 50, 56, BLACK);
    g.save(); g.beginPath(); g.moveTo(150, 0); g.bezierCurveTo(170, -34, 300, -36, 330, 0); g.bezierCurveTo(300, 26, 170, 24, 150, 0); g.closePath(); // trigger
    const t = g.createLinearGradient(0, -34, 0, 26); t.addColorStop(0, '#ff5b64'); t.addColorStop(0.4, '#e31924'); t.addColorStop(1, '#8a0d15'); g.fillStyle = t; g.fill();
    g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(235, -17, 62, 5, 0, 0, 7); g.fill(); g.restore();
    g.fillStyle = 'rgba(255,255,255,.06)'; for (let i = 0; i < 5; i++) g.fillRect(352 + i * 14, -54, 6, 108);
    bar(g, 430, 462, 62, 62, BLACK);
    c.ox = 20 * k; c.oy = 130 * k; c.len = 455 * k;
    return c;
  });
}
// A steam gun: brass tip, long tapered nozzle, trigger grip.
export function drawSteamGun(k) {
  return remember('steamgun|' + k.toFixed(3), () => {
    const c = makeCanvas(860 * k, 260 * k), g = c.getContext('2d'); g.translate(20 * k, 130 * k); g.scale(k, k);
    bar(g, 0, 26, 9, 14, BRASS); bar(g, 26, 190, 15, 27, BLACK);
    g.fillStyle = 'rgba(255,255,255,.07)'; for (let i = 0; i < 6; i++) g.fillRect(118 + i * 11, -24, 4, 48);
    bar(g, 190, 206, 33, 33, RED); bar(g, 206, 236, 30, 26, STEEL); bar(g, 236, 300, 38, 50, BLACK); bar(g, 300, 700, 50, 46, BLACK);
    g.save(); g.beginPath(); g.moveTo(330, -8); g.bezierCurveTo(352, -46, 486, -48, 520, -8); g.bezierCurveTo(488, 18, 352, 16, 330, -8); g.closePath();
    const t = g.createLinearGradient(0, -46, 0, 18); t.addColorStop(0, '#ff5b64'); t.addColorStop(0.4, '#e31924'); t.addColorStop(1, '#8a0d15'); g.fillStyle = t; g.fill();
    g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(420, -28, 66, 5, 0, 0, 7); g.fill(); g.restore();
    g.fillStyle = 'rgba(255,255,255,.055)'; for (let i = 0; i < 9; i++) g.fillRect(548 + i * 15, -47, 6, 94);
    bar(g, 700, 738, 54, 40, BLACK); bar(g, 738, 770, 36, 32, BLACK);
    c.ox = 20 * k; c.oy = 130 * k; c.len = 752 * k;
    return c;
  });
}
export function drawHose(ctx, k, x0, y0, ang, x1, y1) {
  const r = 50 * k, L = Math.hypot(x1 - x0, y1 - y0) * 0.5;
  const path = () => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.bezierCurveTo(x0 + Math.cos(ang) * L, y0 + Math.sin(ang) * L, x1 - 60 * k, y1 - L * 1.1, x1, y1); };
  ctx.save(); ctx.lineCap = 'butt';
  ctx.save(); ctx.shadowColor = 'rgba(6,12,20,.45)'; ctx.shadowBlur = 34 * k; ctx.shadowOffsetX = 20 * k; ctx.shadowOffsetY = 36 * k;
  path(); ctx.strokeStyle = '#0d0f11'; ctx.lineWidth = r * 2; ctx.stroke(); ctx.restore();
  [['#1b1e21', 1.72, 0], ['#2a2e32', 1.30, -5], ['#3d4247', 0.78, -13], ['#565c62', 0.34, -20]].forEach(([c, w, dy]) => { ctx.save(); ctx.translate(dy * k * 0.4, dy * k * 0.6); path(); ctx.strokeStyle = c; ctx.lineWidth = r * w; ctx.stroke(); ctx.restore(); });
  path(); ctx.setLineDash([9 * k, 13 * k]); ctx.strokeStyle = 'rgba(0,0,0,.42)'; ctx.lineWidth = r * 2.04; ctx.stroke();
  ctx.save(); ctx.translate(-9 * k, -13 * k); path(); ctx.lineDashOffset = -9 * k; ctx.setLineDash([4 * k, 18 * k]); ctx.strokeStyle = 'rgba(255,255,255,.17)'; ctx.lineWidth = r * 0.9; ctx.stroke(); ctx.restore();
  ctx.restore();
}

export function drawPolisher(rad, k) {
  rad = Math.round(rad);
  return remember(`pol|${rad}|${k.toFixed(3)}`, () => {
    const S = rad * 2 + 40, body = makeCanvas(rad * 2.2, 2700 * k), g = body.getContext('2d');
    g.translate(body.width / 2, rad * 1.05);
    g.save(); g.rotate(Math.PI / 2);
    const R = rad * 0.60;
    bar(g, 0, R * 1.2, R * 0.86, R * 0.92, BLACK); bar(g, R * 1.2, R * 3.3, R * 0.92, R * 0.66, BLACK);
    bar(g, R * 3.3, R * 3.5, R * 0.70, R * 0.70, RED); bar(g, R * 3.5, R * 6.4, R * 0.56, R * 0.60, BLACK); bar(g, R * 6.4, R * 6.9, R * 0.60, R * 0.34, BLACK); bar(g, R * 6.9, 2700 * k, R * 0.13, R * 0.13, BLACK);
    g.fillStyle = 'rgba(255,255,255,.06)'; for (let i = 0; i < 9; i++) g.fillRect(R * 1.35 + i * R * 0.19, -R * 0.66, R * 0.07, R * 1.32);
    g.restore();
    const rg = g.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.1, 0, 0, R);
    rg.addColorStop(0, '#6a7178'); rg.addColorStop(0.45, '#2b3035'); rg.addColorStop(1, '#0b0d0f');
    g.fillStyle = rg; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill();
    g.lineWidth = R * 0.12; g.strokeStyle = '#e31924'; g.beginPath(); g.arc(0, 0, R * 0.78, 0, 7); g.stroke();
    // the spinning pad
    const pad = makeCanvas(S, S), p = pad.getContext('2d'); p.translate(S / 2, S / 2);
    const pg = p.createRadialGradient(-rad * 0.3, -rad * 0.35, rad * 0.1, 0, 0, rad);
    pg.addColorStop(0, '#ffb257'); pg.addColorStop(0.72, '#f08a1d'); pg.addColorStop(1, '#a85608');
    p.fillStyle = pg; p.beginPath(); p.arc(0, 0, rad, 0, 7); p.fill();
    for (let i = 0; i < 40; i++) { p.rotate(Math.PI / 20); p.fillStyle = i % 2 ? 'rgba(255,255,255,.10)' : 'rgba(90,40,0,.13)'; p.beginPath(); p.moveTo(rad * 0.3, 0); p.arc(0, 0, rad * 0.985, -0.05, 0.05); p.fill(); }
    p.lineWidth = rad * 0.05; p.strokeStyle = 'rgba(70,30,0,.45)'; p.beginPath(); p.arc(0, 0, rad * 0.965, 0, 7); p.stroke();
    return { body, pad, ox: body.width / 2, oy: rad * 1.05 };
  });
}

/* ---- the wall ------------------------------------------------------------ */
export function wallPaint(w, h) {
  w = Math.round(w); h = Math.round(h);
  return remember(`wall|${w}|${h}`, () => {
    const c = makeCanvas(w, h), g = c.getContext('2d');
    const b = g.createLinearGradient(0, 0, w * 0.4, h);
    b.addColorStop(0, '#fbfcfd'); b.addColorStop(0.55, '#f0f3f5'); b.addColorStop(1, '#dfe5e9');
    g.fillStyle = b; g.fillRect(0, 0, w, h);
    // roller texture, barely there
    const n = makeCanvas(180, 180), q = n.getContext('2d'), im = q.createImageData(180, 180), r = rng(21);
    for (let i = 0; i < im.data.length; i += 4) { const v = r() < 0.5 ? 0 : 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = r() * 11; }
    q.putImageData(im, 0, 0);
    g.imageSmoothingQuality = 'high';
    g.save(); const s = w / 1080 * 2.1; g.scale(s, s); g.fillStyle = g.createPattern(n, 'repeat'); g.fillRect(0, 0, w / s, h / s); g.restore();
    return c;
  });
}

// One photo print with a white border and its own shadow. `img` is drawn cover-fit.
export function drawPrint(ctx, img, cx, cy, w, { rot = 0, asp = 4 / 3, border = 0.028, lift = 0, src = null } = {}) {
  const h = w / asp, b = w * border;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot);
  ctx.shadowColor = `rgba(18,28,40,${lerp(0.34, 0.20, lift)})`; ctx.shadowBlur = w * lerp(0.035, 0.11, lift); ctx.shadowOffsetY = w * lerp(0.014, 0.075, lift);
  ctx.fillStyle = '#fff'; ctx.fillRect(-w / 2 - b, -h / 2 - b, w + 2 * b, h + 2 * b);
  ctx.shadowColor = 'transparent';
  const s = src || { x: 0, y: 0, w: img.width, h: img.height };
  ctx.drawImage(img, s.x, s.y, s.w, s.h, -w / 2, -h / 2, w, h);
  ctx.restore();
}

/* Words set like his yard signs: heavy condensed capitals. Splits into lines itself. */
export function signLines(ctx, text, maxW, size, font = `800 ${size}px ${SIGN}`) {
  ctx.font = font;
  const words = text.split(/\s+/).filter(Boolean), out = []; let cur = '';
  words.forEach((w) => {
    const next = cur ? cur + ' ' + w : w;
    if (cur && ctx.measureText(next).width > maxW) { out.push(cur); cur = w; } else cur = next;
  });
  if (cur) out.push(cur);
  return out;
}

// Break the hook into strips a hand would write: short, even, never one word alone.
export function tapeLines(ctx, text, maxW, size) {
  let lines = [];
  text.split('\n').forEach((part) => {
    let L = signLines(ctx, part, maxW, size, `${size}px ${MARKER}`);
    if (L.length > 1) {
      // even them out: shrink the width until it would need another line
      let w = maxW; const n = L.length;
      for (let i = 0; i < 12; i++) { const t = signLines(ctx, part, w * 0.94, size, `${size}px ${MARKER}`); if (t.length > n) break; w *= 0.94; L = t; }
    }
    lines = lines.concat(L);
  });
  return lines;
}
// Words that run along the bottom. Not tape: a plain white label in the sign lettering, one
// strip to a line, so it's readable over anything and never fights with the marker.
export function strip(text, size, k, maxW) {
  text = typeset(text); const px = Math.max(8, Math.round(size * k)), font = `700 ${px}px ${SIGN}`;
  return remember(`strip|${text}|${px}|${Math.round(maxW)}`, () => {
    const probe = makeCanvas(4, 4).getContext('2d'); probe.font = font;
    const lines = balance(text, (s) => probe.measureText(s).width, maxW), ws = lines.map((l) => probe.measureText(l).width), lh = Math.round(px * 1.20), side = px * 0.30, pad = Math.ceil(px * 0.5), w = Math.max(...ws) + side * 2, h = lh * lines.length;
    const c = makeCanvas(w + pad * 2, h + pad * 2), g = c.getContext('2d'); g.translate(pad, pad);
    const boxes = () => { g.beginPath(); ws.forEach((x, i) => g.roundRect((w - x) / 2 - side, i * lh - (i ? 0.5 : 0), x + side * 2, lh + 0.5, px * 0.07)); };
    g.shadowColor = 'rgba(8,16,28,.38)'; g.shadowBlur = px * 0.28; g.shadowOffsetY = px * 0.08; g.fillStyle = '#fff'; boxes(); g.fill(); g.shadowColor = 'transparent'; boxes(); g.fill();
    g.font = font; g.fillStyle = '#000'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; lines.forEach((l, i) => g.fillText(l, w / 2, i * lh + lh * 0.5 + px * 0.335));
    c.pad = pad; c.w0 = w; c.h0 = h; return c;
  });
}

/* What a customer wrote, on white paper like the prints. Typed, not in marker, because it's their
 * words and not his. As big as fits in a few even lines. The stars are left off: they go on one at
 * a time once it's stuck down. */
function evenLines(words, wide, maxW) { // the same number of lines, all about as long as each other
  const wrap = (w) => { const out = []; let l = ''; for (const x of words) { const t = l ? l + ' ' + x : x; if (l && wide(t) > w) { out.push(l); l = x; } else l = t; } out.push(l); return out; };
  let best = wrap(maxW), lo = maxW / 3, hi = maxW; const n = best.length;
  for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2, L = wrap(m); if (L.length > n || L.some((l) => wide(l) > m)) lo = m; else { hi = m; best = L; } }
  return best;
}
export function reviewCard(r, k, maxW, tall) {
  return remember(`rev|${r.by}|${r.text.length}|${k.toFixed(3)}|${Math.round(maxW)}|${tall}`, () => {
    const probe = makeCanvas(4, 4).getContext('2d'), wide = (s, font) => { probe.font = font; return probe.measureText(s).width; }, words = `\u201c${r.text}\u201d`.split(' ');
    let px, side, say, lines; for (let z = tall ? 60 : 52; z >= 38; z -= 2) {
      px = Math.max(8, Math.round(z * k)); side = px * 0.95; say = `600 ${px}px ${TYPE}`; lines = evenLines(words, (s) => wide(s, say), maxW - side * 2);
      if (lines.length <= (r.text.length > 66 && (tall || z < 45) ? 3 : 2)) break;
    }
    const sm = Math.round(Math.max(36 * k, px * 0.70)), star = px * 0.46, who = `700 ${sm}px ${TYPE}`, src = `500 ${sm}px ${TYPE}`, lh = Math.round(px * 1.24), nw = wide(r.by, who), gap = sm * 0.55;
    const w = Math.ceil(Math.max(...lines.map((l) => wide(l, say)), nw + gap + wide('Google review', src), star * 12) + side * 2), y0 = side * 0.92 + star * 2 + px * 0.36, h = Math.ceil(y0 + lines.length * lh + px * 0.36 + sm + side * 0.80);
    const c = makeCanvas(w, h), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.textBaseline = 'alphabetic';
    g.font = say; g.fillStyle = '#000'; lines.forEach((l, i) => g.fillText(l, side, y0 + i * lh + px * 0.94));
    const y = h - side * 0.80 - sm * 0.10; g.font = who; g.fillText(r.by, side, y); g.font = src; g.fillStyle = '#4d5860'; g.fillText('Google review', side + nw + gap, y);
    c.star = { x: side + star, y: side * 0.92 + star, r: star, step: star * 2.35 }; return c;
  });
}
export function star(ctx, x, y, r, color = '#f5a300') {
  if (r <= 0) return; ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.47 : r * 1.08; ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  ctx.closePath(); ctx.fillStyle = ctx.strokeStyle = color; ctx.lineJoin = 'round'; ctx.lineWidth = r * 0.16; ctx.fill(); ctx.stroke();
}

export { smooth };
