// The wall screen (public/wall.html) on a 1280x800 frame: the Morning page
// with the 1962 feast and its picture, Pray with his meditation, the night
// page from 9 PM to 5 AM, Goodnight, the unread texts (and nothing when there
// are none), and his setup saved to the server. Set WALL_SHOTS=<dir> to also
// save a screenshot of each page.
//
//   node test/wall.ui.test.js
import { chromium } from 'playwright-core';
import fs from 'fs';

const HTML = fs.readFileSync(new URL('../public/wall.html', import.meta.url), 'utf8');
const SHOTS = process.env.WALL_SHOTS || '';

let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓', n); } else { fail++; console.log('  ✗', n, x !== undefined ? '→ ' + JSON.stringify(x) : ''); } };

const PIC = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 520"><defs><radialGradient id="g" cx="50%" cy="35%" r="70%"><stop offset="0" stop-color="#6b4a2e"/><stop offset="1" stop-color="#1a120b"/></radialGradient></defs>' +
  '<rect width="400" height="520" fill="url(#g)"/><circle cx="200" cy="170" r="70" fill="#c89a6a"/><path d="M90 520c10-170 60-240 110-240s100 70 110 240z" fill="#16110d"/>' +
  '<text x="200" y="470" fill="#e9d9b8" font-family="Georgia" font-size="22" text-anchor="middle">(painting of the saint)</text></svg>';

const setup = {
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
};
const ev = (title, start, end) => ({ title, allDay: false, start, end });
function wallData(texts, noImg, feastArt) {
  const events = {};
  ['2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08'].forEach((d) => { events[d] = []; });
  events['2026-12-03'] = [ev('Altar Serving practice', '16:00', '17:00'), ev("Maddy's Basketball Game", '19:15', '20:45')];
  events['2026-12-04'] = [ev("Maddy's Basketball Game", '18:30', '20:00')];
  events['2026-12-06'] = [ev('Altar Serving: 8:30 Low Mass (AC 1)', '08:30', '09:15')];
  events['2026-12-08'] = [ev('Altar Serving: Immaculate Conception, 12:10 Low Mass', '12:10', '12:55')];
  return {
    ok: true, now: Date.now(), today: '2026-12-03', tomorrow: '2026-12-04', sun: { rise: 467, set: 975 },
    weather: { now: 44, nowCode: 61, today: { code: 61, desc: 'light rain', hi: 48, lo: 38, pop: 80 }, tomorrow: { code: 3, desc: 'overcast', hi: 50, lo: 39, pop: 20 } },
    feast: { date: '2026-12-03', title: 'St. Francis Xavier', rank: 3, color: 'white', comm: ['Feria V after I Sunday of Advent'], gospel: 'Mark 16:15-18', advent: 1,
      img: noImg ? null : { src: 'https://upload.wikimedia.org/fx.svg' },
      art: feastArt ? { src: 'https://images.metmuseum.org/fx.svg', title: 'The Annunciation', artist: 'Gerard David', year: 'ca. 1506' } : null },
    feastTomorrow: { date: '2026-12-04', title: 'St. Peter Chrysologus', rank: 3, color: 'white', comm: [], advent: 1 },
    events,
    meditation: { title: '(Your book’s title for the day)', verse: '“The verse your book opens with goes here.”',
      text: 'This is where the day’s meditation from your book shows, typed in from the photos you send.\n\nIt keeps its paragraphs, in large print, and scrolls if it runs long.',
      prayer: 'The closing prayer from the page goes here.' },
    arts: [{ src: 'https://images.metmuseum.org/fx.svg', title: 'Madonna and Child', artist: 'Carlo Crivelli', year: 'ca. 1480' },
      { src: 'https://images.metmuseum.org/fx.svg', title: 'The Adoration of the Shepherds', artist: 'Andrea Mantegna', year: 'ca. 1450' }],
    texts, unread: texts.length, setup,
  };
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium' });
async function open(texts, time, noImg, feastArt) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, timezoneId: 'America/Los_Angeles' });
  const errs = []; const posts = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.route('**/*', async (route) => {
    const req = route.request(); const path = new URL(req.url()).pathname;
    if (path === '/wall.html') { globalThis.__loads = (globalThis.__loads || 0) + 1; return route.fulfill({ status: 200, contentType: 'text/html', body: HTML }); }
    if (path === '/api/version') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, build: globalThis.__build || 'one' }) });
    if (path.startsWith('/fonts/')) return route.fulfill({ status: 200, contentType: 'font/woff2', body: fs.readFileSync(new URL('../public' + path, import.meta.url)) });
    if (path === '/fx.svg') return route.fulfill({ status: 200, contentType: 'image/svg+xml', body: PIC });
    if (path === '/api/wall' && req.method() === 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(wallData(texts, noImg, feastArt)) });
    if (path.startsWith('/api/')) {
      posts.push({ path, method: req.method(), body: req.postData() });
      if (path === '/api/wall') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, setup: Object.assign({}, setup, JSON.parse(req.postData() || '{}')) }) });
      if (path === '/api/thread') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, thread: { name: 'Don Granston', messages: [{ dir: 'in', body: 'Are we still on for Saturday?' }] } }) });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) });
    }
    return route.fulfill({ status: 404, body: '' });
  });
  await page.clock.install({ time });
  await page.addInitScript(() => { try { localStorage.clear(); } catch (e) {} });
  await page.goto('https://texting.test/wall.html');
  await page.waitForTimeout(400);
  return { page, errs, posts };
}
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };

