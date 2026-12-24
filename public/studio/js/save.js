// "Save video": makes the file, then hands it over ready to post, with a caption and
// matching pictures. Everything's made on the phone.
import { h, icon, btn, sheet, toast, buzz } from './ui.js';
import { makeEngine, pairsOf, voiceOf } from './player.js';
import { renderTrack } from './audio.js';
import { saveVideo, canExport, toJpeg, Stopped } from './export.js';
import { FORMATS, DEFAULT_REEL } from './engine.js';
import { keepFile, saveJob, pref, setPref } from './store.js';
import { captions, kindOf } from './words.js';
import { picture } from './photos.js';
import { makeCanvas, wait } from './util.js';
import { frame, cut } from './split.js';
import * as art from './art.js';

const slug = (s) => (s || 'before-and-after').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'before-and-after';
const secs = (s) => (s < 8 ? 'a few seconds' : s < 55 ? `about ${Math.ceil(s / 5) * 5} seconds` : s < 100 ? 'about a minute' : `about ${Math.round(s / 60)} minutes`);

export async function saveSheet(job) {
  const can = await canExport(); if (can.kind === 'none') return sheet({ title: "This browser can't save videos", body: h('p', null, 'Open this page in Chrome on your phone and save it from there. Your jobs are kept separately in each browser, so you would need to add the photos again.') });
  const sig = { stop: false }; let E = null, lock = null;
  const screen = h('div', { class: 'making' }), line = h('p', { class: 'doing' }, 'Getting your photos ready'), bar = h('div', { class: 'going' }, h('i')), prog = (v) => { bar.firstChild.style.transform = `scaleX(${v})`; };
  const s = sheet({ title: 'Making your video', cls: 'tall', locked: true, body: h('div', { class: 'save' }, screen, line, bar, btn('Stop', () => { sig.stop = true; s.locked = false; s.close(); }, { kind: 'quiet' })) });
  try {
    if (navigator.wakeLock) lock = await navigator.wakeLock.request('screen').catch(() => null);
    const f = FORMATS[job.reel.format] || FORMATS['9:16'], c = makeCanvas(f.w, f.h); c.className = 'film'; screen.append(c); E = await makeEngine(c);
    const ps = await pairsOf(job), max = ps.length > 2 ? 1600 : ps.length > 1 ? 1900 : 2200; for (const p of ps) { E.addPair(p, max); await wait(0); }
    E.set({ ...DEFAULT_REEL, ...job.reel }); E.build(); E.draw(0); const voice = await voiceOf(job).catch(() => null);
    const track = job.reel.sound || voice || (job.reel.beat && job.reel.beat !== 'none') ? await renderTrack(E, { tools: job.reel.sound, beatId: job.reel.beat || 'none', voice }).catch(() => null) : null;
    let t0 = performance.now(), said = 0; const way = pref('way', { n: 0, at: 0 }); // what worked last time, good for a week: one bad day shouldn't cost him full size forever
    line.textContent = 'Drawing every frame';
    const out = await saveVideo(E, track, { fps: 30, signal: sig, first: way.at > Date.now() - 6e8 ? way.n : 0, onretry: () => { t0 = said = performance.now(); line.textContent = 'This phone wants it done another way. Starting over.'; }, onprogress: (v) => { prog(v); const n = performance.now(); if (v > 0.04 && n - said > 900) { said = n; const left = (n - t0) / 1000 * (1 - v) / v; line.textContent = v > 0.985 ? 'Finishing up' : `Keep this open, ${secs(left)} left`; } } });
    if (out.way !== way.n) setPref('way', { n: out.way < 4 ? out.way : 0, at: Date.now() }); const cover = await toJpeg(coverOf(E)); buzz([18, 60, 18]); s.unlock(); keepFile(job.id, out.blob, { ext: out.ext, at: Date.now() }); job.made = Date.now(); saveJob(job, false).catch(() => {});
    finished(s, job, out, cover, E);
  } catch (e) {
    if (e instanceof Stopped || sig.stop) return; console.error(e); s.unlock(); s.title("The video didn't finish");
    s.body.replaceChildren(h('div', { class: 'save' }, h('p', null, 'Your job is safe. Close other apps and tabs to free up memory, then try again.'), btn('Try again', async () => { await s.close(); saveSheet(job); }, { kind: 'red', cls: 'wide' })));
  } finally { if (lock) lock.release().catch(() => {}); if (E && !E.held) E.dispose(); }
}
// The frame that sells it: half done.
function coverOf(E) { const g = E.segs[0]; const t = E.reel.hook ? Math.min(0.9, g.lay * 0.6) : g.r0 + g.pl.dur * 0.45; E.draw(t); const c = makeCanvas(E.W, E.H); c.getContext('2d').drawImage(E.out, 0, 0); return c; }

