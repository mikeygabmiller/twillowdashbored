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

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium' });
async function open(texts, time, noImg, feastArt) {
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
        const body = JSON.parse(req.postData() || '{}'), base = globalThis.__setup || setup, next = Object.assign({}, base, body);
        if (body.finished) { next.done = { am: base.done.am.concat([body.finished.date]), pm: [] }; delete next.finished; }
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, setup: next }) });
      }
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
await page.evaluate(() => {
  HTMLMediaElement.prototype.play = function () { window.__played = (window.__played || 0) + 1; window.__aud = this; return Promise.resolve(); };
  // Fully Kiosk's JavaScript interface, recording what the page sets the media volume to.
  window.__vol = 40; window.__vols = [];
  window.fully = { getAudioVolume: () => window.__vol, setAudioVolume: (v, st) => { window.__vols.push([v, st]); window.__vol = v; } };
});
await page.clock.runFor(8 * 60000);
await page.waitForTimeout(200);
ok('the sunrise glow starts before it rings', await page.locator('#sunrise.on').count() === 1);
await page.clock.runFor(13 * 60000);
await page.waitForTimeout(300);
ok('at 6:00 it rings, with the feast', await page.locator('#alarm.on').count() === 1 && /St\. Francis Xavier/.test(await page.locator('#alarm').innerText()));
ok('and plays the sound', await page.evaluate(() => window.__played) === 1);
ok('it starts loud enough to hear (60%, not 15%)', await page.evaluate(() => window.__aud.volume) >= 0.6, await page.evaluate(() => window.__aud.volume));
ok("and turns the frame's media volume all the way up", JSON.stringify(await page.evaluate(() => window.__vols)) === '[[100,3]]', await page.evaluate(() => window.__vols));
await page.clock.runFor(21000);
await page.waitForTimeout(100);
ok('full volume within 20 seconds', await page.evaluate(() => window.__aud.volume) === 1, await page.evaluate(() => window.__aud.volume));
await shot(page, '7-alarm');
await page.click('[data-alsnooze]');
await page.waitForTimeout(100);
ok('Snooze quiets it', await page.locator('#alarm.on').count() === 0);
ok("and puts the frame's volume back where it was", await page.evaluate(() => window.__vol) === 40, await page.evaluate(() => window.__vols));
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
ok('each is made at full strength (peak near 1, not 0.5)', decoded.every((d) => d.peak >= 0.9 && d.peak <= 1), decoded);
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

// ---- The home screen and the day's flow ----
const homeSetup = Object.assign({}, setup, { flow: { glance: true, idle: 3, steps: true }, done: { am: ['2026-12-01', '2026-12-02'], pm: [] } });
globalThis.__setup = homeSetup;

console.log('\nThe home screen, 7:10 AM: the painting, read from bed');
({ page, errs, posts } = await open([{ phone: '+14255551234', name: 'Don Granston', body: 'Are we still on for Saturday?', ts: 1 }], new Date('2026-12-03T07:10:00-08:00')));
ok('it starts on the home screen', await page.locator('#home.on').count() === 1);
const home = await page.locator('#home').innerText();
ok('the painting fills the screen', await page.locator('#home .kb').evaluate((el) => { const r = el.getBoundingClientRect(); return r.width >= 1280 && r.height >= 800; }));
const clockPx = await page.locator('#home .gc').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
ok('the clock is huge (as big as the alarm screen)', clockPx >= 200, clockPx);
ok('no boxes on it', await page.locator('#home .c').count() === 0);
ok('the time, the date and the saint', /7:10/.test(home) && /Thursday, December 3/i.test(home) && /St\. Francis Xavier/.test(home), home);
ok('the weather, with when it rains', /44° Light rain/.test(home) && /Rain from 2 PM to 5 PM/.test(home), home);
ok('the next event, then the one after', /4:00 PM · Altar Serving practice/.test(home) && /Then 7:15 PM Maddy/.test(home), home);
ok('the unread text', /1 unread text/.test(home) && /Don Granston/.test(home));
ok('a Morning prayers button, before he has prayed them', await page.locator('#home [data-am]').count() === 1);
const accS = await page.locator('#home').evaluate((el) => el.style.getPropertyValue('--accS').replace(/\s/g, ''));
ok('the gradient carries the colour of the day', accS.startsWith('rgba(224,191,108'), accS);
await shot(page, '8-home');

