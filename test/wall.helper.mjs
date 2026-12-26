// The pretend frame both wall screen suites open: a 1280x800 page with made-up
// data. Split in two so they run side by side.
import { chromium } from 'playwright-core';
import fs from 'fs';

const HTML = fs.readFileSync(new URL('../public/wall.html', import.meta.url), 'utf8');
const SHOTS = process.env.WALL_SHOTS || '';

let pass = 0, fail = 0;
export const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓', n); } else { fail++; console.log('  ✗', n, x !== undefined ? '→ ' + JSON.stringify(x) : ''); } };

const PIC = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 520"><defs><radialGradient id="g" cx="50%" cy="35%" r="70%"><stop offset="0" stop-color="#6b4a2e"/><stop offset="1" stop-color="#1a120b"/></radialGradient></defs>' +
  '<rect width="400" height="520" fill="url(#g)"/><circle cx="200" cy="170" r="70" fill="#c89a6a"/><path d="M90 520c10-170 60-240 110-240s100 70 110 240z" fill="#16110d"/>' +
  '<text x="200" y="470" fill="#e9d9b8" font-family="Georgia" font-size="22" text-anchor="middle">(painting of the saint)</text></svg>';

export const setup = {
  pages: [
    { name: 'Morning', theme: 'church', s: ['feast', 'weather', 'events', 'countdowns', 'texts'] },
    { name: 'Pray', theme: 'church', s: ['meditation', 'morning', 'rosary'] },
    { name: 'Coming up', theme: 'church', s: ['upcoming', 'art', 'countdowns', 'todo'] },
    { name: 'Night', theme: 'night', s: ['nightprayer', 'candle', 'tomorrow'] },
  ],
  todo: [{ text: 'Iron cassock', done: false }],
  countdowns: [{ name: 'Christmas', date: '2026-12-25' }, { name: 'Immaculate Conception', date: '2026-12-08' }],
  hide: [], night: { mode: 'page', from: '21:00', to: '05:00' },
  // Thursday (4) at 6:00, Friday at 6:30.
  alarm: { days: ['', '', '', '', '06:00', '06:30', ''], sound: 'bells', sunrise: true, snooze: 9 },
  // The checks above the home-screen section are of the pages themselves, so
  // they run with the home screen off; that section turns it on.
  flow: { glance: false, idle: 3, steps: false },
  done: { am: [], pm: [] },
};
const ev = (title, start, end) => ({ title, allDay: false, start, end });
function wallData(texts, noImg, feastArt) {
  const events = {};
  ['2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08'].forEach((d) => { events[d] = []; });
  events['2026-12-03'] = [ev('Altar Serving practice', '16:00', '17:00'), ev("Maddy's Basketball Game", '19:15', '20:45')];
  if (globalThis.__busy) for (let h = 8; h < 16; h++) events['2026-12-03'].push(ev('Confession at St. Mary of the Valley, ' + h, (h < 10 ? '0' : '') + h + ':00', h + 1 + ':00'));
  events['2026-12-04'] = [ev("Maddy's Basketball Game", '18:30', '20:00')];
  events['2026-12-06'] = [ev('Altar Serving: 8:30 Low Mass (AC 1)', '08:30', '09:15')];
  events['2026-12-08'] = [ev('Altar Serving: Immaculate Conception, 12:10 Low Mass', '12:10', '12:55')];
  return {
    ok: true, now: Date.now(), today: '2026-12-03', tomorrow: '2026-12-04', sun: { rise: 467, set: 975 },
    weather: { now: 44, nowCode: 61, today: { code: 61, desc: 'light rain', hi: 48, lo: 38, pop: 80 }, rain: { from: '14:00', to: '17:00', pop: 80 }, tomorrow: { code: 3, desc: 'overcast', hi: 50, lo: 39, pop: 20 } },
    feast: { date: '2026-12-03', title: 'St. Francis Xavier', rank: 3, color: 'white', comm: ['Feria V after I Sunday of Advent'], gospel: 'Mark 16:15-18', advent: 1,
      img: noImg ? null : { src: 'https://upload.wikimedia.org/fx.svg' },
      art: feastArt ? { src: 'https://images.metmuseum.org/fx.svg', title: 'The Annunciation', artist: 'Gerard David', year: 'ca. 1506' } : null },
    feastTomorrow: { date: '2026-12-04', title: 'St. Peter Chrysologus', rank: 3, color: 'white', comm: [], advent: 1 },
    events,
    medThrough: globalThis.__medThrough || '2026-12-31',
    meditation: { title: '(Your book’s title for the day)', verse: '“The verse your book opens with goes here.”',
      text: globalThis.__med || 'This is where the day’s meditation from your book shows, typed in from the photos you send.\n\nIt keeps its paragraphs, in large print, and scrolls if it runs long.',
      prayer: 'The closing prayer from the page goes here.' },
    arts: [{ src: 'https://images.metmuseum.org/fx.svg', title: 'Madonna and Child', artist: 'Carlo Crivelli', year: 'ca. 1480' },
      { src: 'https://images.metmuseum.org/fx.svg', title: 'The Adoration of the Shepherds', artist: 'Andrea Mantegna', year: 'ca. 1450' }],
    texts, unread: texts.length, setup,
  };
}