export async function shareFile(blob, job, { ext, text } = {}) {
  const e = ext || (blob.type.includes('webm') ? 'webm' : blob.type.includes('mp4') ? 'mp4' : 'jpg'), f = new File([blob], `${slug(job.title)}.${e}`, { type: blob.type });
  if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], ...(text ? { text } : {}) }); return true; } catch (err) { if (err && err.name === 'AbortError') return false; } }
  keepOnPhone(blob, job, e); return false;
}
const download = (blob, name) => { const u = URL.createObjectURL(blob), a = h('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); };
export function keepOnPhone(blob, job, e) { download(blob, `${slug(job.title)}.${e}`); toast(e === 'jpg' ? 'Picture saved to your downloads' : 'Video saved to your downloads'); }

/* The photos themselves, out of the app and into his phone: which spot and which side in the
 * name, and blurred wherever he blurred them. What the in-app camera takes lives nowhere else. */
export async function savePhotos(job) {
  const list = job.spots.flatMap((s, i) => [['before', s.before], ['after', s.after]].filter((x) => x[1]).map(([side, id]) => ({ id, name: `${slug(job.title)}${job.spots.length > 1 ? '-' + (s.name ? slug(s.name) : i + 1) : ''}-${side}.jpg` })));
  const seen = {}; let n = 0; toast(list.length === 1 ? 'Saving the photo' : `Saving ${list.length} photos`);
  for (const p of list) {
    try { const pic = await picture(p.id), c = makeCanvas(pic.width, pic.height); c.getContext('2d').drawImage(pic, 0, 0); const again = (seen[p.name] = (seen[p.name] || 0) + 1); download(await toJpeg(c, 0.95), again > 1 ? p.name.replace(/(\.jpg)$/, `-${again}$1`) : p.name); n++; } catch (e) { console.warn('photo', e.message); }
    await wait(300);                                        // one at a time, or the phone drops some
  }
  toast(n === list.length ? (n === 1 ? 'Photo saved to your downloads' : `${n} photos saved to your downloads`) : `Saved ${n} of ${list.length}. The rest are missing from this phone.`);
}

function finished(s, job, out, cover, E) {
  E.held = true; const u = URL.createObjectURL(out.blob), v = h('video', { src: u, loop: true, playsinline: true, autoplay: true, poster: URL.createObjectURL(cover), controls: true, 'aria-label': 'Your finished video' });
  s.title('Your video is ready'); const caps = captions(job), where = Object.keys(caps); let cur = 'Instagram', ask = false;
  const box = h('textarea', { rows: '7', 'aria-label': 'Caption' }), seg = h('div', { class: 'seg full', role: 'radiogroup', 'aria-label': 'Caption for' }, where.map((k) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(k === cur), onclick: (e) => { cur = k; [...seg.children].forEach((b) => b.setAttribute('aria-checked', String(b === e.currentTarget))); fill(); } }, k)));
  const fill = () => { box.value = captions(job, { ask })[cur]; };
  const copy = async (quiet) => { try { await navigator.clipboard.writeText(box.value); if (!quiet) toast('Caption copied'); return true; } catch (e) { box.select(); if (!quiet) toast('Press and hold the caption to copy it'); return false; } };
  const invite = h('button', { type: 'button', class: 'flip', role: 'switch', 'aria-checked': 'false', onclick: () => { ask = !ask; invite.setAttribute('aria-checked', String(ask)); fill(); } }, h('span', null, 'Ask for the booking', h('small', null, 'About one post in four. The rest do better just being useful.')), h('i', { 'aria-hidden': 'true' })); fill();
  const pics = h('div', { class: 'stills' }, h('p', { class: 'doing' }, 'Making the pictures'));
  s.body.replaceChildren(h('div', { class: 'save done' }, h('div', { class: 'got' }, v, h('div', { class: 'acts' },
    btn('Share it', async () => { const ok = await copy(true); if (ok) toast('Caption copied too. Paste it into the post.'); await shareFile(out.blob, job, { ext: out.ext }); }, { ic: 'share', kind: 'red', cls: 'wide' }), btn('Save to phone', () => keepOnPhone(out.blob, job, out.ext), { ic: 'save', kind: 'white', cls: 'wide' }), h('p', { class: 'hint' }, `${E.duration.toFixed(0)} seconds, ${(out.blob.size / 1e6).toFixed(0)} MB${out.odd ? ". This browser couldn't make the usual kind of video, so Instagram may not take this one. Updating Chrome usually fixes that." : ''}`))),
    h('h3', null, 'Caption'), seg, box, invite, btn('Copy caption', () => copy(), { ic: 'copy', kind: 'white', cls: 'wide' }), kindOf(job.kind) ? null : h('p', { class: 'hint' }, "Tap the job's name in the studio and say what it is, and the caption gets a useful tip about it."),
    h('h3', null, 'Pictures to go with it'), pics));
  setTimeout(async () => { try { const list = await stills(E, job); pics.replaceChildren(...list.map((p) => { const src = URL.createObjectURL(p.blob); return h('button', { type: 'button', class: 'still', onclick: () => shareFile(p.blob, job, { ext: 'jpg' }), 'aria-label': `Share: ${p.name}` }, h('img', { src, alt: p.name }), h('span', null, p.name)); })); } catch (e) { console.error(e); pics.replaceChildren(h('p', null, "The pictures didn't get made. The video is fine.")); } finally { E.dispose(); } }, 300);
}