console.log('\nA tap opens the pages, and it comes back when he leaves it');
await page.locator('#home .gc').click();
await page.waitForTimeout(150);
ok('the pages show', await page.locator('#home.on').count() === 0);
await page.clock.runFor(2 * 60000);
await page.waitForTimeout(100);
ok('still on the pages after 2 minutes', await page.locator('#home.on').count() === 0);
await page.clock.runFor(70000);
await page.waitForTimeout(100);
ok('back to the home screen after 3 idle minutes', await page.locator('#home.on').count() === 1);
const kbBefore = await page.locator('#home .kb').evaluate((el) => { el.__mark = 1; return 1; });
await page.clock.runFor(125000);
await page.waitForTimeout(200);
ok('the 2-minute refresh leaves the painting (its drift never jumps)', await page.locator('#home .kb').evaluate((el) => el.__mark === 1));
ok('the unread text opens the text, not the pages', await (async () => { await page.locator('#home .q.tx').click(); await page.waitForTimeout(200); return page.locator('#chat.on').count(); })() === 1);
await page.click('#chat [data-close]');
ok('no page errors', errs.length === 0, errs);
await page.close();

console.log('\nThe alarm opens the morning prayers, a step at a time');
({ page, errs, posts } = await open([], new Date('2026-12-03T05:59:30-08:00')));
await page.evaluate(() => { HTMLMediaElement.prototype.play = function () { return Promise.resolve(); }; });
await page.clock.runFor(40000);
await page.waitForTimeout(200);
await page.click('[data-alstop]');
await page.waitForTimeout(300);
ok('Stop opens the prayers', await page.locator('#steps.on').count() === 1);
let st = await page.locator('#steps').innerText();
ok('first, the morning offering, in full', /Morning offering/.test(st) && /intentions of the Holy Father\. Amen\./.test(st), st);
const offPx = await page.locator('#steps .pt').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
ok('in big print', offPx >= 30, offPx);
await shot(page, '9-steps-offering');
await page.click('[data-sn]');
await page.waitForTimeout(150);
st = await page.locator('#steps').innerText();
ok('then his meditation', /typed in from the photos/.test(st), st);
const fits = await page.evaluate(() => { const el = document.querySelector('#steps .pt'); return el.scrollHeight <= el.clientHeight + 2; });
ok('nothing cut off', fits);
await shot(page, '10-steps-meditation');
// Through the meditation's pages to the saints.
for (let i = 0; i < 6 && !/Ask the saints/.test(await page.locator('#steps h1').innerText()); i++) { await page.click('[data-sn]'); await page.waitForTimeout(120); }
st = await page.locator('#steps .pt').innerText();
ok('then three saints to ask for help', (st.match(/please help me to/g) || []).length === 3 && /^St\. /.test(st.trim()), st);
ok('the saints fit, nothing cut off', await page.evaluate(() => { const el = document.querySelector('#steps .pt'); return el.scrollHeight <= el.clientHeight + 2; }));
const amSaints = st;
await shot(page, '10b-steps-saints');
for (let i = 0; i < 6 && !/Start the day/.test(await page.locator('#steps .sf').innerText()); i++) { await page.click('[data-sn]'); await page.waitForTimeout(120); }
st = await page.locator('#steps').innerText();
ok('then the day', /St\. Francis Xavier/.test(st) && /Rain from 2 PM/.test(st) && /Altar Serving practice/.test(st), st);
await shot(page, '11-steps-today');
await page.click('[data-sn]');
await page.waitForTimeout(300);
const fin = posts.find((p) => p.path === '/api/wall' && /finished/.test(p.body || ''));
ok('finishing saves today as done', fin && JSON.parse(fin.body).finished.date === '2026-12-03' && JSON.parse(fin.body).finished.kind === 'am', fin);
ok('and says how many days running', /3 days running/.test(await page.locator('#toast').innerText()));
ok('then the home screen, with the tick in place of the button', await page.locator('#home.on').count() === 1 && /✓\s*Morning prayers · 3 days running/.test(await page.locator('#home').innerText()));
ok('no page errors', errs.length === 0, errs);
await page.close();

