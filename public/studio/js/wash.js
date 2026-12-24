// "Wash it yourself": the tool is in his hand. Whatever he does becomes the video.
import { h, iconBtn, btn, tape, buzz, toast } from './ui.js';
import { LiveSound } from './live.js';
import { clamp, wait } from './util.js';

const SAY = { spray: 'Drag to wash', foam: 'Drag to rinse', squeegee: 'Drag to squeegee', extract: 'Drag to extract', polish: 'Drag to polish', steam: 'Drag to steam' };

export function washIt(job, spot, P, back) {
  const E = P.E, i = Math.max(0, E.pairs.findIndex((p) => p.src.spot === spot.id)), rt = E.pairs[i], tool = spot.tool || job.reel.tool, S = rt.safe, asp = (S.x1 - S.x0) * rt.asp / (S.y1 - S.y0);
  let W = null, t0 = 0, raf = 0, over = false, down = null, cur = null, snd = null, pts = [], last = 0, v = 0, touched = false, was = 0;
  const fill = h('i'), pct = h('output', null, '0% clean'), done = btn('Finish it', () => finish(), { kind: 'red' }), hint = h('div', { class: 'w-hint' }, tape(SAY[tool] || 'Drag to clean', 30, { seed: 6, rot: -0.02 }));
  const stage = h('div', { class: 'w-stage' }), pad = h('div', { class: 'w-pad' }, E.out, hint); stage.append(pad); done.disabled = true;
  const el = h('div', { class: 'washer', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Wash it yourself' }, h('header', { class: 'bar' }, iconBtn('close', 'Cancel', () => leave(null)), h('h2', null, 'Wash it yourself'), iconBtn('flip', 'Start over', begin)), stage, h('div', { class: 'w-foot' }, h('div', { class: 'going' }, fill), h('div', { class: 'line' }, pct, done)));
  document.body.append(el); history.pushState({ wash: 1 }, '');
  const onBack = () => leave(null, true), onKey = (e) => { if (e.key === 'Escape') leave(null); }; window.addEventListener('popstate', onBack); window.addEventListener('keydown', onKey);

  function begin() {
    cancelAnimationFrame(raf); if (snd) snd.stop(); snd = new LiveSound(tool, P.muted); over = false; down = null; cur = null; pts = []; touched = false; was = 0;
    const box = stage.getBoundingClientRect(), w = Math.min(box.width, box.height * asp), hh = w / asp; pad.style.width = w + 'px'; pad.style.height = hh + 'px';
    const q = Math.sqrt(520000 * (P.q > 0.9 ? 1 : 0.6) / (w * hh)); E.size(Math.round(w * q / 2) * 2, Math.round(hh * q / 2) * 2); W = E.hand(i); hint.hidden = false; show(0); done.disabled = true; t0 = performance.now(); raf = requestAnimationFrame(tick);
  }
  const now = () => (performance.now() - t0) / 1000;
  function show(p) { fill.style.transform = `scaleX(${p})`; pct.value = `${Math.round(p * 100)}% clean`; }
  // Clean a little above the fingertip, or his own finger hides the best part.
  const at = (e) => { const r = pad.getBoundingClientRect(), up = e.pointerType === 'touch' ? 46 : 0; return W.at(clamp((e.clientX - r.left) / r.width, -0.05, 1.05), clamp((e.clientY - up - r.top) / r.height, -0.05, 1.08)); };
  pad.addEventListener('pointerdown', (e) => { if (over || down !== null || now() < W.pre) return; down = e.pointerId; pad.setPointerCapture(down); cur = at(e); hint.hidden = true; touched = true; step(e, 1, true); buzz(10); });
  pad.addEventListener('pointermove', (e) => { if (e.pointerId !== down) return; const list = e.getCoalescedEvents ? e.getCoalescedEvents() : []; (list.length ? list : [e]).forEach((q) => step(q, 1)); });
  const up = (e) => { if (e.pointerId !== down) return; down = null; if (!over && cur) push(cur[0], cur[1], 0); if (W.done() > 0.955) finish(); }; pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up);
  function push(x, y, on) { const t = now(); W.move(x, y, on, t); pts.push({ t: +t.toFixed(3), x: +x.toFixed(4), y: +y.toFixed(4), on }); }
  function step(e, on, first) { const p = at(e), t = now(), d = Math.hypot(p[0] - cur[0], p[1] - cur[1]); if (!first && d < 0.0015) return; if (first) { push(p[0], p[1], 0); push(p[0], p[1], 1); } else push(p[0], p[1], on); v = Math.max(v, d / Math.max(0.004, t - last)); last = t; cur = p; }
  function tick() {
    const t = now(); W.draw(t); if (snd) { const S0 = W.S, x = cur ? (cur[0] - S0.x0) / (S0.x1 - S0.x0) * 2 - 1 : 0; snd.play(down !== null && !over, v / 2.2, x, cur ? cur[1] : 0.5); } v *= 0.82;
    if (touched && !over) { const p = W.done(); if (Math.floor(p * 100) !== was) { was = Math.floor(p * 100); show(p); if (was % 3 === 0 && down !== null) buzz(5); } done.disabled = p < 0.12; if (p > 0.985) finish(); }
    raf = requestAnimationFrame(tick);
  }
  async function finish() {
    if (over || !W) return; over = true; if (cur && pts.length && pts[pts.length - 1].on) push(cur[0], cur[1], 0); down = null; if (snd) snd.stop(); snd = null; W.finish(now()); show(1); buzz([14, 50, 14]); await wait(1500); leave(tidy(pts));
  }
  function leave(p, fromBack) {
    if (!el.isConnected) return; cancelAnimationFrame(raf); if (snd) snd.stop(); window.removeEventListener('popstate', onBack); window.removeEventListener('keydown', onKey); if (!fromBack && history.state && history.state.wash) history.back(); el.remove(); E.dirty = true; back(p && p.length > 8 ? p : null); if (p && p.length <= 8) toast('That was too quick to make a video. Try a longer wash.');
  }
  begin();
}
// Enough points to keep the shape of his hand, few enough to store: about 40 a second.
function tidy(p) { const out = []; p.forEach((q, i) => { const l = out[out.length - 1]; if (!l || q.on !== l.on || i === p.length - 1 || q.t - l.t > 0.024) out.push(q); }); const t = out.length ? out[0].t : 0; return out.map((q) => ({ ...q, t: +(q.t - t).toFixed(3) })); }
