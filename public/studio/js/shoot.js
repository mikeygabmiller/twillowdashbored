// The camera. First round: the befores. Second round: each before floats see-through on
// top of the live picture, it says which way to move, and it takes the shot itself once
// the two match.
import { h, icon, iconBtn, btn, tape, sheet, toast, buzz } from './ui.js';
import { getJob, saveJob, newJob, newSpot, pref, setPref, removePhoto } from './store.js';
import { keepShot, photoMeta, picture, ask, readFile, lineUp, CantOpen } from './photos.js';
import { grayOf } from './align.js';
import { go, shared } from './app.js';
import { later, teach, kindOf, kindNamed as kindFor, SPOTS } from './words.js';
import { apply3, makeCanvas, wait } from './util.js';

const FIRST = SPOTS.slice(0, 4);                             // his playbook: these four on every job

export default async function shoot(page, id, round) {
  let job = id ? await getJob(id) : null; if (id && !job) { go('/', true); return null; }
  const idea = !job && kindOf(shared.idea); shared.idea = null; const LIST = idea ? [[idea.name, idea.id], ...SPOTS] : SPOTS;
  const after = round === 'after' && job, todo = after ? job.spots.filter((s) => s.before && !s.after) : []; if (after && !todo.length) { go('/job/' + id, true); return null; }
  document.body.classList.add('fixed');
  let gone = false, stream = null, busy = false, cur = after ? todo[0] : null, name = '', shots = [], lock = null, torch = false;
  const video = h('video', { playsinline: true, muted: true, autoplay: true, 'aria-label': 'Camera' }), ghost = h('canvas', { class: 'ghost', hidden: true }), flash = h('div', { class: 'blink' }), say = h('div', { class: 'aim', role: 'status' });
  const lens = h('div', { class: 'lens' }, video, ghost, flash, say), light = iconBtn('flash', 'Flashlight', toggleTorch, 'solid'); light.hidden = true;
  const box = h('div', { class: 'cam' }, lens, h('div', { class: 'top' }, iconBtn('close', 'Close the camera', leave, 'solid'), light));
  const snap = h('button', { type: 'button', class: 'shutter', 'aria-label': 'Take the photo', disabled: true, onclick: () => take(false) }), row = h('div', { class: 'spotrow' }), left = h('div', { class: 'side' }), right = h('div', { class: 'side' });
  page.append(box, h('div', { class: 'deck' }, row, h('div', { class: 'keys' }, left, snap, right)));
  let label = ''; const tell = (t, color = 'blue') => { if (label === t + color) return; label = t + color; say.replaceChildren(t ? tape(t, 27, { color, seed: t.length % 9, rot: -0.02 }) : ''); };

  /* ---- the live picture ---- */
  async function open() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return noCam('none');
    try {
      const want = pref('cam', null), v = { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1920 }, ...(want ? { deviceId: { ideal: want } } : {}) };
      stream = await navigator.mediaDevices.getUserMedia({ video: v, audio: false }).catch((e) => { if (/NotAllowed|Security/.test(e.name)) throw e; return navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }); });
    } catch (e) { return noCam(/NotAllowed|Security/.test(e.name) ? 'denied' : 'none'); }
    if (gone) return shut(); video.srcObject = stream; await video.play().catch(() => {}); if (!video.videoWidth) await new Promise((ok) => video.addEventListener('loadedmetadata', ok, { once: true }));
    const tr = stream.getVideoTracks()[0], cap = tr.getCapabilities ? tr.getCapabilities() : {}; light.hidden = !cap.torch; const st = tr.getSettings ? tr.getSettings() : {}; if (st.deviceId) setPref('cam', st.deviceId); // same lens for the afters
    fit(); snap.disabled = false; if (after) aim();
  }
  const shut = () => { if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; torch = false; light.removeAttribute('aria-pressed'); };
  async function toggleTorch() { torch = !torch; try { await stream.getVideoTracks()[0].applyConstraints({ advanced: [{ torch }] }); light.setAttribute('aria-pressed', String(torch)); } catch (e) { torch = false; toast("The flashlight didn't turn on. Another app may be using it."); } }
  function fit() { if (!video.videoWidth) return; const b = box.getBoundingClientRect(), a = video.videoWidth / video.videoHeight, w = Math.min(b.width, b.height * a); lens.style.width = w + 'px'; lens.style.height = w / a + 'px'; if (after) drawGhost(); }
  function noCam(why) {
    snap.disabled = true; row.hidden = true;
    const own = h('input', { type: 'file', accept: 'image/*', capture: 'environment', class: 'off-screen', onchange: async () => { const f = own.files[0]; own.value = ''; if (!f) return; try { const p = await readFile(f); await got({ ...p, taken: p.taken || Date.now() }); } catch (e) { toast(e instanceof CantOpen ? "That photo didn't open. Try taking it again." : 'Something went wrong with that photo.'); } } });
    lens.replaceWith(h('div', { class: 'nocam' }, h('h2', null, why === 'denied' ? 'The camera is turned off for this page' : "The camera isn't available here"), h('p', null, why === 'denied' ? 'Tap the icon beside the web address, then Permissions, and turn Camera on. Then come back to this screen.' : 'You can still take each photo with your phone\'s own camera.'), btn('Use my camera app', () => own.click(), { ic: 'camera', kind: 'red' }), own)); paint();
  }

  /* ---- the before, see-through ---- */
  let gpic = null, key = '', good = 0, asking = false, aimT = 0, way = null;
  async function setGhost() {
    if (!cur) return; const me = cur; gpic = await picture(me.before); if (gone || me !== cur) return; drawGhost(); ghost.hidden = false; good = 0; way = null; key = me.id; label = ''; tell(cur.name || 'Match the photo');
    const g = grayOf(coverCut(gpic), 320); await ask('keep', { key: me.id, gray: g }).catch(() => {});
  }
  // The part of the before that has the camera's shape. Shot with this camera, it's all of it.
  function coverCut(p) { const a = video.videoWidth ? video.videoWidth / video.videoHeight : 3 / 4, k = p.width / p.height, w = k > a ? p.height * a : p.width, hh = k > a ? p.height : p.width / a, c = makeCanvas(Math.min(w, 1200), Math.min(w, 1200) / a); c.getContext('2d').drawImage(p, (p.width - w) / 2, (p.height - hh) / 2, w, hh, 0, 0, c.width, c.height); return c; }
  function drawGhost() { if (!gpic || !video.videoWidth) return; const c = coverCut(gpic); ghost.width = c.width; ghost.height = c.height; ghost.getContext('2d').drawImage(c, 0, 0); }
  async function aim() {
    clearTimeout(aimT); if (gone || !stream) return;
    if (cur && key === cur.id && !busy && !asking && video.readyState >= 2 && !document.hidden) {
      asking = true; const c = makeCanvas(320 * Math.min(1, video.videoWidth / video.videoHeight), 320 * Math.min(1, video.videoHeight / video.videoWidth)); c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
      const me = cur.id, r = await ask('live', { key: me, gray: grayOf(c, 320) }).catch(() => null); asking = false; if (gone) return; if (cur && cur.id === me && !busy) judge(r);
    }
    aimT = setTimeout(aim, 140);
  }
  function judge(r) {
    if (!r || !r.ok) { good = 0; way = null; tell(cur.name || 'Match the photo'); lens.classList.remove('match'); return; }
    const m = way = guide(r.H, way); tell(m.say, m.ok ? 'green' : 'blue'); lens.classList.toggle('match', m.ok); if (m.ok) { if (!good) buzz(15); good++; } else good = 0;
    if (good >= 3 && pref('auto', true)) take(true);
  }

  /* ---- taking it ---- */
  async function take(auto) {
    if (busy || !stream || !video.videoWidth) return; busy = true; snap.disabled = true;
    // A few frames in a row, and the sharpest one wins: dark footwells and one hand shake.
    let best = null, bs = -1; for (let i = 0; i < 4; i++) { const c = makeCanvas(video.videoWidth, video.videoHeight); c.getContext('2d').drawImage(video, 0, 0); const s = crisp(c); if (s > bs) { bs = s; best = c; } if (i < 3) await wait(55); }
    flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go'); buzz(auto ? [18, 50, 18] : 22);
    await got({ c: best, w: best.width, h: best.height, taken: Date.now() }); busy = false; if (!gone && stream) snap.disabled = false;
  }
  async function got(p) {
    const m = await keepShot(p); if (gone) return;
    if (!after) {
      const s = newSpot({ name: name || 'Spot ' + (shots.length + 1), before: m.id }), i = shots.findIndex((x) => x.name === s.name); if (i >= 0) { removePhoto(shots[i].before).catch(() => {}); shots[i] = s; } else shots.push(s);
      if (!job) job = newJob({ title: idea ? idea.name : new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }) });
      job.spots = [...job.spots.filter((x) => !shots.some((y) => y.name === x.name && !x.after) && !shots.includes(x)), ...shots]; job.thumb = null; await saveJob(job); // saved now, not at the end: the phone may ring
      const next = !idea && FIRST.find(([n]) => !shots.some((x) => x.name === n)); name = next ? next[0] : ''; paint(); tell(name || 'Anything else');
    } else {
      const s = cur; s.after = m.id; await saveJob(job); lens.classList.remove('match'); label = ''; tell('Got it', 'green'); photoFit(s, p.c); await wait(650); const n = todo.find((x) => !x.after && x !== s && !x.skip); if (n) { cur = n; paint(); setGhost(); } else finish();
    }
  }
  const fits = []; const photoFit = (s, c) => { fits.push((async () => { s.fit = await lineUp(await picture(s.before), c); })().catch(() => { s.fit = { ok: false, conf: 0, H: null, net: null, safe: null }; })); };
  async function finish() {
    shut(); ghost.hidden = true; clearTimeout(aimT); snap.disabled = true; tell('Making the video', 'green'); await Promise.all(fits); if (gone) return;
    const full = job.spots.filter((s) => s.before && s.after), k = full.length === 1 ? kindFor(full[0].name) : 'whole'; if (!job.kind) job.kind = k;
    const R = job.reel, kd = kindOf(kindFor(full[0].name)); if (!R.toolOwn) { R.tool = full.every((s) => !s.fit || !s.fit.ok) ? 'snap' : kd ? kd.tool : 'tape'; if (full.length > 1) full.forEach((s) => { const q = kindOf(kindFor(s.name)); s.tool = !s.fit || !s.fit.ok ? 'snap' : q ? q.tool : null; }); } if (!R.hookOwn) R.hook = full.length > 1 ? 'Cleaned this one up.' : kd ? kd.hooks[0] : 'Cleaned this one up.'; if (full.length === 1) teach(R, kd);
    const [b, a] = await Promise.all([photoMeta(full[0].before), photoMeta(full[full.length - 1].after)]); if (!R.noteOwn) R.note = later(b.taken, a.taken) || R.note; job.thumb = null; job.spots.forEach((s) => { delete s.skip; }); await saveJob(job); go('/job/' + job.id, true);
  }

  /* ---- the row of spots and the buttons ---- */
  function paint() {
    if (!after) {
      row.replaceChildren(h('div', { class: 'chips' }, LIST.map(([n]) => { const has = shots.some((s) => s.name === n); return h('button', { type: 'button', 'aria-pressed': String(n === name), class: has ? 'has' : '', onclick: () => { name = n; paint(); tell(n); } }, has ? icon('check', 17) : null, n); })));
      left.replaceChildren(shots.length ? pile() : ''); right.replaceChildren(shots.length ? btn('Done', doneBefores, { kind: 'red', cls: 'sm' }) : '');
    } else {
      row.replaceChildren(h('div', { class: 'shots' }, todo.map((s) => { const b = h('button', { type: 'button', 'aria-pressed': String(s === cur), 'aria-label': s.name || 'Spot', class: s.after ? 'has' : '', onclick: () => { if (s.after) return; cur = s; paint(); setGhost(); } }, s.after ? icon('check', 22) : null); picture(s.before).then((p) => { const c = makeCanvas(96, 128), k = Math.max(96 / p.width, 128 / p.height); c.getContext('2d').drawImage(p, 48 - p.width * k / 2, 64 - p.height * k / 2, p.width * k, p.height * k); b.prepend(c); }).catch(() => {}); return b; })));
      left.replaceChildren(h('button', { type: 'button', class: 'autob', role: 'switch', 'aria-checked': String(pref('auto', true)), onclick: (e) => { const v = !pref('auto', true); setPref('auto', v); e.currentTarget.setAttribute('aria-checked', String(v)); good = 0; toast(v ? 'It takes the photo itself when it matches' : 'Auto is off. Tap the button to take each one.'); } }, 'Auto'));
      right.replaceChildren(todo.some((s) => s.after) ? btn('Finish', finish, { kind: 'red', cls: 'sm' }) : todo.length > 1 ? btn('Skip', () => { const i = todo.indexOf(cur), n = todo.slice(i + 1).concat(todo.slice(0, i)).find((s) => !s.after); if (n) { cur = n; paint(); setGhost(); } }, { kind: 'quiet' }) : '');
    }
  }
  function pile() { const b = h('button', { type: 'button', class: 'pile', 'aria-label': `${shots.length} taken. See them.`, onclick: review }), s = shots[shots.length - 1]; picture(s.before).then((p) => { const c = makeCanvas(104, 104), k = Math.max(104 / p.width, 104 / p.height); c.getContext('2d').drawImage(p, 52 - p.width * k / 2, 52 - p.height * k / 2, p.width * k, p.height * k); b.prepend(c); }); b.append(h('span', null, String(shots.length))); return b; }
  function review() {
    const list = h('div', { class: 'strip' }), s = sheet({ title: 'Taken so far', body: h('div', null, h('p', null, 'Tap one to delete it, then shoot it again.'), list) });
    shots.forEach((x) => picture(x.before).then((p) => { const k = 240 / p.height, c = makeCanvas(p.width * k, 240); c.getContext('2d').drawImage(p, 0, 0, c.width, c.height); c.className = 'face'; list.append(h('button', { type: 'button', 'aria-label': 'Delete ' + x.name, onclick: async () => { shots = shots.filter((y) => y !== x); job.spots = job.spots.filter((y) => y !== x); name = x.name; await saveJob(job); removePhoto(x.before); s.close(); paint(); tell(name); } }, c, h('small', null, x.name))); }));
  }
  async function doneBefores() { shut(); toast('Befores saved. Open this job again when the car is clean.', { ms: 5200 }); go('/', true); }
  function leave() { if (!after && shots.length) return doneBefores(); if (history.length > 1) history.back(); else go('/'); }

  const seen = () => { if (gone) return; if (document.hidden) shut(); else if (!stream && !page.querySelector('.nocam')) open(); }; document.addEventListener('visibilitychange', seen); window.addEventListener('resize', fit);
  if (navigator.wakeLock) navigator.wakeLock.request('screen').then((l) => { if (gone) l.release(); else lock = l; }).catch(() => {});
  if (!after) { const have = job ? job.spots.map((s) => s.name) : []; name = idea ? idea.name : (FIRST.find(([n]) => !have.includes(n)) || [''])[0]; } paint(); tell(after ? cur.name || 'Match the photo' : name);
  await open(); if (after && !gone) setGhost();
  return () => { gone = true; clearTimeout(aimT); shut(); document.body.classList.remove('fixed'); document.removeEventListener('visibilitychange', seen); window.removeEventListener('resize', fit); if (lock) lock.release().catch(() => {}); };
}

