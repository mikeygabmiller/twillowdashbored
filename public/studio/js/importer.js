// "Use photos": pick any number, and they come out paired, in order and lined up.
import { h, sheet, toast, btn, icon } from './ui.js';
import { newJob, newSpot, saveJob, addPhoto } from './store.js';
import { readFile, keepShot, lineUp, pairUp, inOrder, splitPicture, samePicture, picture, CantOpen } from './photos.js';
import { DEFAULT_REEL } from './engine.js';
import { go, route } from './app.js';
import { later } from './words.js';
import { wait } from './util.js';
import { TOOLS } from './tools.js';

export function pickFiles({ multiple = true } = {}) {
  return new Promise((ok) => { const i = h('input', { type: 'file', accept: 'image/*', multiple, class: 'off-screen', tabindex: '-1', 'aria-hidden': 'true' }); i.addEventListener('change', () => { ok([...i.files]); i.remove(); }); i.addEventListener('cancel', () => { ok([]); i.remove(); }); document.body.append(i); i.click(); });
}
export async function usePhotos(job) { const f = await pickFiles(); if (f.length) await take(f, job); }

/* Files in, finished job out. Asks something only when it truly can't tell. */
export async function take(files, job) {
  const line = h('p', { class: 'doing' }, 'Opening your photos'), bar = h('div', { class: 'going' }, h('i')), pics = h('div', { class: 'strip' });
  let stop = false; const s = sheet({ title: files.length > 1 ? `${files.length} photos` : 'One photo', body: h('div', null, pics, line, bar), onclose: () => { stop = true; } }), prog = (v) => { bar.firstChild.style.transform = `scaleX(${v})`; };
  const list = [], bad = [];
  for (let i = 0; i < files.length && !stop; i++) {
    try { const p = await readFile(files[i]); list.push(p); pics.append(face(p)); } catch (e) { if (e instanceof CantOpen) bad.push(e.file); else throw e; }
    prog((i + 1) / files.length * 0.4); await wait(0);
  }
  if (stop) return;
  if (!list.length) { s.title("Those photos didn't open"); s.body.replaceChildren(h('p', null, 'They may be in a format this browser can\'t read (HEIC is the usual one). In your camera settings, turn off "High efficiency" pictures. For these ones, open each in Google Photos, take a screenshot, and use that.')); return; }
  // A side-by-side he already made has both halves in one picture.
  line.textContent = list.length > 1 ? 'Working out which ones go together' : 'Checking if it already has both sides'; prog(0.42); const made = [], one = [];
  for (const p of list) { const two = await splitPicture(p); if (stop) return; if (two) made.push(two); else one.push(p); }
  if (list.length === 1) return made.length ? done(made, s, job) : needOther(one[0], s, job);
  if (list.length === 2 && !made.length) { line.textContent = 'Lining them up'; prog(0.7); return done([inOrder(list[0], list[1])], s, job, bad); }
  const r = await pairUp(one, (v) => prog(0.45 + v * 0.5)); if (stop) return;
  for (const m of made) if (!r.pairs.some((p) => samePicture(m.before, p.before))) r.pairs.push(m); // his collage of two photos that are in the pile as well
  // Most days have shots with no partner (a wheel, the finished car), so leftovers are normal
  // and never hold up the video. They're one tap away if two of them do belong together.
  if (r.pairs.length) return done(r.pairs, s, job, bad, [...r.loose, ...r.extra]);
  review(r, s, job);
}
const face = (p, cls = '') => { const c = document.createElement('canvas'), k = 220 / Math.max(p.w, p.h); c.width = p.w * k; c.height = p.h * k; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(p.c, 0, 0, c.width, c.height); c.className = 'face ' + cls; return c; };

function needOther(p, s, job) {
  s.title('Now the other one'); const choose = (first) => async () => { const f = await pickFiles({ multiple: false }); if (!f.length) return; let q; try { q = await readFile(f[0]); } catch (e) { return toast("That photo didn't open. Try a different one."); } s.body.replaceChildren(h('p', { class: 'doing' }, 'Lining them up')); done([first ? { before: p, after: q } : { before: q, after: p }], s, job); };
  s.body.replaceChildren(h('div', { class: 'strip one' }, face(p)), h('p', null, 'It takes two photos of the same spot. Which one is this?'), h('div', { class: 'pair' }, btn("It's the before", choose(true), { kind: 'white' }), btn("It's the after", choose(false), { kind: 'white' })));
}

