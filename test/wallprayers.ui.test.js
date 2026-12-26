// The wall screen, second half: after midnight, touch, morning prayers waiting on
// the screen, the night's count, and Our Lady's anthem by season.
//
//   node test/wallprayers.ui.test.js
import { ok, homeSetup, open, shot, finish } from './wall.helper.mjs';

let page, errs, posts;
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

console.log('\nMorning prayers wait on the screen until he prays or skips them');
globalThis.__setup = homeSetup; globalThis.__wait = 1;
({ page, errs, posts } = await open([], new Date('2026-12-03T08:10:00-08:00')));
await page.waitForTimeout(200);
let mw = await page.locator('#steps').innerText();
ok('no alarm, no tap: the first prayer is there', await page.locator('#steps.on').count() === 1 && /Morning offering/i.test(mw), mw);
ok('with the time, and his days in a row', /8:10/.test(mw) && /2 days in a row/i.test(mw), mw);
await shot(page, '15-morning-waiting');
await page.clock.runFor(60 * 60000); await page.waitForTimeout(100);
ok('still there an hour later', await page.locator('#steps.on').count() === 1);
await page.click('[data-sn]'); await page.waitForTimeout(80);
await page.clock.runFor(22 * 60000); await page.waitForTimeout(100);
ok('left halfway, it goes back to the first one', /Morning offering/i.test(await page.locator('#steps h1').innerText()));
await page.click('[data-sx]'); await page.waitForTimeout(100);
await page.clock.runFor(10 * 60000); await page.waitForTimeout(100);
ok('Skip puts it away for the day', await page.locator('#steps.on').count() === 0 && await page.locator('#home.on').count() === 1);
ok('and leaves the button', await page.locator('#home [data-am]').count() === 1);
ok('a skip is not counted as prayed', !posts.some((p) => /finished/.test(p.body || '')));
ok('no page errors', errs.length === 0, errs);
await page.close();
({ page, errs } = await open([], new Date('2026-12-03T11:58:00-08:00')));
await page.waitForTimeout(150);
ok('before noon it waits', await page.locator('#steps.on').count() === 1);
await page.clock.runFor(25 * 60000); await page.waitForTimeout(100);
ok('after noon it makes way for the painting', await page.locator('#steps.on').count() === 0 && await page.locator('#home.on').count() === 1);
await page.close();
globalThis.__wait = 0;

console.log('\nTo bed after midnight, with no Wi-Fi');
globalThis.__setup = Object.assign({}, homeSetup, { done: { am: [], pm: ['2026-11-30', '2026-12-01'] } });
({ page, errs, posts } = await open([], new Date('2026-12-03T00:40:00-08:00')));
ok('it is still the night of the 2nd', /2 nights in a row/.test(await page.locator('#home .npr').innerText()), await page.locator('#home .npr').innerText());
for (let i = 0; i < 6; i++) { await page.click('#home [data-nnext]'); await page.waitForTimeout(60); }
globalThis.__down = 1;
await page.click('#home [data-ndone]'); await page.waitForTimeout(150);
ok('12:40 AM counts for the evening before', /3 nights in a row/.test(await page.locator('#toast').innerText()), await page.locator('#toast').innerText());
globalThis.__down = 0; posts.length = 0;
await page.clock.runFor(125000); await page.waitForTimeout(200);
const late2 = posts.find((p) => /finished/.test(p.body || ''));
ok('and is saved once the Wi-Fi is back', late2 && JSON.parse(late2.body).finished.date === '2026-12-02', late2);
ok('no page errors', errs.length === 0, errs);
await page.close();

console.log("\nOur Lady's anthem changes with the season");
globalThis.__setup = homeSetup;
for (const [night, want] of [['2026-11-27', 'Salve Regina'], ['2026-11-28', 'Alma Redemptoris'], ['2027-02-01', 'Alma Redemptoris'], ['2027-02-02', 'Ave Regina'], ['2027-03-26', 'Ave Regina'], ['2027-03-27', 'Regina Caeli'], ['2027-05-21', 'Regina Caeli'], ['2027-05-22', 'Salve Regina']]) {
  ({ page, errs } = await open([], new Date(night + 'T22:00:00' + (night > '2027-03-14' && night < '2027-11' ? '-07:00' : '-08:00'))));
  for (let i = 0; i < 4; i++) { await page.click('#home [data-nnext]'); await page.waitForTimeout(40); }
  const t = await page.locator('#home .npr h3').innerText();
  ok(night + ': ' + want, new RegExp('^' + want, 'i').test(t) && await page.evaluate(() => { const el = document.querySelector('#home .npr .pt'); return el.scrollHeight <= el.clientHeight + 2; }), t);
  await page.close();
}
globalThis.__setup = null;

await finish();