/* Matching pictures: a wide before and a wide after for Google, a square 50/50 with the
 * tape on it, and the two prints with his logo. */
export async function stills(E, job) {
  const rt = E.pairs[0], out = [], add = async (name, c) => { out.push({ name, blob: await toJpeg(c) }); await wait(0); };
  const wide = cut(rt, frame(rt, 4 / 3), 1440, 1080); await add('Before, for Google', wide[0]); await add('After, for Google', wide[1]);
  const sq = makeCanvas(1080, 1080), g = sq.getContext('2d'), [b, a] = cut(rt, frame(rt, 1), 1080, 1080); g.drawImage(a, 0, 0); g.save(); g.beginPath(); g.rect(0, 0, 540, 1080); g.clip(); g.drawImage(b, 0, 0); g.restore();
  const t = art.tapeBlank(1200, 84, { color: job.reel.tape, seed: 5, cut: [false, false] }); g.save(); g.translate(540, 540); g.rotate(Math.PI / 2 + 0.011); g.drawImage(t, -t.width / 2, -t.height / 2); g.restore();
  art.put(g, art.tapeLabel('Before', 62, { seed: 2, color: job.reel.tape }), 250, 120, { rot: -0.05 }); art.put(g, art.tapeLabel('After', 62, { seed: 3, color: job.reel.tape }), 830, 124, { rot: 0.04 }); await add('Half and half', sq);
  E.set({ ...job.reel, format: '4:5', end: true, hook: '', note: '', say: '', voice: null, review: null }); E.size(1080, 1350); E.build(); E.draw(E.duration); const p = makeCanvas(1080, 1350); p.getContext('2d').drawImage(E.out, 0, 0); await add('Both prints', p);
  return out;
}
