// The app's own copy on the phone (public/sw.js, 2026-12-22): the texting screen
// opens from it before the network answers and still opens with no signal, and a
// new version swaps in whole, by itself. This one runs the real service worker
// against a little local server, because page.route can't stand in for either.
//
// Each section has its own server and browser profile and runs beside the others.
import { chromium } from 'playwright-core';
import http from 'http';
import fs from 'fs';

const PUB = new URL('../public/', import.meta.url);
const TYPES = { html: 'text/html', js: 'application/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', webmanifest: 'application/manifest+json' };
const now = Date.now(), DANA = '+14255550301';
const ROW = { phone: DANA, name: 'Dana Fox', lastTs: now - 600000, lastDir: 'in', lastBody: 'Can you do Saturday?' };

// `edit` changes a file on its way out (a new version), `fail` answers a path with
// an error page, `down` cuts every connection.
async function serve() {
  const w = { edit: {}, fail: {}, down: false, hits: [] };
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'), p = u.pathname;
    if (w.down) return req.socket.destroy();
    w.hits.push(p);
    const send = (code, type, body) => { res.writeHead(code, { 'Content-Type': type }); res.end(body); };
    if (w.fail[p]) return send(500, 'text/html', 'Something broke');
    if (p === '/api/threads') return send(200, 'application/json', JSON.stringify({ ok: true, threads: [ROW] }));
    if (p === '/api/calls') return send(200, 'application/json', JSON.stringify({ ok: true, calls: [], seenTs: now }));
    if (p === '/api/thread') return send(200, 'application/json', JSON.stringify({ ok: true, thread: { phone: DANA, name: 'Dana Fox', messages: [{ dir: 'in', body: 'Can you do Saturday?', ts: now - 600000 }] } }));
    if (p.startsWith('/api/')) return send(200, 'application/json', '{"ok":true}');
    const file = p === '/' ? 'index.html' : p === '/voice' ? 'voice.html' : p.slice(1);
    let body; try { body = fs.readFileSync(new URL(file, PUB)); } catch { return send(404, 'text/plain', 'no'); }
    if (w.edit[p]) body = w.edit[p](body.toString());
    send(200, TYPES[file.split('.').pop()] || 'text/plain', body);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  w.url = 'http://127.0.0.1:' + srv.address().port;
  w.stop = () => new Promise((r) => { srv.closeAllConnections(); srv.close(r); });
  return w;
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium' });
const wait = (page, fn, arg, ms = 9000) => page.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
// Opens the texting screen and waits until its own copy is on the phone.
async function installed(w) {
  const ctx = await browser.newContext({ viewport: { width: 384, height: 749 } });
  ctx.setDefaultTimeout(8000);
  const page = await ctx.newPage();
  await page.goto(w.url + '/voice');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await wait(page, () => navigator.serviceWorker.controller && caches.open('mkd-voice-v1').then((c) => c.keys()).then((k) => k.length === 4));
  await wait(page, () => /Dana Fox/.test(document.getElementById('list').innerText));
  return { ctx, page };
}
const kept = (page, key, cache = 'mkd-voice-v1') => page.evaluate(([c, k]) => caches.open(c).then((x) => x.match(k)).then((r) => (r ? r.text() : null)), [cache, key]);

const sections = {
  'It opens with no signal': async (ok) => {
    const w = await serve(), { ctx, page } = await installed(w);
    ok('the page and its three files are on the phone after the first opening', (await page.evaluate(() => caches.open('mkd-voice-v1').then((c) => c.keys()).then((k) => k.map((r) => new URL(r.url).pathname).sort().join()))) === '/app/app.css,/app/app.js,/app/mail.js,/voice');
    await page.locator(`[data-open="${DANA}"]`).click();
    await wait(page, () => /Can you do Saturday/.test(document.getElementById('tl').innerText));
    await page.close();
    w.down = true;
    const p2 = await ctx.newPage();
    await p2.goto(w.url + '/voice?home=1').catch(() => {});
    ok('the app icon opens it, with his conversations', await wait(p2, () => /Dana Fox/.test(document.getElementById('list').innerText)));
    await p2.goto(w.url + '/voice?c=' + encodeURIComponent(DANA)).catch(() => {});
    ok('so does a text alert, on that chat', await wait(p2, () => /Can you do Saturday/.test(document.getElementById('tl').innerText)));
    ok('and it says there is no connection', await wait(p2, () => document.getElementById('gv').classList.contains('offline')));
    ok('texts are never answered from a copy: every /api/ call goes out', !(await p2.evaluate(() => caches.keys().then((ks) => Promise.all(ks.map((k) => caches.open(k).then((c) => c.keys())))).then((a) => a.flat().map((r) => r.url).join(' ')))).includes('/api/'));
    w.down = false;
    await p2.goto(w.url + '/');
    await p2.waitForTimeout(200);
    w.down = true;
    await p2.goto(w.url + '/').catch(() => {});
    ok('the main app still opens offline too', /<title>/.test(await p2.content()) && await p2.evaluate(() => !!document.querySelector('.navitem')));
    await ctx.close(); await w.stop();
  },

  'A new version comes in by itself, whole': async (ok) => {
    const w = await serve(), { ctx, page } = await installed(w);
    await page.close();
    // A new page that needs a new app.js: half of the pair would be a broken app.
    w.edit['/voice'] = (s) => s.replace('</title>', ' TWO</title>');
    w.edit['/app/app.js'] = (s) => s + '\nwindow.APPJS = 2;';
    w.fail['/app/mail.js'] = true;
    const a = await ctx.newPage();
    await a.goto(w.url + '/voice');
    await a.waitForTimeout(3600);
    ok('a deploy caught halfway (one file failing) changes nothing', !/TWO/.test(await a.title()) && !/TWO/.test(await kept(a, '/voice')) && (await a.evaluate(() => window.APPJS)) === undefined);
    await a.close();
    delete w.fail['/app/mail.js'];
    const b = await ctx.newPage();
    await b.goto(w.url + '/voice');
    ok('his copy opens first', !/TWO/.test(await b.title()));
    ok('a moment later it is the new one, page and scripts together', await wait(b, () => /TWO/.test(document.title) && window.APPJS === 2));
    const first = await b.evaluate(() => performance.timeOrigin);
    await b.waitForTimeout(3600);
    ok('and it settles: no second reload', (await b.evaluate(() => performance.timeOrigin)) === first);
    await b.close();
    await ctx.close(); await w.stop();
  },

  'Never while he is in the middle of something': async (ok) => {
    const w = await serve(), { ctx, page } = await installed(w);
    await page.goto(w.url + '/voice?c=' + encodeURIComponent(DANA));
    await wait(page, () => /Can you do Saturday/.test(document.getElementById('tl').innerText));
    w.edit['/voice'] = (s) => s.replace('</title>', ' TWO</title>');
    await page.locator('#msg').fill('Saturday works');
    await page.locator('#msg').press('End');
    await page.reload(); await page.locator('#msg').press('End');
    ok('the new version lands on the phone', await wait(page, () => caches.open('mkd-voice-v1').then((c) => c.match('/voice')).then((r) => r.text()).then((t) => t.includes(' TWO</title>'))));
    await page.waitForTimeout(400);
    ok('but the screen he is using stays put, with his words', !/TWO/.test(await page.title()) && (await page.locator('#msg').inputValue()) === 'Saturday works');
    // He looks away: the page is hidden.
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
    ok('when he looks away it updates, and the words are still in the box', await wait(page, () => /TWO/.test(document.title)) && await wait(page, () => document.getElementById('msg') && document.getElementById('msg').value === 'Saturday works'));
    await ctx.close(); await w.stop();
  },

  'The other screens stay live': async (ok) => {
    const w = await serve(), { ctx, page } = await installed(w);
    w.edit['/app/app.js'] = (s) => s + '\nwindow.APPJS = 2;';
    await page.goto(w.url + '/schedule.html');
    ok('Schedule gets today\'s app.js, not the texting screen\'s copy', await wait(page, () => window.APPJS === 2));
    const before = w.hits.filter((h) => h === '/schedule.html').length;
    await page.reload();
    ok('and is fetched every time', w.hits.filter((h) => h === '/schedule.html').length === before + 1);
    await page.goto(w.url + '/');
    await page.waitForTimeout(150);
    w.fail['/'] = true;
    await page.goto(w.url + '/');
    ok('an error page is shown as it is', /Something broke/.test(await page.content()));
    await page.waitForTimeout(150);
    ok('but never saved as the app', /navitem/.test(await kept(page, '/', 'mkd-shell-v21')));
    await ctx.close(); await w.stop();
  },

  'Clearing out': async (ok) => {
    const w = await serve(), ctx = await browser.newContext(), page = await ctx.newPage();
    ctx.setDefaultTimeout(8000);
    await page.goto(w.url + '/dash-icon.svg');
    await page.evaluate(() => caches.open('mkd-shell-v20').then((c) => c.put('/', new Response('old'))));
    await page.goto(w.url + '/voice');
    await page.evaluate(() => navigator.serviceWorker.ready);
    ok('the old version\'s copy goes, the new ones stay', await wait(page, () => caches.keys().then((k) => k.sort().join() === 'mkd-shell-v21,mkd-voice-v1')), await page.evaluate(() => caches.keys()));
    await wait(page, () => !!localStorage.getItem('gv-saved-v1'));
    await page.evaluate(() => { localStorage.setItem('gv-chats-v1', '[]'); localStorage.setItem('gv-outbox', '[]'); });
    await page.goto(w.url + '/');
    await page.evaluate(() => document.querySelector('.navitem[data-tab="more"]').click());
    await page.locator('button:visible', { hasText: 'Tools & account' }).first().click();
    await page.locator('button:visible', { hasText: /^\s*Sign out/ }).first().click();
    ok('signing out takes his conversations off the phone', await wait(page, () => !['gv-saved-v1', 'gv-chats-v1', 'gv-outbox'].some((k) => localStorage.getItem(k) !== null), null, 4000), await page.evaluate(() => Object.keys(localStorage)));
    await ctx.close(); await w.stop();
  },
};

let pass = 0, fail = 0;
const out = await Promise.all(Object.keys(sections).map(async (n) => {
  const lines = [];
  const ok = (what, c, x) => { if (c) { pass++; lines.push('  ✓ ' + what); } else { fail++; lines.push('  ✗ ' + what + (x !== undefined ? ' → ' + JSON.stringify(x) : '')); } };
  try { await sections[n](ok); } catch (e) { fail++; lines.push('  ✗ stopped: ' + String(e.message).split('\n')[0]); }
  return '\n' + n + '\n' + lines.join('\n');
}));
console.log(out.join('\n'));
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
