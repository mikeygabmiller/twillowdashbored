// Three fixes for when a photo needs his help: lining a pair up by hand, choosing which part
// the video shows, and hiding a plate, a face, a name or a key (a clear photo of a key is enough to copy it).
import { h, iconBtn, btn, icon, toast, buzz } from './ui.js';
import { picture, photoMeta, forget, hideOn, handFit, lineUp } from './photos.js';
import { savePhoto, reviveFit } from './store.js';
import { where } from './align.js';
import { bestView } from './engine.js';
import { clamp, inv3, mul3, apply3, makeCanvas } from './util.js';

// A full screen of its own, closed with Back like a sheet.
function screen(title, note, foot, onleave) {
  const stage = h('div', { class: 'w-stage' }), el = h('div', { class: 'washer', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('header', { class: 'bar' }, iconBtn('close', 'Cancel', () => leave()), h('h2', null, title), h('span', { class: 'ib' })), h('p', { class: 'w-note' }, note), stage, h('div', { class: 'w-foot' }, foot));
  document.body.append(el); history.pushState({ fix: 1 }, ''); const back = () => leave(true), key = (e) => { if (e.key === 'Escape') leave(); }; window.addEventListener('popstate', back); window.addEventListener('keydown', key);
  function leave(fromBack) { if (!el.isConnected) return; window.removeEventListener('popstate', back); window.removeEventListener('keydown', key); if (!fromBack && history.state && history.state.fix) history.back(); el.remove(); if (onleave) onleave(); }
  return { el, stage, leave };
}
const canvasFor = (stage, asp) => { const b = stage.getBoundingClientRect(), w = Math.min(b.width, b.height * asp), k = Math.min(2, devicePixelRatio || 1), c = makeCanvas(w * k, w / asp * k); c.style.width = w + 'px'; c.style.height = w / asp + 'px'; c.className = 'w-pic'; stage.replaceChildren(c); return c; };

/* ---- lining up by hand ----------------------------------------------------- */
export async function lineUpSheet(spot, done) {
  const [b, a] = await Promise.all([picture(spot.before), picture(spot.after)]); let mix = 0.5, raf = 0, M = null;
  const zoom = h('input', { type: 'range', min: '-100', max: '100', value: '0', 'aria-label': 'Size of the after' }), turn = h('input', { type: 'range', min: '-100', max: '100', value: '0', 'aria-label': 'Turn the after' });
  const peek = h('button', { type: 'button', class: 'btn white' }, icon('eye'), h('span', null, 'Hold to compare')), foot = [h('div', { class: 'knobs' }, h('label', null, h('span', null, 'Size'), zoom), h('label', null, h('span', null, 'Turn'), turn)), h('div', { class: 'pair' }, peek, btn('Use this', use, { kind: 'red' })), btn('Try it automatically', auto, { kind: 'quiet' })];
  const s = screen('Line up the photos', 'The after is see-through. Drag it until it sits on the before. Pinch to size it, twist to turn it.', foot, () => cancelAnimationFrame(raf));
  const c = canvasFor(s.stage, b.width / b.height), g = c.getContext('2d'), W = c.width, H = c.height, P = { x: 0, y: 0, z: 1, r: 0 }, base = Math.max(W / a.width, H / a.height);
  // photo pixels of the after -> this canvas
  const mat = () => { const k = base * P.z, co = Math.cos(P.r) * k, si = Math.sin(P.r) * k, cx = W / 2 + P.x * W, cy = H / 2 + P.y * H; return [co, -si, cx - co * a.width / 2 + si * a.height / 2, si, co, cy - si * a.width / 2 - co * a.height / 2, 0, 0, 1]; };
  // start from what the automatic pass found, if it found anything
  const from = (Hn) => { const N = mul3(inv3([1 / a.width, 0, 0, 0, 1 / a.height, 0, 0, 0, 1]), mul3(Hn, [1 / W, 0, 0, 0, 1 / H, 0, 0, 0, 1])), I = inv3(N), p = apply3(I, a.width / 2, a.height / 2), q = apply3(I, a.width / 2 + 100, a.height / 2); P.x = (p[0] - W / 2) / W; P.y = (p[1] - H / 2) / H; P.z = Math.hypot(q[0] - p[0], q[1] - p[1]) / 100 / base; P.r = Math.atan2(q[1] - p[1], q[0] - p[0]); };
  if (spot.fit && spot.fit.H) from(spot.fit.H);
  const knobs = () => { zoom.value = Math.log2(P.z) / 1.0 * 100; turn.value = P.r / 0.35 * 100; };
  const draw = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.drawImage(b, 0, 0, W, H); M = mat(); g.setTransform(M[0], M[3], M[1], M[4], M[2], M[5]); g.globalAlpha = mix; g.drawImage(a, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; }); };
  zoom.oninput = () => { P.z = 2 ** (zoom.value / 100); draw(); }; turn.oninput = () => { P.r = turn.value / 100 * 0.35; draw(); };
  const F = new Map(); let g0 = null; const span = () => { const [p, q] = [...F.values()]; return q ? { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, d: Math.hypot(p.x - q.x, p.y - q.y), a: Math.atan2(q.y - p.y, q.x - p.x) } : { x: p.x, y: p.y, d: 0, a: 0 }; };
  const again = () => { g0 = F.size ? { ...span(), P: { ...P } } : null; };
  c.addEventListener('pointerdown', (e) => { c.setPointerCapture(e.pointerId); F.set(e.pointerId, { x: e.clientX, y: e.clientY }); again(); });
  c.addEventListener('pointermove', (e) => { if (!F.has(e.pointerId) || !g0) return; F.set(e.pointerId, { x: e.clientX, y: e.clientY }); const n = span(), r = c.getBoundingClientRect(), o = g0.P;
    if (g0.d && n.d) { const k = n.d / g0.d, t = n.a - g0.a, ox = (g0.x - r.left) / r.width * W, oy = (g0.y - r.top) / r.height * H, cx = W / 2 + o.x * W, cy = H / 2 + o.y * H, dx = (cx - ox) * k, dy = (cy - oy) * k, nx = (n.x - r.left) / r.width * W, ny = (n.y - r.top) / r.height * H; P.z = clamp(o.z * k, 0.4, 3); P.r = o.r + t; P.x = (nx + dx * Math.cos(t) - dy * Math.sin(t) - W / 2) / W; P.y = (ny + dx * Math.sin(t) + dy * Math.cos(t) - H / 2) / H; knobs(); } else { P.x = o.x + (n.x - g0.x) / r.width; P.y = o.y + (n.y - g0.y) / r.height; } draw(); });
  const off = (e) => { F.delete(e.pointerId); again(); }; c.addEventListener('pointerup', off); c.addEventListener('pointercancel', off); c.tabIndex = 0; c.setAttribute('aria-label', 'The two photos. Arrow keys nudge the after.');
  c.addEventListener('keydown', (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (d) { e.preventDefault(); P.x += d[0] * 0.003; P.y += d[1] * 0.003; draw(); } });
  let blink = 0; const hold = (on) => { clearInterval(blink); mix = 0.5; if (on) { mix = 1; blink = setInterval(() => { mix = mix ? 0 : 1; draw(); }, 420); } draw(); }; peek.addEventListener('pointerdown', (e) => { peek.setPointerCapture(e.pointerId); hold(true); }); ['pointerup', 'pointercancel'].forEach((k) => peek.addEventListener(k, () => hold(false)));
  async function auto() { toast('Looking for a match'); const f = await lineUp(b, a); if (!f.ok) return toast("I couldn't match these two on my own. Drag the after into place."); s.leave(); done(f); }
  function use() { const Hn = mul3([1 / a.width, 0, 0, 0, 1 / a.height, 0, 0, 0, 1], mul3(inv3(mat()), [W, 0, 0, 0, H, 0, 0, 0, 1])), f = handFit(Hn.map((v) => v / Hn[8])); if (!f) return toast('They need to overlap more than that.'); s.leave(); done(f); }
  knobs(); draw();
}

