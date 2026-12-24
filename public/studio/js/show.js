// For the walk-around: the phone full of their own car, before and after. Tip the phone
// or drag the tape. Nothing to explain, nothing else on the screen.
import { h, iconBtn, btn, icon, buzz } from './ui.js';
import { getJob, pref, setPref } from './store.js';
import { getPlayer, go } from './app.js';
import { pairsOf } from './player.js';
import { splitView, frame, cut } from './split.js';
import { clamp } from './util.js';

export default async function show(page, id) {
  const job = await getJob(id); if (!job) { go('/', true); return null; }
  const P = await getPlayer(), ps = await pairsOf(job); if (!ps.length) { go('/job/' + id, true); return null; }
  document.body.classList.add('fixed'); let view = null, k = 0, gone = false, lock = null, held = 0;
  const E = P.E; E.clearPairs(); const rts = ps.map((p) => E.addPair({ ...p, hand: null }, ps.length > 2 ? 1300 : 1800));
  const box = h('div', { class: 'big' }), dots = h('div', { class: 'dots' }, rts.map((_, i) => h('button', { type: 'button', 'aria-label': `Spot ${i + 1}`, onclick: () => pick(i) }))), tilt = h('button', { type: 'button', class: 'btn white sm tiltb', onclick: async () => { if (on) return off(); await askTilt(true); } }, icon('tilt'), h('span', null, 'Tip to compare'));
  page.append(box, h('div', { class: 'top' }, iconBtn('close', 'Done', () => (history.length > 1 ? history.back() : go('/')), 'solid'), rts.length > 1 ? dots : h('span'), tilt), h('img', { class: 'sig', src: new URL('../img/logo.png', import.meta.url), alt: "Mikey's Mobile Detailing" }));
  function pick(i) {
    k = i; [...dots.children].forEach((d, j) => d.setAttribute('aria-current', String(j === i))); if (view) view.destroy(); const r = box.getBoundingClientRect(), dpr = Math.min(3, devicePixelRatio || 1), rt = rts[i];
    // fill the screen, unless that would throw away most of a wide photo
    const S = rt.safe, own = (S.x1 - S.x0) * rt.asp / (S.y1 - S.y0), ao = r.width / r.height, use = own / ao > 2.1 ? Math.min(own, ao * 1.75) : ao, w = r.width, hh = Math.min(r.height, w / use), [b, a] = cut(rt, frame(rt, w / hh), w * dpr, hh * dpr);
    view = splitView({ before: b, after: a, at: 0.5, over: 0, width: 46, color: job.reel.tape, name: job.title || 'Before and after' }); view.el.style.height = hh + 'px'; view.el.ondragged = () => { held = performance.now(); zero = null; }; view.el.ontap = (x) => { held = performance.now(); view.to(x); }; box.replaceChildren(view.el);
  }
  /* Tipping: wherever he's holding it when it starts is the middle. */
  let on = false, zero = null, soft = 0.5;
  const move = (e) => { if (e.gamma === null || performance.now() - held < 900) return; const port = Math.abs((screen.orientation && screen.orientation.angle) || 0) % 180 === 0, g = clamp(port ? e.gamma : e.beta, -80, 80); if (zero === null) { zero = g - (view.x - 0.5) * 34; soft = view.x; } const want = clamp(0.5 + (g - zero) / 34, 0, 1); soft += (want - soft) * 0.22; if ((soft < 0.012 || soft > 0.988) && !move.end) { move.end = true; buzz(6); } else if (soft > 0.05 && soft < 0.95) move.end = false; view.set(soft); };
  async function askTilt(tap) { try { const D = window.DeviceOrientationEvent; if (!D) return; if (D.requestPermission) { if (!tap) return; if (await D.requestPermission() !== 'granted') return; } on = true; zero = null; window.addEventListener('deviceorientation', move); tilt.setAttribute('aria-pressed', 'true'); setPref('tilt', true); } catch (e) { /* no sensor */ } }
  function off() { on = false; window.removeEventListener('deviceorientation', move); tilt.setAttribute('aria-pressed', 'false'); setPref('tilt', false); }
  pick(0); const re = () => pick(k); window.addEventListener('resize', re); if (pref('tilt', true)) askTilt(false); if (!('ondeviceorientation' in window) || !matchMedia('(pointer: coarse)').matches) tilt.hidden = true;
  // The buttons get out of the way; a tap brings them back.
  let hideT = 0; const awake = () => { page.classList.remove('quiet'); clearTimeout(hideT); hideT = setTimeout(() => page.classList.add('quiet'), 3600); }; page.addEventListener('pointerdown', awake); page.addEventListener('focusin', awake); awake();
  if (navigator.wakeLock) navigator.wakeLock.request('screen').then((l) => { if (gone) l.release(); else lock = l; }).catch(() => {});
  view.set(0.9); setTimeout(() => { if (!gone) view.to(0.5, 900); }, 250); void btn;
  return () => { gone = true; clearTimeout(hideT); document.body.classList.remove('fixed'); window.removeEventListener('resize', re); window.removeEventListener('deviceorientation', move); if (view) view.destroy(); if (lock) lock.release().catch(() => {}); };
}
