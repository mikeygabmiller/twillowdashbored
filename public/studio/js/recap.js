// A recap: one reel out of his best jobs, each washed its own way. Two taps from home.
import { h, sheet, btn, icon, toast, buzz } from './ui.js';
import { listJobs, newJob, newSpot, saveJob } from './store.js';
import { photoMeta, picture } from './photos.js';
import { jobThumb } from './thumb.js';
import { DEFAULT_REEL } from './engine.js';
import { kindOf, kindNamed } from './words.js';
import { makeCanvas } from './util.js';
import { go } from './app.js';

const MOST = 6;
const good = (j) => j.spots.filter((s) => s.on && s.before && s.after);
export const canRecap = (jobs) => jobs.filter((j) => !j.recap && good(j).length).length > 2;
// The day it was shot, when the photo itself says. `sure` is what lets a recap name a month.
const shotOn = async (j) => { const p = j.sample ? null : await photoMeta(good(j)[0].before).catch(() => null); return p && p.taken ? { t: p.taken, sure: true } : { t: j.created, sure: false }; };

export async function recapSheet() {
  const jobs = (await listJobs()).filter((j) => !j.recap && good(j).length), at = new Map(); for (const j of jobs) at.set(j, await shotOn(j));
  jobs.sort((a, b) => at.get(b).t - at.get(a).t);
  const mine = jobs.filter((j) => !j.sample), n = new Date(), here = mine.filter((j) => { const d = new Date(at.get(j).t); return d.getMonth() === n.getMonth() && d.getFullYear() === n.getFullYear(); });
  const on = new Set((here.length > 2 ? here : mine.length > 2 ? mine : jobs).slice(0, MOST));
  const make = btn('', async () => { make.disabled = true; try { const j = await build(jobs.filter((x) => on.has(x)), at); await s.close(); go('/job/' + j.id); } catch (e) { console.error(e); make.disabled = false; toast("One of those jobs didn't open. Try leaving it out."); } }, { ic: 'film', kind: 'red', cls: 'wide' }), label = h('span'); make.append(label);
  const count = () => { label.textContent = on.size < 2 ? 'Pick at least two' : `Make it from ${on.size} jobs`; make.disabled = on.size < 2; }; count();
  const grid = h('div', { class: 'picks' }, jobs.map((j) => {
    const img = h('span', { class: 'mini', style: j.thumb ? { backgroundImage: `url(${j.thumb})` } : {} }); if (!j.thumb) jobThumb(j).then((u) => { if (u) img.style.backgroundImage = `url(${u})`; }).catch(() => {});
    const b = h('button', { type: 'button', 'aria-pressed': String(on.has(j)), onclick: () => { if (on.has(j)) on.delete(j); else if (on.size >= MOST) return toast('Six is the most that fits. Take one off first.'); else on.add(j); buzz(8); b.setAttribute('aria-pressed', String(on.has(j))); count(); } }, img, h('i', { 'aria-hidden': 'true' }, icon('check', 18)), h('small', null, j.title || 'Untitled job')); return b;
  }));
  const s = sheet({ title: 'Make a recap', cls: 'withfoot', body: h('div', { class: 'recap' }, h('p', null, 'One video from your best jobs, each one washed a different way.'), grid, h('div', { class: 'foot' }, make)) });
}

async function build(jobs, at) {
  // one spot from each job, then seconds if that makes for a thin reel
  const spots = []; for (const j of jobs) { const g = good(j), r = []; for (const s of g) r.push({ s, j, big: await change(s).catch(() => 0) }); r.sort((a, b) => b.big - a.big); spots.push(r); }
  const list = spots.map((r) => r[0]); for (const r of spots) for (const x of r.slice(1)) if (list.length < 4) list.push(x);
  // the biggest change goes first, because that's the second people decide on; the rest in the order they happened
  list.sort((a, b) => at.get(a.j).t - at.get(b.j).t); const top = list.reduce((a, b) => (b.big > a.big ? b : a)); const order = [top, ...list.filter((x) => x !== top)].slice(0, MOST);
  // A wash he did by hand keeps its tool. After that whoever asks first gets it, his own
  // picks before mine, and the rest take whatever nobody's using.
  const used = new Set(), tools = new Map(), take = (x, t) => { tools.set(x, t); used.add(t); };
  const his = (x) => x.s.tool || x.j.reel.tool, kindFor = (x) => kindOf(kindNamed(x.s.name)) || (x.j.kind !== 'whole' && kindOf(x.j.kind)) || null;
  for (const x of order) if (x.s.hand) take(x, his(x)); else if (!x.s.fit || !x.s.fit.ok) take(x, 'snap');
  for (const x of order) if (!tools.has(x) && x.j.reel.toolOwn && !used.has(his(x))) take(x, his(x));
  for (const x of order) if (!tools.has(x)) { const k = kindFor(x); take(x, [his(x), ...(k ? [k.tool, ...k.also] : []), 'peel', 'tape', 'slide', 'squeegee', 'foam'].find((t) => !used.has(t)) || his(x)); }
  const out = order.map((x) => { const { s } = x, k = kindFor(x); return newSpot({ name: s.name || (k ? k.name : ''), before: s.before, after: s.after, fit: s.fit, light: s.light, hand: s.hand, ver: s.ver, tool: tools.get(x) }); });
  const days = jobs.map((j) => new Date(at.get(j).t)), sure = jobs.every((j) => at.get(j).sure), y = days[0].getFullYear(), sameY = sure && days.every((d) => d.getFullYear() === y), sameM = sameY && days.every((d) => d.getMonth() === days[0].getMonth());
  const month = days[0].toLocaleDateString('en-US', { month: 'long' }), of = sameM ? month : sameY ? (y === new Date().getFullYear() ? 'this year' : String(y)) : '';
  const job = newJob({ title: sameM ? `${month} recap` : sameY ? `${y} recap` : 'Recap', kind: 'whole', recap: { of, towns: jobs.every((j) => j.town) ? [...new Set(jobs.map((j) => j.town))] : [] }, spots: out, reel: { ...DEFAULT_REEL, seed: 1 + Math.floor(Math.random() * 900), hook: of ? `A few from ${of}.` : 'A few of my favorites.' } });
  return saveJob(job);
}
// How different the two photos look, from a glance at each.
async function change(s) {
  const px = async (id) => { const p = await picture(id), c = makeCanvas(24, 24), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(p, 0, 0, 24, 24); return g.getImageData(0, 0, 24, 24).data; };
  const [b, a] = await Promise.all([px(s.before), px(s.after)]); let d = 0; for (let i = 0; i < b.length; i += 4) d += Math.abs(b[i] - a[i]) + Math.abs(b[i + 1] - a[i + 1]) + Math.abs(b[i + 2] - a[i + 2]); return d / b.length;
}