export const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium' });
export async function open(texts, time, noImg, feastArt) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, hasTouch: true, timezoneId: 'America/Los_Angeles' });
  const errs = []; const posts = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.route('**/*', async (route) => {
    const req = route.request(); const path = new URL(req.url()).pathname;
    if (path === '/wall.html') { globalThis.__loads = (globalThis.__loads || 0) + 1; return route.fulfill({ status: 200, contentType: 'text/html', body: HTML }); }
    if (path === '/api/version') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, build: globalThis.__build || 'one' }) });
    if (path.startsWith('/fonts/')) return route.fulfill({ status: 200, contentType: 'font/woff2', body: fs.readFileSync(new URL('../public' + path, import.meta.url)) });
    if (path === '/fx.svg') return route.fulfill({ status: 200, contentType: 'image/svg+xml', body: PIC });
    if (path === '/api/wall' && req.method() === 'GET') { const d = wallData(texts, noImg, feastArt); if (globalThis.__setup) d.setup = globalThis.__setup; return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(d) }); }
    if (path.startsWith('/api/')) {
      posts.push({ path, method: req.method(), body: req.postData() });
      if (path === '/api/wall') {
        if (globalThis.__down) return route.abort();
        const body = JSON.parse(req.postData() || '{}'), base = globalThis.__setup || setup, next = Object.assign({}, base, body);
        if (body.finished) { next.done = { am: base.done.am.concat([body.finished.date]), pm: base.done.pm.slice() }; if (body.finished.kind === 'pm') { next.done = { am: base.done.am.slice(), pm: base.done.pm.concat([body.finished.date]) }; } delete next.finished; }
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, setup: next }) });
      }
      if (path === '/api/thread') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, thread: { name: 'Don Granston', messages: [{ dir: 'in', body: 'Are we still on for Saturday?' }] } }) });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) });
    }
    return route.fulfill({ status: 404, body: '' });
  });
  await page.clock.install({ time });
  // Morning prayers wait on the screen until prayed or skipped; most checks are
  // of what's behind them, so they start with this morning's skipped.
  const day = new Date(time).toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
  await page.addInitScript((skip) => { try { localStorage.clear(); if (skip) localStorage.setItem('wall-skip', skip); } catch (e) {} }, globalThis.__wait ? '' : day);
  await page.goto('https://texting.test/wall.html');
  await page.waitForTimeout(400);
  return { page, errs, posts };
}
export const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };
export const homeSetup = Object.assign({}, setup, { flow: { glance: true, idle: 3, steps: true }, done: { am: ['2026-12-01', '2026-12-02'], pm: [] } });
export async function finish() {
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