console.log('\nA long meditation is split into pages, never cut off');
globalThis.__med = Array.from({ length: 9 }, (_, i) => 'Paragraph ' + (i + 1) + '. ' + 'This sentence stands in for a long reading from the book, set in large print on the frame. '.repeat(3)).join('\n\n');
({ page, errs } = await open([], new Date('2026-12-03T07:10:00-08:00')));
await page.click('#home [data-am]');
await page.waitForTimeout(200);
await page.click('[data-sn]');
await page.waitForTimeout(150);
const medPages = [];
for (let i = 0; i < 12; i++) {
  const t = await page.locator('#steps .sb h1').innerText();
  if (!/of \d/.test(t)) break;
  medPages.push(await page.evaluate(() => { const el = document.querySelector('#steps .pt'); return { fits: el.scrollHeight <= el.clientHeight + 2, text: el.innerText }; }));
  await page.click('[data-sn]'); await page.waitForTimeout(100);
}
ok('it takes several pages', medPages.length >= 2, medPages.length);
ok('each page fits', medPages.every((p) => p.fits));
ok('every paragraph is there, in order', /Paragraph 1\.[\s\S]*Paragraph 9\./.test(medPages.map((p) => p.text).join('\n')));
ok('no page errors', errs.length === 0, errs);
await page.close();
globalThis.__med = null;

console.log('\n9 PM: the night version, prayers in turn');
({ page, errs, posts } = await open([], new Date('2026-12-03T20:59:30-08:00')));
await page.clock.runFor(36000);
await page.waitForTimeout(400);
ok('at 9 the home screen turns to night', await page.locator('#home.on.nt').count() === 1);
let nt = await page.locator('#home').innerText();
ok('a candle, the first night prayer', await page.locator('#home .ncand svg').count() === 1 && /Look back on the day/i.test(nt), nt);
ok("tomorrow's saint, event and alarm", /Tomorrow · St\. Peter Chrysologus/.test(nt) && /6:30 PM · Maddy/.test(nt) && /Alarm 6:30 AM/.test(nt), nt);
const fitsN = await page.evaluate(() => { const el = document.querySelector('#home .npr .pt'); return el.scrollHeight <= el.clientHeight + 2; });
ok('the prayer fits, nothing cut off', fitsN);
await shot(page, '12-night-home');
await page.clock.runFor(21000);
await page.waitForTimeout(150);
ok('after its time, the next prayer', /Act of Contrition/i.test(await page.locator('#home .npr').innerText()));
await page.locator('#home .npr').click();
await page.waitForTimeout(100);
ok('a tap moves on', /Visit, we beseech Thee/.test(await page.locator('#home .npr').innerText()));
await page.locator('#home .npr').click();
await page.waitForTimeout(100);
await page.locator('#home .npr').click();
await page.waitForTimeout(100);
const ntSaints = await page.locator('#home .npr').innerText();
ok('the saints come before the last night prayer: three of them', /Ask the saints/i.test(ntSaints) && (ntSaints.match(/please help me to/g) || []).length === 3, ntSaints);
ok('and they fit', await page.evaluate(() => { const el = document.querySelector('#home .npr .pt'); return el.scrollHeight <= el.clientHeight + 2; }));
ok("without running into tomorrow's lines", await page.evaluate(() => document.querySelector('#home .npr .pt').getBoundingClientRect().bottom <= document.querySelector('#home .br').getBoundingClientRect().top),
  await page.evaluate(() => [document.querySelector('#home .npr .pt').getBoundingClientRect().bottom, document.querySelector('#home .br').getBoundingClientRect().top]));
ok('different saints at night than in the morning', !ntSaints.split(/\n/).some((l) => /^St\./.test(l) && amSaints.includes(l.split(',')[0] + ',')), ntSaints);
await shot(page, '12b-night-saints');
await page.locator('#home .npr').click();
await page.waitForTimeout(100);
ok('then Into Thy hands', /Into Thy hands/.test(await page.locator('#home .npr').innerText()));
await page.click('#home [data-goodnight]');
await page.waitForTimeout(100);
ok('Goodnight turns it black', await page.locator('#dark.on').count() === 1);
await page.clock.runFor(8 * 3600000);
await page.waitForTimeout(500);
ok('at 5 AM, the painting home screen', await page.locator('#dark.on').count() === 0 && await page.locator('#home.on').count() === 1 && await page.locator('#home.on.nt').count() === 0);
ok('with Morning prayers waiting', await page.locator('#home [data-am]').count() === 1);
ok('no page errors', errs.length === 0, errs);
await page.close();

console.log('\nThe home screen can be turned off in setup');
({ page, errs, posts } = await open([], new Date('2026-12-03T07:10:00-08:00')));
await page.locator('#home .gc').click();
await page.locator('[data-setup]').first().click();
await page.click('[data-fg]');
await page.click('[data-fi]');
await page.click('[data-done]');
await page.waitForTimeout(300);
const fl = JSON.parse(posts.filter((p) => p.path === '/api/wall' && p.method === 'POST').pop().body).flow;
ok('saved off, with the idle time', fl && fl.glance === false && fl.idle === 5 && fl.steps === true, fl);
ok('and it goes away', await page.locator('#home.on').count() === 0);
await page.close();
globalThis.__setup = null;

