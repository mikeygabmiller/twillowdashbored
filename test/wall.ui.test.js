// The wall screen (public/wall.html) on a 1280x800 frame: the Morning page
// with the 1962 feast and its picture, Pray with his meditation, the night
// page from 9 PM to 5 AM, Goodnight, the unread texts (and nothing when there
// are none), and his setup saved to the server. Set WALL_SHOTS=<dir> to also
// save a screenshot of each page.
//
//   node test/wall.ui.test.js
import { ok, setup, homeSetup, open, shot, finish } from './wall.helper.mjs';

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
ok('night prayers', /St\. Michael/i.test(night) && /Alma Redemptoris/i.test(night) && /Act of Contrition/i.test(night) && /Visit, we beseech Thee/.test(night));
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
ok('and says how many days running', /3 days in a row/.test(await page.locator('#toast').innerText()));
ok('then the home screen, with the tick in place of the button', await page.locator('#home.on').count() === 1 && /✓\s*Morning prayers · 3 days in a row/.test(await page.locator('#home').innerText()));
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
ok('a candle, the first night prayer', await page.locator('#home .ncand svg').count() === 1 && /Act of Contrition/i.test(nt) && !/Look back/i.test(nt), nt);
ok("tomorrow's saint, event and alarm", /Tomorrow · St\. Peter Chrysologus/.test(nt) && /6:30 PM · Maddy/.test(nt) && /Alarm 6:30 AM/.test(nt), nt);
const fitsN = await page.evaluate(() => { const el = document.querySelector('#home .npr .pt'); return el.scrollHeight <= el.clientHeight + 2; });
ok('the prayer fits, nothing cut off', fitsN);
await shot(page, '12-night-home');
await page.clock.runFor(6 * 60000);
await page.waitForTimeout(150);
ok('it waits for him: no timer moves it on', /Act of Contrition/i.test(await page.locator('#home .npr').innerText()));
const next = async () => { await page.click('#home [data-nnext]'); await page.waitForTimeout(80); return page.locator('#home .npr').innerText(); };
const fitsNow = () => page.evaluate(() => { const el = document.querySelector('#home .npr .pt'); return el.scrollHeight <= el.clientHeight + 2; });
ok('Next: St. Michael', /defend us in battle/.test(await next()) && await fitsNow());
await shot(page, '12a-night-michael');
ok('a tap on the prayer moves on too', await (async () => { await page.locator('#home .npr').click(); await page.waitForTimeout(80); return /my guardian dear/.test(await page.locator('#home .npr').innerText()); })());
ok('Back goes back', await (async () => { await page.click('#home [data-nback]'); await page.waitForTimeout(80); return /defend us in battle/.test(await page.locator('#home .npr').innerText()); })());
await next();
ok('Visit, we beseech Thee', /Visit, we beseech Thee/.test(await next()));
const anthem = await next();
ok("Our Lady's anthem for Advent", /Alma Redemptoris Mater/i.test(anthem) && /hear thou thy people's cry/.test(anthem) && await fitsNow(), anthem);
await shot(page, '12c-night-anthem');
const ntSaints = await next();
ok('the saints come before the last night prayer: three of them', /Ask the saints/i.test(ntSaints) && (ntSaints.match(/please help me to/g) || []).length === 3, ntSaints);
ok('and they fit', await page.evaluate(() => { const el = document.querySelector('#home .npr .pt'); return el.scrollHeight <= el.clientHeight + 2; }));
ok("without running into tomorrow's lines", await page.evaluate(() => document.querySelector('#home .npr .pt').getBoundingClientRect().bottom <= document.querySelector('#home .br').getBoundingClientRect().top),
  await page.evaluate(() => [document.querySelector('#home .npr .pt').getBoundingClientRect().bottom, document.querySelector('#home .br').getBoundingClientRect().top]));
ok('different saints at night than in the morning', !ntSaints.split(/\n/).some((l) => /^St\./.test(l) && amSaints.includes(l.split(',')[0] + ',')), ntSaints);
await shot(page, '12b-night-saints');
ok('then Into Thy hands', /Into Thy hands/.test(await next()));
await page.locator('#home .npr').click(); await page.waitForTimeout(80);
ok('tapping past the end does not finish it', await page.locator('#dark.on').count() === 0 && !posts.some((p) => /finished/.test(p.body || '')));
await shot(page, '12d-night-last');
await page.click('#home [data-ndone]');
await page.waitForTimeout(200);
const pmFin = posts.find((p) => /finished/.test(p.body || ''));
ok('Amen, goodnight saves the night', pmFin && JSON.parse(pmFin.body).finished.kind === 'pm' && JSON.parse(pmFin.body).finished.date === '2026-12-03', pmFin);
ok('and turns it black', await page.locator('#dark.on').count() === 1);
await page.clock.runFor(8 * 3600000);
await page.waitForTimeout(500);
ok('at 5 AM the morning prayers are on the screen, no tap', await page.locator('#dark.on').count() === 0 && await page.locator('#steps.on').count() === 1 && /Morning offering/i.test(await page.locator('#steps').innerText()));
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

await finish();