/* ---- choosing what to show -------------------------------------------------- */
// A tall video only has room for part of a wide photo. The app goes for the part that changed
// most, and this is for when he'd rather show something else. `rt` is the lined-up pair the
// engine already holds, `ao` the shape of the video. Gives back { x, y }, or null for "you pick".
export function aimSheet(rt, ao, done) {
  const S = { x0: rt.safe.x0 * rt.asp, x1: rt.safe.x1 * rt.asp, y0: rt.safe.y0, y1: rt.safe.y1 }, sw = S.x1 - S.x0, sh = S.y1 - S.y0, vh = sw / sh > ao ? sh : sw / ao, vw = vh * ao;
  if (sw - vw < 0.03 && sh - vh < 0.03) return toast('The whole photo already fits.');
  let at = bestView(rt, S, vw, vh), raf = 0, after = false, held = null;
  const put = (x, y) => { at = { x: clamp(x, S.x0 + vw / 2, S.x1 - vw / 2), y: clamp(y, S.y0 + vh / 2, S.y1 - vh / 2) }; draw(); };
  const peek = h('button', { type: 'button', class: 'btn white' }, icon('eye'), h('span', null, 'Hold to see the after')), hold = (on) => { after = on; draw(); };
  const s = screen('Choose what to show', 'Drag the frame onto the part you want in the video.', [h('div', { class: 'pair' }, peek, btn('Pick for me', () => { s.leave(); done(null); }, { kind: 'white' })), btn('Show this part', () => { s.leave(); done({ x: at.x / rt.asp, y: at.y }); }, { kind: 'red', cls: 'wide' })], () => cancelAnimationFrame(raf));
  const c = canvasFor(s.stage, rt.asp), g = c.getContext('2d'), W = c.width, H = c.height, z = W / parseFloat(c.style.width);
  function draw() { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => {
    const x = (at.x - vw / 2) / rt.asp * W, y = (at.y - vh / 2) * H, w = vw / rt.asp * W, hh = vh * H; g.imageSmoothingQuality = 'high'; g.drawImage(after ? rt.a.c : rt.b.c, 0, 0, W, H);
    g.fillStyle = 'rgba(237,240,242,.74)'; g.beginPath(); g.rect(0, 0, W, H); g.rect(x, y, w, hh); g.fill('evenodd'); const q = 2 * z; g.lineWidth = 4 * z; g.strokeStyle = '#2c86d1'; g.strokeRect(x + q, y + q, w - 2 * q, hh - 2 * q); g.lineWidth = 1.5 * z; g.strokeStyle = '#fff'; g.strokeRect(x + 2.4 * q, y + 2.4 * q, w - 4.8 * q, hh - 4.8 * q);
  }); }
  const pt = (e) => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * rt.asp, (e.clientY - r.top) / r.height]; };
  c.addEventListener('pointerdown', (e) => { const [x, y] = pt(e); c.setPointerCapture(e.pointerId); if (Math.abs(x - at.x) > vw / 2 || Math.abs(y - at.y) > vh / 2) put(x, y); held = [x - at.x, y - at.y]; buzz(8); });
  c.addEventListener('pointermove', (e) => { if (!held || !c.hasPointerCapture(e.pointerId)) return; const [x, y] = pt(e); put(x - held[0], y - held[1]); }); const off = () => { held = null; }; c.addEventListener('pointerup', off); c.addEventListener('pointercancel', off);
  c.tabIndex = 0; c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'The photo, with a frame around what the video shows. Arrow keys move the frame.');
  c.addEventListener('keydown', (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (d) { e.preventDefault(); put(at.x + d[0] * 0.03, at.y + d[1] * 0.03); } });
  peek.addEventListener('pointerdown', (e) => { peek.setPointerCapture(e.pointerId); hold(true); }); ['pointerup', 'pointercancel'].forEach((k) => peek.addEventListener(k, () => hold(false)));
  peek.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) hold(true); }); peek.addEventListener('keyup', () => hold(false));
  draw();
}

