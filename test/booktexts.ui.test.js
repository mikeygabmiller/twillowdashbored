// Bookings and Schedule, showing what the texts settled (see booktexts.test.js).
//   node test/booktexts.ui.test.js
import fs from 'fs';
import { chromium } from 'playwright-core';
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓', n); } else { fail++; console.log('  ✗', n, x !== undefined ? '→ ' + JSON.stringify(x) : ''); } };
const H = 3600000, D = 24 * H, now = Date.now();
const ymd = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date(t));
const mk = (id, name, days, status, txt) => ({ id, name, status, noText: true, phone: '+1425555014' + id, date: ymd(now + days * D), slot: '13:00', apptAt: now + days * D, serviceName: 'Full Detail', sizeLabel: 'Sedan', address: '1 Test St', city: 'Monroe', estimate: 369, txt });
const st = (state, days, line, more) => Object.assign({ state, settled: true, date: ymd(now + days * D), hm: '13:00', at: now + days * D, said: '', line }, more || {});
const BK = [
  mk('1', 'New Person', 5, 'pending', { state: 'new', settled: false, line: '' }),
  mk('2', 'Agreed Person', 6, 'pending', st('agreed', 6, 'Agreed by text', { said: 'Does Wednesday at 1 work?' })),
  mk('3', 'Moved Person', 7, 'pending', st('moved', 9, 'Moved by text to Mon, no time set yet', { hm: '' })),
  mk('4', 'Off Person', 8, 'confirmed', { state: 'off', settled: false, line: 'They called this off by text' }),
  mk('5', 'Done Person', -4, 'pending', st('done', -4, 'Finished Fri. You told them $370.')),
  mk('6', 'Old Person', -9, 'pending', { state: 'texted', settled: false, line: "You've texted them. No day agreed yet" }),
];
const file = (p) => { const f = new URL('../public' + p, import.meta.url); return fs.existsSync(f) && fs.statSync(f).isFile() ? fs.readFileSync(f) : null; };
const type = (p) => ({ html: 'text/html', js: 'text/javascript', css: 'text/css' })[p.split('.').pop()] || 'application/octet-stream';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium' });
const ctx = await browser.newContext({ viewport: { width: 384, height: 830 } });
const page = await ctx.newPage(); const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
await page.route('**/*', (route) => {
  const p = new URL(route.request().url()).pathname, json = (o) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(o) });
  if (p === '/api/bookings') return json({ ok: true, bookings: BK });
  if (p === '/api/threads') return json({ ok: true, threads: [] });
  if (p.startsWith('/api/')) return json({ ok: false });
  const f = file(p); return f ? route.fulfill({ contentType: type(p), body: f }) : route.fulfill({ status: 404, body: '' });
});
const names = () => page.$$eval('.bk-name', (a) => a.map((x) => x.firstChild.textContent.trim()));
const card = (name) => page.locator('.bk', { hasText: name });

console.log('\nBookings');
await page.goto('http://x.test/bookings.html'); await page.waitForSelector('.bk');
ok('"Need you" holds the new one and the one they called off', JSON.stringify(await names()) === '["New Person","Off Person"]', await names());
ok('the new one still says to text them', /Not texted yet/.test(await card('New Person').textContent()));
await page.click('.tab[data-f="upcoming"]');
ok('"Upcoming" holds the agreed and the moved, soonest first', JSON.stringify(await names()) === '["Agreed Person","Moved Person"]', await names());
const a = await card('Agreed Person').textContent();
ok('agreed: says so, with the words', /agreed/.test(a) && /Agreed by text/.test(a) && /Does Wednesday at 1 work/.test(a) && !/Not texted/.test(a), a);
ok('agreed: no Confirm button that would text them again', await card('Agreed Person').locator('[data-act="confirm"]').count() === 0);
ok('moved: no invented time', /No time yet/.test(await card('Moved Person').textContent()));
ok('Text opens the conversation, not the phone\'s own texting app', await card('Agreed Person').locator('a', { hasText: 'Text' }).getAttribute('href') === '/voice?c=%2B14255550142');
await page.click('.tab[data-f="all"]');
ok('a finished one reads done', /done/.test(await card('Done Person').locator('.pill').textContent()));
ok('an old one nobody settled reads date passed', /date passed/.test(await card('Old Person').locator('.pill').textContent()));
ok('nothing runs off the side', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
if (process.env.SHOTS) for (const f of ['pending', 'upcoming']) { await page.click(`.tab[data-f="${f}"]`); await page.screenshot({ path: `${process.env.SHOTS}/bk-${f}.png` }); }

console.log('\nSchedule');
await page.goto('http://x.test/schedule.html'); await page.waitForSelector('.job');
const s = await page.textContent('#sched');
ok('only the open ones wait for him', /Waiting for you to confirm 1/.test(s.replace(/\s+/g, ' ')), s.slice(0, 200));
ok('agreed is coming up, with no Confirm', /Agreed by text/.test(s) && await page.locator('.job', { hasText: 'Agreed Person' }).locator('[data-act]').count() === 0);
ok('moved has no invented time', /No time yet/.test(await page.locator('.job', { hasText: 'Moved Person' }).textContent()));
ok('finished is under done', /Done in the last two weeks[\s\S]*Done Person/.test(s));
if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/sched.png' });
ok('no script errors', !errs.length, errs);
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