console.log('\nOld pages: prayers shrink to fit instead of being cut off');
({ page, errs } = await open([], new Date('2026-12-03T07:10:00-08:00')));
const cut = await page.evaluate(() => [...document.querySelectorAll('.pg .prayer')].map((el) => {
  const box = getComputedStyle(el).overflowY === 'auto' ? el : el.parentNode; return box.scrollHeight <= box.clientHeight + 2; }));
ok('the offering and night prayers fit their cards', cut.length >= 2 && cut.every(Boolean), cut);
await page.close();

console.log('\nA warning before the meditation book runs out');
globalThis.__setup = homeSetup;
({ page, errs } = await open([], new Date('2026-12-03T07:10:00-08:00')));
await page.waitForTimeout(400);
ok('weeks of pages left: nothing said', !/Meditation book|meditation saved/.test(await page.locator('#home').innerText()));
await page.close();
globalThis.__medThrough = '2026-12-06';
({ page, errs } = await open([], new Date('2026-12-03T07:10:00-08:00')));
await page.waitForTimeout(400);
let bw = await page.locator('#home').innerText();
ok('three days left: the home screen says so, and what to do', /Meditation book: 3 days left/.test(bw) && /Send Claude photos of the next pages/.test(bw), bw);
await page.close();
globalThis.__medThrough = '2026-12-02';
({ page, errs } = await open([], new Date('2026-12-03T07:10:00-08:00')));
await page.waitForTimeout(400);
bw = await page.locator('#home').innerText();
ok('run out: it says none is saved for today', /No meditation saved for today/.test(bw), bw);
ok('no page errors', errs.length === 0, errs);
await page.close();
globalThis.__medThrough = '';
globalThis.__setup = null;

console.log('\nUp past midnight: it shows the day he is about to wake up to');
globalThis.__setup = homeSetup;
({ page, errs } = await open([], new Date('2026-12-03T00:40:00-08:00')));
let late = await page.locator('#home').innerText();
ok("today's saint, event and alarm, not the day after's", /Today · St\. Francis Xavier/.test(late) && /4:00 PM · Altar Serving practice/.test(late) && /Alarm 6:00 AM/.test(late) && !/Chrysologus|Tomorrow/.test(late), late);
ok('with the date in place of Tonight', /Thursday, December 3/i.test(late) && !/Tonight/i.test(late), late);
ok("and today's weather", /48°/.test(late), late);
await shot(page, '13-after-midnight');
ok('the Night page agrees', /TODAY · /i.test(await page.locator('.pg').nth(3).innerText()) && /St\. Francis Xavier/.test(await page.locator('.pg').nth(3).innerText()));
await page.close();
// Data fetched just before midnight: its "tomorrow" is the day that just began.
({ page, errs } = await open([], new Date('2026-12-04T00:01:00-08:00')));
late = await page.locator('#home').innerText();
ok('right at midnight, before the refresh, still the right day', /Today · St\. Peter Chrysologus/.test(late) && /Friday, December 4/i.test(late), late);
await page.close();