/* ---- hiding something ------------------------------------------------------ */
export async function blurSheet(spot, done) {
  const metas = await Promise.all([photoMeta(spot.before), photoMeta(spot.after)]), hide = metas.map((m) => (m.hide || []).map((x) => ({ ...x }))); let k = 0, pick = -1, small = [], dirty = false;
  const raw = await Promise.all(metas.map(async (m) => { const i = await createImageBitmap(m.blob, { imageOrientation: 'from-image' }).catch(async () => { const u = URL.createObjectURL(m.blob), e = new Image(); e.src = u; await e.decode(); return e; }); return i; }));
  const size = h('input', { type: 'range', min: '15', max: '300', value: '60', 'aria-label': 'Size of the blur', oninput: () => { if (pick >= 0) { hide[k][pick].r = size.value / 1000; dirty = true; draw(); } } }), rm = btn('Remove', () => { hide[k].splice(pick, 1); pick = -1; dirty = true; draw(); }, { ic: 'trash', kind: 'white' });
  const seg = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Which photo' }, ['Before', 'After'].map((t, i) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(i === 0), onclick: () => { k = i; pick = -1; [...seg.children].forEach((x, j) => x.setAttribute('aria-checked', String(j === i))); lay(); } }, t)));
  const s = screen('Blur something', 'Tap a plate, a face, a name or a key. Drag to move it.', [h('div', { class: 'line' }, seg, rm), h('div', { class: 'knobs' }, h('label', null, h('span', null, 'Size'), size)), btn('Save', save, { kind: 'red', cls: 'wide' })]);
  let c, g; const fit = spot.fit && spot.fit.ok ? reviveFit(spot.fit) : null;
  function lay() { c = canvasFor(s.stage, raw[k].width / raw[k].height); g = c.getContext('2d'); small[k] = small[k] || (() => { const o = makeCanvas(c.width, c.height), q = o.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(raw[k], 0, 0, o.width, o.height); return o; })(); let held = null;
    c.addEventListener('pointerdown', (e) => { const [x, y] = at(e), M = Math.max(c.width, c.height); c.setPointerCapture(e.pointerId); pick = hide[k].findIndex((q) => Math.hypot((q.x - x) * c.width, (q.y - y) * c.height) < Math.max(q.r * M, 26)); if (pick < 0) { hide[k].push({ x, y, r: size.value / 1000 }); pick = hide[k].length - 1; dirty = true; buzz(8); twin(x, y, hide[k][pick].r); } else size.value = hide[k][pick].r * 1000; held = pick; draw(); });
    c.addEventListener('pointermove', (e) => { if (held === null || !c.hasPointerCapture(e.pointerId)) return; const [x, y] = at(e); Object.assign(hide[k][held], { x, y }); dirty = true; draw(); }); c.addEventListener('pointerup', () => { held = null; }); draw(); }
  const at = (e) => { const r = c.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width), clamp((e.clientY - r.top) / r.height)]; };
  // The same plate is in the other photo too, so hide it there while we're at it.
  function twin(x, y, r) { if (!fit) return; let p; if (k === 0) p = where(fit.H, fit.net, x, y); else { p = apply3(inv3(fit.H), x, y); for (let i = 0; i < 6; i++) { const q = where(fit.H, fit.net, p[0], p[1]); p = [p[0] + x - q[0], p[1] + y - q[1]]; } } if (p[0] < 0 || p[1] < 0 || p[0] > 1 || p[1] > 1) return; hide[1 - k].push({ x: p[0], y: p[1], r }); toast(`Blurred on the ${k ? 'before' : 'after'} too`); }
  function draw() { g.drawImage(hide[k].length ? hideOn(small[k], hide[k]) : small[k], 0, 0); const M = Math.max(c.width, c.height), z = c.width / parseFloat(c.style.width); hide[k].forEach((q, i) => { g.beginPath(); g.arc(q.x * c.width, q.y * c.height, q.r * M, 0, 7); g.lineWidth = (i === pick ? 3 : 1.5) * z; g.strokeStyle = i === pick ? '#2c86d1' : 'rgba(255,255,255,.8)'; g.stroke(); }); rm.disabled = pick < 0; }
  async function save() { if (dirty) for (const i of [0, 1]) { const m = metas[i]; m.hide = hide[i]; await savePhoto(m); forget(m.id); } s.leave(); if (dirty) done(); }
  lay();
}
