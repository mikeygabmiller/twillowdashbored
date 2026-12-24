// Home: his latest job as a live 50/50, two ways to start a new one, and every job so far.
import { h, icon, btn, iconBtn, tape, sheet, toast, calm } from './ui.js';
import { listJobs, deleteJob, sweep, saveJob, getFile, pref, setPref } from './store.js';
import { seed } from './samples.js';
import { getPlayer, go, route, install, shared } from './app.js';
import { splitView, frame, cut } from './split.js';
import { jobThumb } from './thumb.js';
import { usePhotos } from './importer.js';
import { canRecap, recapSheet } from './recap.js';
import { ideaQueue, lastMonth } from './ideas.js';
import { kindNamed } from './words.js';
import { wait } from './util.js';

const full = (j) => j.spots.filter((s) => s.before && s.after);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const day = (t) => { const d = new Date(t), n = new Date(); if (d.toDateString() === n.toDateString()) return 'Today'; n.setDate(n.getDate() - 1); if (d.toDateString() === n.toDateString()) return 'Yesterday'; return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };

export default async function home(page) {
  let gone = false, hero = null;
  await seed().catch(() => {}); sweep().catch(() => {});
  const jobs = await listJobs(), top = jobs.find((j) => full(j).length);
  const bar = h('header', { class: 'bar' }, h('h1', { class: 'mark' }, tape('50/50', 34, { seed: 4, rot: -0.025 })), iconBtn('help', 'How this works', how));
  const start = h('div', { class: 'start' }, btn('Shoot a job', () => go('/shoot'), { ic: 'camera', kind: 'red' }), btn('Use photos', () => usePhotos(), { ic: 'photos', kind: 'white' }));
  const box = h('section', { class: 'hero', 'aria-label': 'Latest job' }), half = jobs.filter((j) => j.spots.some((s) => s.before && !s.after));
  const list = h('section', { class: 'jobs' }, h('div', { class: 'head' }, h('h2', null, 'Your jobs'), canRecap(jobs) ? btn('Make a recap', recapSheet, { ic: 'film', kind: 'white', cls: 'sm' }) : null), h('div', { class: 'grid' }, jobs.filter((j) => !half.includes(j)).map(tile)));
  page.append(bar, h('div', { class: 'cols' }, h('div', { class: 'col-a' }, box, start), h('div', { class: 'col-b' }, half.length ? h('section', { class: 'waiting' }, h('h2', null, 'Waiting on the after'), half.map(waitRow)) : null, next(jobs), jobs.length ? list : null)));
  if (top) showHero(top).catch((e) => { console.error(e); box.remove(); }); else box.append(h('div', { class: 'blank' }, h('p', null, 'Two photos of the same spot, one before and one after. That makes a video.')));

  async function showHero(job) {
    const go_ = () => go('/job/' + job.id), pr = h('div', { class: 'print' });
    box.append(pr, h('div', { class: 'under' }, h('div', null, h('h2', null, job.title || 'Untitled job'), h('p', null, 'Drag the tape to compare')), h('button', { type: 'button', class: 'watch', onclick: go_ }, icon('play', 22), h('span', null, 'Watch the reel'))));
    if (job.thumb) pr.style.backgroundImage = `url(${job.thumb})`;
    const P = await getPlayer(); if (gone) return;
    const r = { ...job.reel, format: '4:5', hook: '', note: '', labels: false, end: false, sound: false, beat: 'none', speed: 1.1 }, ok = await P.load({ ...job, reel: r, spots: full(job).slice(0, 1) }); if (gone || !ok) return;
    const E = P.E, sg = E.segs[0], stop = sg.r1 + 0.75; let done = false;
    const finish = async (quick) => {
      if (done || gone) return; done = true; P.pause();
      const cam = quick ? frame(sg.rt, 0.8) : E.cam(sg, Math.min(P.t, stop)), [b, a] = cut(sg.rt, cam, 720, 900);
      hero = splitView({ before: b, after: a, at: quick ? 0.5 : 0, color: job.reel.tape, name: job.title || 'Before and after' }); hero.el.ontap = (x) => hero.to(x);
      pr.append(hero.el); if (quick) { E.out.remove(); return; }
      hero.el.classList.add('slap'); await wait(30); E.out.classList.add('fade'); setTimeout(() => { if (E.out.parentNode === pr) E.out.remove(); E.out.classList.remove('fade'); }, 260);
      await wait(260); if (!gone) hero.to(0.5, 900);
    };
    if (calm()) { E.draw(0); return finish(true); }
    P.muted = true; P.t = 0; E.out.classList.remove('fade'); pr.append(E.out); P.draw();
    pr.addEventListener('pointerdown', () => finish(true), { once: true });
    P.onframe = (t) => { if (t >= stop) finish(); };
    await wait(250); if (!gone && !done) P.play();
  }

  // One spot worth stopping for, with the words already written. It stays the same one until he
  // shoots it or asks for another. Anything he's shot since last winter isn't offered again.
  function next(all) {
    const month = new Date().getMonth() + 1, shot = all.filter((j) => !j.sample && Date.now() - j.created < 2.6e10).flatMap((j) => [j.kind, ...j.spots.map((s) => kindNamed(s.name))]), list = ideaQueue(month, shot); if (!list.length) return null;
    let i = Math.max(0, list.findIndex((x) => x.id === pref('idea', ''))); const card = h('div', { class: 'idea' });
    const show = () => {
      const x = list[i], m = lastMonth(x, month), says = x.hooks[0]; setPref('idea', x.id);
      card.replaceChildren(h('div', { class: 'tag' }, tape(x.name, 30, { seed: x.id.length + 2, rot: -0.02 })), h('p', null, x.how), h('small', null, 'The words are ready. It opens with ', h('q', null, /[?!]$/.test(says) ? says : says.replace(/\.$/, '') + (m ? ',' : '.')), m ? ` and it's good through ${new Date(2026, m - 1, 1).toLocaleDateString('en-US', { month: 'long' })}.` : ''),
        h('div', { class: 'pair' }, btn('Shoot this', () => { shared.idea = x.id; go('/shoot'); }, { ic: 'camera', kind: 'white' }), list.length > 1 ? btn('Another idea', () => { i = (i + 1) % list.length; show(); }, { kind: 'quiet' }) : null));
    };
    show(); return h('section', { class: 'next' }, h('h2', null, 'One to shoot next'), card);
  }
  function tile(j) {
    const n = full(j).length, img = h('span', { class: 'mini', style: j.thumb ? { backgroundImage: `url(${j.thumb})` } : {} });
    if (!j.thumb) jobThumb(j).then((u) => { if (u) img.style.backgroundImage = `url(${u})`; }).catch(() => {});
    const el = h('div', { class: 'tile' }, h('button', { type: 'button', class: 'open', onclick: () => go('/job/' + j.id) }, img, h('strong', null, j.title || 'Untitled job'), h('small', null, j.sample ? 'Sample' : j.recap ? `${plural(n, 'spot')}, ${day(j.created)}` : `${n > 1 ? plural(n, 'spot') + ', ' : ''}${day(j.created)}`)), iconBtn('more', `More for ${j.title || 'this job'}`, () => menu(j, el)));
    return el;
  }
  function waitRow(j) {
    const n = j.spots.filter((s) => s.before && !s.after).length, img = h('span', { class: 'mini', style: j.thumb ? { backgroundImage: `url(${j.thumb})` } : {} });
    if (!j.thumb) jobThumb(j).then((u) => { if (u) img.style.backgroundImage = `url(${u})`; }).catch(() => {});
    const el = h('div', { class: 'row' }, h('button', { type: 'button', class: 'open', onclick: () => go(`/shoot/${j.id}/after`) }, img, h('span', { class: 'txt' }, h('strong', null, j.title || 'Untitled job'), h('small', null, `${plural(n, 'before')} from ${day(j.created).toLowerCase()}. Shoot the ${n === 1 ? 'after' : 'afters'}.`)), icon('camera')), iconBtn('more', `More for ${j.title || 'this job'}`, () => menu(j, el)));
    return el;
  }
  async function menu(j, el) {
    const file = await getFile(j.id), item = (ic, t, f) => h('button', { type: 'button', class: 'item', onclick: async () => { await s.close(); f(); } }, icon(ic), t);
    const s = sheet({ title: j.title || 'Untitled job', body: h('div', { class: 'items' },
      full(j).length ? [item('film', 'Open the reel', () => go('/job/' + j.id)), item('tilt', 'Show the customer', () => go('/show/' + j.id))] : null,
      file ? item('share', 'Share the last video', async () => { const m = await import('./save.js'); m.shareFile(file.blob, j); }) : null,
      j.sample ? null : item('camera', full(j).length < j.spots.length ? 'Shoot the afters' : 'Add another spot', () => go(`/shoot/${j.id}${full(j).length < j.spots.length ? '/after' : ''}`)),
      j.sample || j.recap ? null : item('save', 'Save photos to phone', async () => { const m = await import('./save.js'); m.savePhotos(j); }),
      item('trash', 'Delete', async () => { // the screen is drawn again if it was the big one at the top, or if he came back to it
        const undo = await deleteJob(j), again = async () => { const y = window.scrollY; if (/^(#\/?)?$/.test(location.hash)) { await route(); window.scrollTo(0, y); } };
        if (j === top) again(); else el.remove(); toast(`Deleted ${j.title || 'the job'}`, { act: 'Undo', onact: async () => { await undo(); again(); } }); })) });
  }
  function how() {
    const add = install.ev && h('button', { type: 'button', class: 'btn white wide', onclick: async () => { const e = install.ev; install.ev = null; s.close(); e.prompt(); } }, icon('plus'), h('span', null, 'Put 50/50 on your home screen'));
    const s = sheet({ title: 'How this works', body: h('div', { class: 'how' },
      h('p', null, 'Give it two photos of the same spot, one before and one after. It lines them up, washes one into the other, and hands you a finished video with sound.'),
      h('h3', null, 'The best photos'), h('p', null, 'Hold the phone upright. Shoot the first one before you touch anything, then the second from the same place at the same zoom. "Shoot a job" shows you the first one see-through on the camera, so you can match it.'),
      h('h3', null, 'Your photos stay here'), h('p', null, 'Everything happens on this phone. Nothing is uploaded, and the location is stripped out of every photo and video. Photos you shoot in here live only in here, so to keep copies, tap the three dots on a job and choose "Save photos to phone".'), add) });
  }
  return () => { gone = true; if (hero) hero.destroy(); if (shared.player) { shared.player.muted = false; shared.player.E.out.classList.remove('fade'); shared.player.E.out.remove(); } };
}
export { saveJob };