// What to do with the phone, from where the before's picture lands in the live one.
// It says one thing at a time and sticks with it until that's done or something else is
// clearly worse: flipping between "left" and "up" five times a second helps nobody.
export function guide(H, last) {
  const at = (x, y) => apply3(H, x, y), c = at(0.5, 0.5), l = at(0.3, 0.5), r = at(0.7, 0.5), u = at(0.5, 0.3), d = at(0.5, 0.7);
  const m = { x: c[0] - 0.5, y: c[1] - 0.5, size: (Math.hypot(r[0] - l[0], r[1] - l[1]) + Math.hypot(d[0] - u[0], d[1] - u[1])) / 0.8 - 1, twist: Math.atan2(r[1] - l[1], r[0] - l[0]) };
  if (last && last.m) for (const k in m) m[k] = last.m[k] + (m[k] - last.m[k]) * 0.6;
  // Each miss as a share of what's allowed. The line-up takes care of anything under 1.
  const by = { x: Math.abs(m.x) / 0.045, y: Math.abs(m.y) / 0.045, size: Math.abs(m.size) / 0.07, twist: Math.abs(m.twist) / 0.06 }, slack = last && last.ok ? 1.35 : 1;
  if (Math.max(...Object.values(by)) < slack) return { ok: true, m, key: '', say: 'Hold still' };
  let key = 'x'; for (const k in by) if (by[k] * (last && last.key === k ? 1.5 : 1) > by[key] * (last && last.key === key ? 1.5 : 1)) key = k;
  const far = by[key] > 3, v = m[key];
  const say = key === 'x' ? (far ? 'Move ' : 'A bit ') + (v > 0 ? 'right' : 'left') : key === 'y' ? (far ? 'Aim ' : 'A bit ') + (v > 0 ? 'lower' : 'higher') : key === 'size' ? (v < 0 ? (far ? 'Move closer' : 'A bit closer') : far ? 'Back up' : 'Back up a bit') : v > 0 ? 'Turn it clockwise' : 'Turn it the other way';
  return { ok: false, m, key, say };
}
// How sharp a frame is: the more fine edges, the better.
function crisp(c) { const w = 200, hh = Math.round(200 * c.height / c.width), m = makeCanvas(w, hh), g = m.getContext('2d', { willReadFrequently: true }); g.drawImage(c, 0, 0, w, hh); const d = g.getImageData(0, 0, w, hh).data; let s = 0; for (let y = 1; y < hh - 1; y += 2) for (let x = 1; x < w - 1; x++) { const i = (y * w + x) * 4 + 1, v = 4 * d[i] - d[i - 4] - d[i + 4] - d[i - w * 4] - d[i + w * 4]; s += v * v; } return s; }