console.log('\nMorning, 7:10 AM');
let { page, errs, posts } = await open([{ phone: '+14255551234', name: 'Don Granston', body: 'Are we still on for Saturday?', ts: 1 }], new Date('2026-12-03T07:10:00-08:00'));
const morning = await page.locator('.pg').first().innerText();
ok('the 1962 feast leads', /St\. Francis Xavier/.test(morning));
ok('its class and colour', /3rd class · White/i.test(morning), morning);
ok('no bare Gospel reference (Mikey: what would I do with it)', !/Mark 16/.test(morning));
ok("the saint's picture", await page.locator('.pg').first().locator('.feast .pic').count() === 1);
ok('the accent is the colour of the day (white, drawn gold)', (await page.locator('.pg').first().getAttribute('style')).includes('--acc:#e0bf6c'));
ok("today's events, in order", /4:00 PM[\s\S]*Altar Serving practice[\s\S]*7:15 PM[\s\S]*Basketball/.test(morning), morning);
ok('countdowns, soonest first', /5\s*days to Immaculate Conception[\s\S]*22\s*days to Christmas/.test(morning), morning);
ok('the weather', /44°/.test(morning) && /80% rain/.test(morning));
ok('unread texts show', /Unread texts \(1\)/i.test(morning) && /Don Granston/.test(morning));
await shot(page, '1-morning');

console.log('\nAn unread text opens, and only his own tap sends');
await page.click('.tx1');
await page.waitForTimeout(200);
ok('the chat opens', await page.locator('#chat.on').count() === 1);
ok('opening it is not a send', !posts.some((p) => p.path === '/api/send'));
await page.fill('#msg', 'Yes, see you at 1.');
await page.click('#chat .send');
await page.waitForTimeout(200);
const sent = posts.find((p) => p.path === '/api/send');
ok('Send posts exactly what he typed', sent && JSON.parse(sent.body).body === 'Yes, see you at 1.', sent);
await page.click('#chat [data-close]');

console.log('\nPray');
await page.keyboard.press('ArrowRight');
await page.waitForTimeout(600);
const pray = await page.locator('.pg').nth(1).innerText();
ok('his meditation', /typed in from the photos/.test(pray));
ok('the morning offering', /Immaculate Heart of Mary/.test(pray));
ok('no mysteries list (Mikey: he knows them)', !/Mysteries/.test(pray));
ok("a painting of the day, captioned", /Madonna and Child/.test(pray) && /Carlo Crivelli/.test(pray), pray);
await shot(page, '2-pray');
await page.keyboard.press('ArrowRight');
await page.waitForTimeout(600);
await shot(page, '3-coming-up');
ok('Coming up has a different painting', /Mantegna/.test(await page.locator('.pg').nth(2).innerText()));
ok('Coming up lists the next days', /Tomorrow[\s\S]*Basketball[\s\S]*Altar Serving/.test(await page.locator('.pg').nth(2).innerText()));
ok('no page errors', errs.length === 0, errs);
await page.close();

