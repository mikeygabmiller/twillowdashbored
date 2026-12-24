// The live 50/50: before on the left, after on the right, a strip of tape on the line.
// Drag it anywhere on the picture, use the arrow keys, or tip the phone.
import * as art from './art.js';
import { h, tape } from './ui.js';
import { clamp, lerp, makeCanvas, outCubic } from './util.js';

// Cuts the same window out of two lined-up photos.
export function cut(rt, cam, w, h_) {
  return [rt.b.c, rt.a.c].map((c) => { const o = makeCanvas(w, h_), g = o.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, (cam.x - cam.w / 2) / rt.asp * rt.w, (cam.y - cam.h / 2) * rt.h, cam.w / rt.asp * rt.w, cam.h * rt.h, 0, 0, o.width, o.height); return o; });
}
// The best window of that shape: full height or width of what both photos share.
export function frame(rt, ao, zoom = 1) {
  const S = rt.safe, sw = (S.x1 - S.x0) * rt.asp, sh = S.y1 - S.y0, w = Math.min(sw, sh * ao) / zoom, hh = w / ao;
  return { w, h: hh, x: clamp(rt.focus.x * rt.asp, S.x0 * rt.asp + w / 2, S.x1 * rt.asp - w / 2), y: clamp(rt.focus.y, S.y0 + hh / 2, S.y1 - hh / 2) };
}

export function splitView({ before, after, at = 0.5, over = 14, width = 38, color = 'blue', labels = true, name = 'Before and after' }) {
  const el = h('div', { class: 'split', role: 'slider', tabindex: '0', 'aria-label': name + '. Drag to compare.', 'aria-valuemin': '0', 'aria-valuemax': '100' });
  before.className = 'split-b'; after.className = 'split-a';
  const strip = h('div', { class: 'split-tape' }), L = labels && h('div', { class: 'split-l' }, tape('Before', 25, { color: 'white', seed: 2, rot: -0.05, label: false })), R = labels && h('div', { class: 'split-r' }, tape('After', 25, { color: 'white', seed: 3, rot: 0.04, label: false }));
  el.append(after, before, strip); if (L) el.append(L, R);
  let x = at, raf = 0;
  const set = (v) => { x = clamp(v, 0, 1); el.style.setProperty('--x', (x * 100).toFixed(2) + '%'); el.setAttribute('aria-valuenow', String(Math.round(x * 100))); el.setAttribute('aria-valuetext', `${Math.round(x * 100)}% before`); if (L) { L.style.opacity = clamp((x - 0.16) / 0.12); R.style.opacity = clamp((0.84 - x) / 0.12); } };
  const paint = () => { // tape cut to fit this picture, with ragged ends hanging over the edge
    const H = el.clientHeight; if (!H) return; const k = Math.min(3, devicePixelRatio || 1), t = art.tapeBlank((H + over * 2) * k, width * k, { color, seed: 11 }), c = makeCanvas(t.height, t.width), g = c.getContext('2d');
    g.translate(c.width / 2, c.height / 2); g.rotate(Math.PI / 2); g.drawImage(t, -t.width / 2, -t.height / 2);
    c.style.width = c.width / k + 'px'; c.style.height = c.height / k + 'px'; c.style.margin = `${-(c.height / k - H) / 2}px 0 0 ${-c.width / k / 2}px`; strip.replaceChildren(c, grip(width, k)); };
  const to = (v, ms = 500) => new Promise((ok) => { cancelAnimationFrame(raf); const a = x, t0 = performance.now(); const go = (t) => { const u = clamp((t - t0) / ms); set(lerp(a, v, outCubic(u))); if (u < 1 && el.isConnected) raf = requestAnimationFrame(go); else ok(); }; raf = requestAnimationFrame(go); });
  let grab = null;
  const where = (e) => { const r = el.getBoundingClientRect(); return (e.clientX - r.left) / r.width; };
  el.addEventListener('pointerdown', (e) => { grab = { x: e.clientX, y: e.clientY, off: x - where(e), id: e.pointerId, live: false }; if (Math.abs(grab.off) > 0.2) grab.off = null; });
  el.addEventListener('pointermove', (e) => {
    if (!grab || e.pointerId !== grab.id) return;
    if (!grab.live) { if (Math.abs(e.clientX - grab.x) < 5) return; if (Math.abs(e.clientY - grab.y) > Math.abs(e.clientX - grab.x) * 1.4) { grab = null; return; } grab.live = true; el.setPointerCapture(e.pointerId); cancelAnimationFrame(raf); el.classList.add('held'); }
    if (grab.off === null) { grab.off = 0; to(where(e), 160); grab.wait = performance.now() + 160; } if (grab.wait && performance.now() < grab.wait) return; set(where(e) + grab.off); if (el.ondragged) el.ondragged(x);
  });
  const up = (e) => { if (grab && !grab.live && e.type === 'pointerup' && el.ontap) el.ontap(where(e)); grab = null; el.classList.remove('held'); };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  el.addEventListener('keydown', (e) => { const d = { ArrowLeft: -0.04, ArrowRight: 0.04 }[e.key]; if (d) { e.preventDefault(); set(x + d); } });
  const ro = new ResizeObserver(paint); ro.observe(el); set(at);
  return { el, set, to, get x() { return x; }, destroy() { ro.disconnect(); cancelAnimationFrame(raf); } };
}
// Two marker arrows on the tape, so it says "drag me" in the tape's own hand.
function grip(w, k) {
  const c = makeCanvas(w * k, w * 1.1 * k), g = c.getContext('2d'); g.scale(k, k); g.translate(w / 2, w * 0.55); g.strokeStyle = art.INK; g.lineWidth = 3; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(-4, -6.500); g.quadraticCurveTo(-9, -2, -11.500, 0.300); g.quadraticCurveTo(-8, 3, -4.500, 7); g.moveTo(4.500, -7); g.quadraticCurveTo(8, -3, 11.500, -0.200); g.quadraticCurveTo(9, 2, 4, 6.500); g.stroke();
  c.className = 'grip'; c.style.width = w + 'px'; c.style.height = w * 1.1 + 'px'; return c;
}