/* Some didn't pair themselves. He taps two that go together, or carries on without them. */
function leftovers(list, job) { const s = sheet({ title: `${list.length} left over`, body: h('div') }); review({ pairs: [], loose: list }, s, job, true); }
function review(r, s, job, more) {
  let held = null; const box = h('div', { class: 'review' });
  const draw = () => {
    s.title(more ? `${r.loose.length} left over` : r.pairs.length ? `${r.pairs.length} ${r.pairs.length === 1 ? 'pair' : 'pairs'} found` : 'Which ones go together?');
    box.replaceChildren(...r.pairs.map((p, i) => h('div', { class: 'match' }, face(p.before), face(p.after), h('button', { type: 'button', class: 'ib', 'aria-label': 'Swap before and after', onclick: () => { r.pairs[i] = { before: p.after, after: p.before }; draw(); } }, icon('swap')), h('button', { type: 'button', class: 'ib', 'aria-label': 'Split these up', onclick: () => { r.pairs.splice(i, 1); r.loose.push(p.before, p.after); draw(); } }, icon('close')))),
      r.loose.length ? h('p', null, more ? 'If two of these are the same spot, tap the before, then its after.' : r.pairs.length ? 'These had no obvious match. Tap two that are the same spot, or leave them out.' : 'I couldn\'t match these on my own. Tap the before, then its after.') : '',
      r.loose.length ? h('div', { class: 'strip pick' }, r.loose.map((p) => h('button', { type: 'button', 'aria-pressed': String(held === p), 'aria-label': 'Photo ' + (r.loose.indexOf(p) + 1), onclick: () => { if (held && held !== p) { r.pairs.push(inOrderOrTap(held, p)); r.loose = r.loose.filter((x) => x !== held && x !== p); held = null; } else held = held === p ? null : p; draw(); } }, face(p)))) : '',
      r.pairs.length ? btn(more ? 'Add to the video' : r.pairs.length > 1 ? `Make the video from ${r.pairs.length} pairs` : 'Make the video', () => { s.body.replaceChildren(h('p', { class: 'doing' }, 'Lining them up')); done(r.pairs, s, job); }, { kind: 'red', cls: 'wide' }) : '');
  };
  s.body.replaceChildren(box); draw();
}
const inOrderOrTap = (a, b) => (a.taken && b.taken ? inOrder(a, b) : { before: a, after: b });

export async function fitSpot(s) { const [b, a] = await Promise.all([picture(s.before), picture(s.after)]); s.fit = await lineUp(b, a); return s.fit; }

async function done(pairs, s, job, bad = [], left = []) {
  const j = job || newJob({ reel: { ...DEFAULT_REEL, tool: 'tape', seed: 1 + Math.floor(Math.random() * 900), hook: 'Cleaned this one up.' } });
  if (!job) { const d = pairs[0].before.taken || Date.now(); j.title = new Date(d).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }); const l = later(pairs[0].before.taken, pairs[0].after.taken); if (l) j.reel.note = l; }
  for (const p of pairs.slice(0, 12)) {
    const [b, a] = await Promise.all([keepShot(p.before), keepShot(p.after)]), sp = newSpot({ before: b.id, after: a.id }); sp.fit = p.fit || await lineUp(p.before.c, p.after.c); sp.on = j.spots.filter((x) => x.on && x.after).length < 6; j.spots.push(sp);
  }
  // photos that won't line up still make a good reel, just not a washed one
  if (!job && j.spots.every((x) => !x.fit.ok)) j.reel.tool = 'snap';
  j.thumb = null; await saveJob(j); await s.close();
  if (location.hash === '#/job/' + j.id) route(); else go('/job/' + j.id);
  if (bad.length) toast(`${bad.length} ${bad.length === 1 ? "photo didn't" : "photos didn't"} open and got left out.`);
  else if (left.length) toast(`${pairs.length} ${pairs.length === 1 ? 'pair' : 'pairs'} found, ${left.length} left over`, { act: 'See them', onact: () => leftovers(left, j), ms: 9000 });
}
export { addPhoto, TOOLS };
