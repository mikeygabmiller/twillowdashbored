// Which screen is showing. Addresses are plain: #/ is home, #/job/ID the studio,
// #/shoot/ID the camera, #/show/ID the side-by-side for a customer.
import { h, toast, anySheet } from './ui.js';
import { fonts, makeEngine, Player, Thumbs } from './player.js';
import { makeCanvas } from './util.js';

const root = document.getElementById('app');
// One big engine and one small one, kept between screens: starting them is the slow part.
export const shared = { player: null, thumbs: new Thumbs() };
let making = null;
export function getPlayer() {
  return (making = making || (async () => { const c = makeCanvas(540, 960); c.className = 'film'; const E = await makeEngine(c); shared.player = new Player(E); E.onlost = () => { making = null; toast('The picture engine restarted.'); route(); }; return shared.player; })().catch((e) => { making = null; throw e; }));
}
export const go = (to, replace) => { if (replace) location.replace('#' + to); else location.hash = to; };

const VIEWS = { '': () => import('./home.js'), job: () => import('./studio.js'), shoot: () => import('./shoot.js'), show: () => import('./show.js') };
let leave = null, turn = 0;
export async function route() {
  const me = ++turn, [name = '', id, more] = location.hash.replace(/^#\/?/, '').split('/');
  const mod = await (VIEWS[name] || VIEWS[''])().catch(() => null); if (me !== turn) return;
  if (leave) { try { leave(); } catch (e) { console.error(e); } leave = null; }
  if (shared.player) { shared.player.stop(); shared.player.onframe = shared.player.onstate = () => {}; }
  document.querySelectorAll('.sheet-wrap').forEach((s) => s.remove());
  if (!mod) { root.replaceChildren(h('div', { class: 'oops' }, h('h1', null, "This screen didn't load"), h('p', null, 'Check your signal, then try again.'), h('button', { type: 'button', class: 'btn red', onclick: () => location.reload() }, 'Try again'))); return; }
  const page = h('main', { class: 'page p-' + (name || 'home') }); root.replaceChildren(page); window.scrollTo(0, 0);
  try { const bye = await mod.default(page, id, more); if (me === turn) leave = bye; else if (bye) bye(); } catch (e) { console.error(e); if (me === turn) broke(page, e); }
}
function broke(page, e) {
  const gl = /no-webgl/.test(e && e.message);
  page.replaceChildren(h('div', { class: 'oops' }, h('h1', null, gl ? "This browser can't draw the videos" : 'Something went wrong'), h('p', null, gl ? 'Open this page in Chrome. If you already are, turn on graphics acceleration in Chrome settings, under System.' : 'Your jobs are safe. Go back and open it again.'), h('button', { type: 'button', class: 'btn red', onclick: () => { if (location.hash.length > 2) go('/'); else location.reload(); } }, gl ? 'Try again' : 'Back to jobs')));
}
window.addEventListener('hashchange', () => route());
window.addEventListener('pageshow', (e) => { if (e.persisted && !anySheet()) route(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && shared.player) shared.player.pause(); });
fonts().then(() => document.documentElement.classList.add('inked'));
route();

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
export const install = { ev: null };
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); install.ev = e; document.dispatchEvent(new Event('can-install')); });