console.log('\nA touchscreen that is not very responsive');
({ page, errs, posts } = await open([], new Date('2026-12-03T10:00:00-08:00')));
const cdp = await page.context().newCDPSession(page);
const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' || type === 'touchCancel' ? [] : [{ x, y }] });
// A finger from one point to another, held `ms` on the page's clock.
async function finger(x, y, x2 = x, y2 = y, ms = 80, end = 'touchEnd') {
  await touch('touchStart', x, y);
  for (let i = 1; i <= 4; i++) await touch('touchMove', x + (x2 - x) * i / 4, y + (y2 - y) * i / 4);
  await page.clock.runFor(ms); await touch(end); await page.waitForTimeout(60);
}
const settle = () => page.clock.runFor(500);
const at = async () => +(await page.locator('#track').evaluate((el) => el.style.transform)).match(/-?(\d+)vw/)[1] / 100;
const mid = async (sel) => { const r = await page.locator(sel).boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2, r]; };
await finger(640, 200, 670, 210, 1500);
ok('a slow tap that slips 30 px still opens the pages', await page.locator('#home.on').count() === 0);
await settle();
const nav = await page.locator('#nav').innerText();
ok('every page has a button, by name', /Home[\s\S]*Morning[\s\S]*Pray[\s\S]*Coming up[\s\S]*Night/.test(nav), nav);
let [nx, ny, nr] = await mid('#nav [data-go="2"]');
ok('big enough to hit (60 px or taller)', nr.height >= 60, nr);
await finger(nx, ny, nx + 30, ny - 20, 1200);
ok('a sloppy tap on Coming up goes there', await at() === 2, await at());
ok('and its button lights up', await page.locator('#nav [data-go="2"].on').count() === 1);
await finger(900, 300, 830, 300, 60);
ok('a second touch straight after (a bounce) is ignored', await at() === 2, await at());
await settle();
await finger(700, 300, 780, 310, 2500);
ok('a short, slow swipe turns one page', await at() === 1, await at());
await settle();
await finger(700, 300, 620, 300, 100, 'touchCancel');
ok('so does one the frame loses halfway', await at() === 2, await at());
await settle();
await finger(700, 200, 710, 420, 200);
ok('up and down turns nothing', await at() === 2, await at());
await settle();
[nx, ny, nr] = await mid('#nav [data-go="0"]');
await finger(nx, nr.y - 20);
ok('a tap just above a button counts for it', await at() === 0, await at());
await settle();
await touch('touchStart', nx, ny);
ok('a ring shows the touch was felt, and the button dims', await page.locator('#felt.on').count() === 1 && await page.locator('#nav .hit').count() === 1);
await touch('touchEnd'); await page.waitForTimeout(60);
ok('and both let go', await page.locator('#felt.on').count() === 0 && await page.locator('.hit').count() === 0);
await settle();
await shot(page, '14-page-buttons');
const over = await page.evaluate(() => { const n = document.querySelector('#nav').getBoundingClientRect().top; return [...document.querySelectorAll('.pg .c')].filter((c) => c.getBoundingClientRect().bottom > n + 1).length; });
ok('the bar covers no card', over === 0, over);
[nx, ny] = await mid('#nav [data-home]');
await finger(nx, ny);
ok('Home goes back to the painting', await page.locator('#home.on').count() === 1);
await settle();
[nx, ny] = await mid('#home [data-am]');
await finger(nx, ny); await settle();
ok('Morning prayers opens by touch', await page.locator('#steps.on').count() === 1);
await finger(800, 400, 700, 400); await settle();
ok('a swipe moves to the next prayer', !/Morning offering/.test(await page.locator('#steps h1').innerText()));
for (let i = 0; i < 15; i++) { await finger(800, 400, 700, 400); await settle(); }
ok('but never finishes them by itself', await page.locator('#steps.on').count() === 1 && !posts.some((p) => /finished/.test(p.body || '')));
ok('no page errors', errs.length === 0, errs);
await page.close();

console.log('\nA busy day: whole rows, then how many more, nothing sliced');
globalThis.__busy = 1;
({ page, errs } = await open([1, 2, 3].map((i) => ({ phone: '+1425555123' + i, name: 'Don Granston', body: 'Saturday?', ts: i })), new Date('2026-12-03T10:00:00-08:00')));
await page.waitForTimeout(300);
const busy = await page.evaluate(() => { const p = document.querySelector('.pg'), s = p.querySelector('.side'); return { side: s.scrollHeight - s.clientHeight, cards: [...p.querySelectorAll('.side .c')].map((c) => c.scrollHeight - c.clientHeight), text: s.innerText }; });
ok('it fits, and says how many are left', busy.side <= 2 && busy.cards.every((d) => d <= 2) && /and \d+ more/.test(busy.text), busy);
ok('no page errors', errs.length === 0, errs);
await page.close();
globalThis.__busy = 0;

console.log('\nA near miss never sends a text');
({ page, errs, posts } = await open([{ phone: '+14255551234', name: 'Don Granston', body: 'Saturday?', ts: 1 }], new Date('2026-12-03T10:00:00-08:00')));
const cdp2 = await page.context().newCDPSession(page);
const tap2 = async (x, y) => { await cdp2.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await cdp2.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(100); await page.clock.runFor(500); };
await page.locator('#home .q.tx').tap(); await page.waitForTimeout(200); await page.clock.runFor(500);
await page.fill('#msg', 'Not yet');
let sb = await page.locator('#chat .send').boundingBox();
await tap2(sb.x + sb.width / 2, sb.y - 12);
ok('just above Send: nothing sent', !posts.some((p) => p.path === '/api/send'));
await tap2(sb.x + sb.width / 2, sb.y + sb.height / 2);
ok('on Send: sent once', posts.filter((p) => p.path === '/api/send').length === 1);
ok('no page errors', errs.length === 0, errs);
await page.close();
globalThis.__setup = null;

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