console.log('\nNo unread texts: no box at all');
({ page, errs } = await open([], new Date('2026-12-03T07:10:00-08:00'), true));
ok('the texts section is left out', !/Unread texts/i.test(await page.locator('.pg').first().innerText()));
ok('no painting: the Advent wreath is drawn, week 1 lit', await page.locator('.pg').first().locator('.feast .art .flame').count() === 1);
await shot(page, '5-advent-no-painting');
await page.close();

console.log('\nNo saint portrait: a painting from the pool instead of the wreath');
({ page, errs } = await open([], new Date('2026-12-03T07:10:00-08:00'), true, true));
const fp = await page.locator('.pg').first().innerText();
ok('the pool painting fills the feast card, captioned', await page.locator('.pg').first().locator('.feast .pic').count() === 1 && /Gerard David/.test(fp), fp);
await shot(page, '6-feast-pool-painting');
await page.close();

console.log('\nThe alarm');
({ page, errs } = await open([], new Date('2026-12-03T05:40:00-08:00')));
await page.evaluate(() => { HTMLMediaElement.prototype.play = function () { window.__played = (window.__played || 0) + 1; return Promise.resolve(); }; });
await page.clock.runFor(8 * 60000);
await page.waitForTimeout(200);
ok('the sunrise glow starts before it rings', await page.locator('#sunrise.on').count() === 1);
await page.clock.runFor(13 * 60000);
await page.waitForTimeout(300);
ok('at 6:00 it rings, with the feast', await page.locator('#alarm.on').count() === 1 && /St\. Francis Xavier/.test(await page.locator('#alarm').innerText()));
ok('and plays the sound', await page.evaluate(() => window.__played) === 1);
await shot(page, '7-alarm');
await page.click('[data-alsnooze]');
await page.waitForTimeout(100);
ok('Snooze quiets it', await page.locator('#alarm.on').count() === 0);
await page.clock.runFor(9 * 60000 + 6000);
await page.waitForTimeout(200);
ok('and it rings again 9 minutes later', await page.locator('#alarm.on').count() === 1);
await page.click('[data-alstop]');
await page.waitForTimeout(100);
ok('Stop ends it on the Morning page', await page.locator('#alarm.on').count() === 0 && /translateX\(0/.test(await page.locator('#track').evaluate((el) => el.style.transform)));
await page.reload();
await page.waitForTimeout(400);
ok('a reload in the same minute does not ring it again', await page.locator('#alarm.on').count() === 0);
ok('no page errors', errs.length === 0, errs);
await page.close();

console.log('\n9 PM: the night page');
({ page, errs, posts } = await open([], new Date('2026-12-03T20:59:30-08:00')));
await page.clock.runFor(60000);
await page.waitForTimeout(700);
const x = await page.locator('#track').evaluate((el) => el.style.transform);
ok('at 9 it turns to the night page', /-300vw/.test(x), x);
const night = await page.locator('.pg').nth(3).innerText();
ok('night prayers', /Act of Contrition/i.test(night) && /Visit, we beseech Thee/.test(night));
ok("tomorrow's feast and events", /St\. Peter Chrysologus/.test(night) && /6:30 PM/.test(night));
ok('says when the screen comes back', /Screen comes on at 5:00 AM/.test(night));
ok("and tomorrow's alarm", /Alarm 6:30 AM/.test(night), night);
await shot(page, '4-night');
await page.click('[data-goodnight]');
await page.waitForTimeout(100);
ok('Goodnight turns it black', await page.locator('#dark.on').count() === 1);
await page.click('#dark');
await page.waitForTimeout(100);
ok('a tap peeks at it', await page.locator('#dark.on').count() === 0);
await page.clock.runFor(90000);
await page.waitForTimeout(100);
ok('and it goes black again a minute later', await page.locator('#dark.on').count() === 1);
await page.clock.runFor(8 * 3600000);
await page.waitForTimeout(700);
ok('at 5 AM it wakes on Morning', await page.locator('#dark.on').count() === 0 && /-0vw|translateX\(0/.test(await page.locator('#track').evaluate((el) => el.style.transform)));
await page.close();

console.log('\nSetup saves to the server');
({ page, errs, posts } = await open([], new Date('2026-12-03T07:10:00-08:00')));
await page.locator('[data-setup]').first().click();
await page.click('[data-cadd]');
await page.locator('[data-cn="2"]').fill('Trip');
await page.locator('[data-cd="2"]').fill('2027-01-15');
await page.fill('#hide', 'Rosary\nMorning prayer');
await page.locator('[data-al="1"]').fill('05:45');
await page.click('[data-alcopy]');
await page.click('[data-snd="chime"]');
await page.click('[data-done]');
await page.waitForTimeout(300);
const save = posts.filter((p) => p.path === '/api/wall' && p.method === 'POST').pop();
const b = save && JSON.parse(save.body);
ok('the new countdown is saved', b && b.countdowns.some((c) => c.name === 'Trip' && c.date === '2027-01-15'), b);
ok('the hide list is saved', b && b.hide.join() === 'Rosary,Morning prayer', b && b.hide);
ok('the alarm times are saved, Monday copied to the weekdays', b && b.alarm.days.join() === ',05:45,05:45,05:45,05:45,05:45,', b && b.alarm);
ok('with the sound he picked', b && b.alarm.sound === 'chime');

console.log('\nThe sound test');
({ page, errs } = await open([], new Date('2026-12-03T07:10:00-08:00')));
// Records what would play, and checks each sound is a real, decodable WAV.
await page.evaluate(() => { window.__srcs = []; HTMLMediaElement.prototype.play = function () { window.__srcs.push(this.src); return Promise.resolve(); }; });
await page.locator('[data-setup]').first().click();
for (const kind of ['bells', 'chime', 'beep']) {
  await page.click('[data-snd="' + kind + '"]');
  await page.waitForTimeout(100);
}
const decoded = await page.evaluate(async () => {
  const ctx = new OfflineAudioContext(1, 22050, 22050), out = [];
  for (const src of window.__srcs) {
    const buf = await ctx.decodeAudioData(await (await fetch(src)).arrayBuffer());
    let peak = 0; const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
    out.push({ secs: +buf.duration.toFixed(1), peak: +peak.toFixed(2) });
  }
  return out;
});
ok('tapping each sound plays it', decoded.length === 3, decoded);
ok('each is a real sound, not silence', decoded.every((d) => d.secs >= 1.5 && d.peak > 0.2), decoded);
ok('a preview stops on its own', await (async () => { await page.clock.runFor(5000); return page.evaluate(() => document.querySelectorAll('#alarm.on').length === 0); })());
await page.click('[data-alsoon]');
await page.click('[data-done]');
await page.waitForTimeout(200);
ok('not yet', await page.locator('#alarm.on').count() === 0);
await page.clock.runFor(65000);
await page.waitForTimeout(200);
ok('Test in 1 minute rings with no tap', await page.locator('#alarm.on').count() === 1);
await page.click('[data-alstop]');
await page.close();

console.log('\nA new version reloads by itself');
globalThis.__build = 'one';
({ page, errs } = await open([], new Date('2026-12-03T07:10:00-08:00')));
const loads = globalThis.__loads;
await page.clock.runFor(11 * 60000);
await page.waitForTimeout(200);
ok('same build: no reload', globalThis.__loads === loads);
globalThis.__build = 'two';
await page.clock.runFor(10 * 60000);
await page.waitForTimeout(600);
ok('new build: it reloads itself', globalThis.__loads === loads + 1);
ok('no page errors', errs.length === 0, errs);
ok('the old rosary section is saved as the painting', b && b.pages[1].s.join() === 'meditation,morning,art', b && b.pages[1]);
ok('no page errors', errs.length === 0, errs);

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
