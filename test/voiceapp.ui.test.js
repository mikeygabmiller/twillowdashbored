// The texting screen as an app he lives in (2026-12-22). test/gvoice.ui.test.js
// checks that /voice looks and acts like Google Voice; this one checks the parts
// you only notice on a bad signal or in a hurry: it opens on what was saved, a
// text shows the moment he sends it and is never lost or sent twice, search looks
// inside every text, and the phone's Back closes what's on top.
//
// Every section has its own little server (a "world") and runs beside the others.
import { chromium } from 'playwright-core';
import fs from 'fs';

const read = (p) => fs.readFileSync(new URL('../public/' + p, import.meta.url), 'utf8');
const FILES = { '/voice': ['voice.html', 'text/html'], '/app/app.js': ['app/app.js', 'application/javascript'], '/app/mail.js': ['app/mail.js', 'application/javascript'], '/app/app.css': ['app/app.css', 'text/css'] };
for (const k of Object.keys(FILES)) FILES[k].push(read(FILES[k][0]));
// His clock, whatever machine this runs on: in UTC, "tomorrow" was the wrong
// day every Pacific evening.
process.env.TZ = 'America/Los_Angeles';
const now = Date.now(), M = 60000, H = 60 * M, D = 24 * H;
const HOST = 'https://texting.test';
const DANA = '+14255550301', OLD = '+14255550303', NEW = '+14255550305', LONG = '+14255550306', ASK = '+14255550307', TAP = '+14255550308', LAND = '+14255550309';
const OPENERS = ['Sounds good.', "Hey, it's Mikey.", 'Thanks for the info!', 'Got it!', 'No problem!', 'Thanks for the photos!', 'Be there in 10.', 'Can I get the address?', 'Still on for tomorrow.', 'Glad to hear it!'];
const say = (dir, body, ago, more) => ({ dir, body, ts: now - ago, ...more });

function world(more = {}) {
  const threads = [
    { phone: DANA, name: 'Dana Fox', unread: 1, messages: [say('out', 'Hi Dana, it is Mikey', 3 * D), say('in', 'Do you do Subarus?', 2 * H), say('in', 'Can you do Saturday?', 10 * M)],
      suggested: { text: 'Saturday works. What time is good?', ts: now - 9 * M, by: 'claude' } },
    { phone: NEW, name: '', messages: [say('in', 'How much for an interior?', 3 * H)] },
    { phone: LONG, name: 'Jennifer & Mark Sunderland-Ortiz', messages: [say('in', 'Thank you!', 4 * H), say('out', 'You bet', 5 * H)] },
    { phone: ASK, name: 'Quinn', messages: Array.from({ length: 24 }, (_, i) => say(i % 2 ? 'out' : 'in', 'Line ' + i + ' of a long talk about the Tahoe and the third row seats', (30 - i) * H)).concat([say('in', 'So how much for the Tahoe?', H)]),
      needsYou: { question: 'What price for the Tahoe?', options: ['$409', '$449'], ts: now - H + 1000 } },
    { phone: TAP, name: 'Android Al', messages: [say('out', 'Be there in 25', 26 * H), say('in', '\u{1F44D} to \u201CBe there in 25\u201D', 25 * H),
      say('in', 'It is at www.example.com/a?b=1&c=2. Call my wife at (425) 555-0188, or email pat.lee@example.com!', 24 * H), say('out', 'Your total is $4095550123 (joking).', 23 * H)] },
    { phone: LAND, name: 'Lana', messages: [say('out', 'Still on for tomorrow?', 27 * H, { id: 'm9', status: 'undelivered', errorCode: 30006 }), say('out', 'I will call you', 26.9 * H)] },
    { phone: OLD, name: 'Old Archie', archived: true, messages: [say('in', 'It is a 2009 Forester', 90 * D + H), say('in', 'the whole back seat is moldy, can you help', 90 * D), say('out', 'I can, I use ozone for that', 89 * D)] },
  ];
  // send: ok | slow (held until release) | lost (it went, the answer didn't) | dead | stop
  return Object.assign({ threads, send: 'ok', down: false, posts: [], gets: [], held: [], style: { start: ['Hey', 'Great'], openers: OPENERS } }, more);
}
const row = (t) => { const m = t.messages[t.messages.length - 1] || {}; return { phone: t.phone, name: t.name, unread: t.unread || 0, archived: !!t.archived, optedOut: !!t.optedOut, lastTs: m.ts || 0, lastDir: m.dir, lastBody: m.body, appointmentAt: t.appointmentAt || null, quoteTotal: t.quoteTotal || null }; };
const release = (w) => { const h = w.held; w.held = []; h.forEach((f) => f()); };

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium' });
async function open(w, { path = '/voice', ctx, touch = false, width = 384, height = 749, setup } = {}) {
  ctx = ctx || await browser.newContext({ viewport: { width, height }, isMobile: touch, hasTouch: touch, timezoneId: 'America/Los_Angeles' });
  const page = await ctx.newPage(), errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.route('**/*', async (route) => {
    const req = route.request(), u = new URL(req.url()), p = u.pathname;
    const json = (o) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) }).catch(() => {});
    if (u.origin !== HOST) return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    if (FILES[p]) return route.fulfill({ status: 200, contentType: FILES[p][1], body: FILES[p][2] });
    if (p === '/') return route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>main app</title>main app' });
    if (!p.startsWith('/api/')) return route.fulfill({ status: 200, contentType: 'text/plain', body: '' });
    if (w.down) return route.abort();
    const b = req.method() === 'POST' ? JSON.parse(req.postData() || '{}') : null;
    if (b) w.posts.push({ path: p, body: b }); else w.gets.push(p + u.search);
    const find = (ph) => w.threads.find((t) => t.phone === ph) || (w.threads.push({ phone: ph, name: '', messages: [] }), w.threads[w.threads.length - 1]);
    if (p === '/api/ai/style') return json({ ok: true, style: w.style });
    if (p === '/api/threads') return json({ ok: true, threads: w.threads.filter((t) => t.messages.length).map(row) });
    if (p === '/api/calls') return json({ ok: true, calls: [], seenTs: now });
    if (p === '/api/thread') { const t = find(u.searchParams.get('phone')); if (!u.searchParams.get('peek')) t.unread = 0; return json({ ok: true, thread: t }); }
    if (p === '/api/search-texts') return w.noSearch ? route.fulfill({ status: 500, body: 'x' }) : json({ ok: true, chats: w.threads.map((t) => [t.phone, t.messages.map((m) => [m.ts, m.dir === 'out' ? 1 : 0, m.body])]), next: null });
    if (p === '/api/send') {
      const how = w.send, t = find(b.phone);
      if (how === 'dead') return route.abort();
      if (how === 'stop') return json({ ok: false, error: 'recipient_opted_out' });
      if (how === 'slow') await new Promise((r) => w.held.push(r));
      // The real server's rule: one id is only ever sent once.
      if (t.messages.some((m) => m.cid === b.cid)) return json({ ok: true, thread: t, already: true });
      w.sent = (w.sent || []).concat(b.body);
      t.messages.push({ dir: 'out', kind: 'manual', body: b.body, media: (b.media || []).map((x) => ({ url: x, type: 'image/jpeg' })), ts: Date.now(), cid: b.cid });
      t.suggested = t.needsYou = null; t.unread = 0;
      return how === 'lost' ? route.abort() : json({ ok: true, thread: t });
    }
    return json({ ok: true });
  });
  if (setup) await page.addInitScript(setup);
  await page.goto(HOST + path);
  await page.waitForTimeout(350);
  return { ctx, page, errs };
}
const wait = (page, fn, arg, ms = 6000) => page.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
const text = (page, sel) => page.locator(sel).innerText();
const openPane = (page) => page.evaluate(() => document.getElementById('gv').classList.contains('open'));

const sections = {
  'It opens on what was saved, signal or not': async (ok) => {
    const w = world(), a = await open(w);
    await a.page.locator(`[data-open="${DANA}"]`).click();
    await wait(a.page, () => /Drafted for you/.test(document.getElementById('sug').innerText));
    const kept = await a.page.evaluate(() => localStorage.getItem('gv-chats-v1') + localStorage.getItem('gv-saved-v1'));
    ok('the list and the chat he opened are kept on the phone', /Can you do Saturday/.test(kept) && /Old Archie/.test(kept));
    ok('a drafted reply is never kept (an old one would drop into the box)', !/What time is good/.test(kept));
    await a.page.close();
    w.down = true;
    const { page, errs } = await open(w, { ctx: a.ctx });
    ok('with no signal the list is there, not "Loading"', /Dana Fox/.test(await text(page, '#list')) && !/Loading/.test(await text(page, '#list')));
    await page.locator(`[data-open="${DANA}"]`).click();
    await page.waitForTimeout(80);
    ok('so is the chat, on its newest text', /Can you do Saturday/.test(await text(page, '#tl')) && await page.evaluate(() => { const t = document.getElementById('tl'); return t.scrollHeight - t.scrollTop - t.clientHeight < 5; }));
    ok('with an empty box', (await page.locator('#msg').inputValue()) === '');
    ok('it says there is no connection', await wait(page, () => document.getElementById('gv').classList.contains('offline')) && await page.locator('#pane .gv-net').isVisible());
    await page.locator('#paneBack').click();
    await page.locator(`[data-open="${NEW}"]`).click();
    await page.waitForTimeout(150);
    ok('a chat that was never opened says it will keep trying', /opens as soon as you're back online/.test(await text(page, '#tl')));
    w.down = false;
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    ok('the signal comes back and it fills in by itself', await wait(page, () => /How much for an interior/.test(document.getElementById('tl').innerText)) && !(await page.locator('#pane .gv-net').isVisible()));
    ok('no errors on the page', errs.length === 0, errs);
    await a.ctx.close();
  },

  'A drafted reply he never touched is not his draft': async (ok) => {
    const w = world(), { ctx, page } = await open(w, { path: '/voice?c=' + encodeURIComponent(DANA) });
    const box = () => page.locator('#msg').inputValue();
    await wait(page, () => /Drafted for you/.test(document.getElementById('sug').innerText));
    ok('it is in the box', (await box()) === 'Saturday works. What time is good?');
    await page.locator('#paneBack').click(); await page.waitForTimeout(150);
    ok('leaving does not mark the row as his Draft', !/Draft:/.test(await text(page, `[data-open="${DANA}"]`)));
    // They text again and the server writes a new one.
    w.threads[0].messages.push(say('in', 'Actually, Sunday?', 0)); w.threads[0].suggested = { text: "I'm off Sundays. How about Monday?", ts: now, by: 'claude' };
    await page.locator(`[data-open="${DANA}"]`).click();
    ok('so the new one takes its place', await wait(page, () => document.getElementById('msg').value === "I'm off Sundays. How about Monday?"), await box());
    await page.locator('#msg').fill("I'm off Sundays. How about Monday at 1?");
    await page.locator('#paneBack').click(); await page.waitForTimeout(150);
    ok('once he changes it, it is his, and it is kept', /Draft:\s*I'm off Sundays\. How about Monday at 1\?/.test(await text(page, `[data-open="${DANA}"]`)));
    await ctx.close();
  },

  'A text shows the moment he sends it': async (ok) => {
    const w = world({ send: 'slow' }), { ctx, page, errs } = await open(w, { path: '/voice?c=' + encodeURIComponent(DANA) });
    await page.locator('#msg').fill('Saturday at 8 works');
    await page.locator('#sendBtn').click();
    await page.waitForTimeout(60);
    ok('it is in the chat right away, marked Sending', /Saturday at 8 works/.test(await text(page, '#tl')) && /Sending/.test(await text(page, '#tl .gv-grp:last-child .gv-meta')));
    ok('the box is free for the next one, and the draft is answered', (await page.locator('#msg').inputValue()) === '' && !(await page.locator('#sug').isVisible()));
    await page.locator('#msg').fill('What is the address?');
    await page.locator('#sendBtn').click();
    await page.waitForTimeout(120);
    const sends = () => w.posts.filter((x) => x.path === '/api/send');
    ok('the second waits its turn, so they arrive in order', sends().length === 1, sends().length);
    release(w); await page.waitForTimeout(200); release(w);
    ok('both go, and the newest shows its time', await wait(page, () => { const m = document.querySelectorAll('#tl .gv-meta'); return m.length === 1 && /[AP]M/.test(m[0].innerText); }), await text(page, '#tl'));
    ok('in the order he sent them, once each', w.sent.join('|') === 'Saturday at 8 works|What is the address?' && (await page.locator('#tl .gv-b', { hasText: 'What is the address?' }).count()) === 1, w.sent);
    ok('each carries its own id', new Set(sends().map((x) => x.body.cid)).size === 2);
    ok('nothing is left waiting on the phone', (await page.evaluate(() => localStorage.getItem('gv-outbox'))) === null);
    ok('the send reads the chat itself, no second write', !w.posts.some((x) => x.path === '/api/read'));
    await page.locator('#paneBack').click();
    await page.waitForTimeout(150);
    ok('its row in the list says what he sent', /You: What is the address\?/.test(await text(page, `[data-open="${DANA}"]`)));
    ok('no errors on the page', errs.length === 0, errs);
    await ctx.close();
  },

  'The answer gets lost on the way back': async (ok) => {
    const w = world({ send: 'lost' }), { ctx, page } = await open(w, { path: '/voice?c=' + encodeURIComponent(DANA) });
    await page.locator('#msg').fill('On my way');
    await page.locator('#sendBtn').click();
    ok('it looks before it says anything, finds the text went, and leaves it', await wait(page, () => { const m = document.querySelector('#tl .gv-grp:last-child .gv-meta'); return m && /[AP]M/.test(m.innerText); }) && !/Not sent/.test(await text(page, '#tl')));
    ok('sent once', w.sent.length === 1 && w.posts.filter((x) => x.path === '/api/send').length === 1);
    await ctx.close();
  },

  'It never left the phone': async (ok) => {
    const w = world({ send: 'dead' }), { ctx, page, errs } = await open(w, { path: '/voice?c=' + encodeURIComponent(DANA) });
    await page.locator('#msg').fill('Be there at 1');
    await page.locator('#sendBtn').click();
    ok('it says so under the text', await wait(page, () => /Not sent\. Tap to try again/.test(document.getElementById('tl').innerText)));
    w.send = 'ok';
    await page.locator('#msg').fill('Second one');
    await page.locator('#sendBtn').click();
    await wait(page, () => /Second one/.test(document.getElementById('tl').innerText) && !/Sending/.test(document.getElementById('tl').innerText));
    ok('a good text after it does not hide that', (await page.locator('#tl .gv-meta .err').count()) === 1);
    await page.locator('#paneBack').click();
    await page.waitForTimeout(150);
    ok('the list says so too', /Not sent: Be there at 1/.test(await text(page, `[data-open="${DANA}"]`)), await text(page, `[data-open="${DANA}"]`));
    await page.locator(`[data-open="${DANA}"]`).click();
    await page.waitForTimeout(200);
    await page.locator('#tl .err').click();
    ok('a tap offers Try again, Edit and Delete', (await page.locator('#pop button').allInnerTexts()).join() === 'Try again,Edit,Delete');
    await page.locator('#pop button', { hasText: 'Try again' }).click();
    ok('Try again sends it', await wait(page, () => !/Not sent|Sending/.test(document.getElementById('tl').innerText)) && w.sent.join('|') === 'Second one|Be there at 1', w.sent);
    const ids = w.posts.filter((x) => x.path === '/api/send' && x.body.body === 'Be there at 1').map((x) => x.body.cid);
    ok('under the id it had, so it can never go twice', ids.length === 2 && !!ids[0] && ids[0] === ids[1], ids);

    w.send = 'dead';
    await page.locator('#msg').fill('Typo hree');
    await page.locator('#sendBtn').click();
    await wait(page, () => /Not sent/.test(document.getElementById('tl').innerText));
    await page.locator('#tl .err').click();
    await page.locator('#pop button', { hasText: 'Edit' }).click();
    await page.waitForTimeout(80);
    ok('Edit puts it back in the box', (await page.locator('#msg').inputValue()) === 'Typo hree' && !/Not sent/.test(await text(page, '#tl')));
    w.send = 'stop';
    await page.locator('#sendBtn').click();
    ok('a person who texted STOP gets the reason in words', await wait(page, () => /They texted STOP/.test(document.getElementById('tl').innerText)));
    ok('no errors on the page', errs.length === 0, errs);
    await ctx.close();
  },

  'The app is closed in the middle of a send': async (ok) => {
    const w = world({ send: 'slow' }), a = await open(w, { path: '/voice?c=' + encodeURIComponent(DANA) });
    await a.page.locator('#msg').fill('See you at 1');
    await a.page.locator('#sendBtn').click();
    await a.page.waitForTimeout(100);
    release(w); await a.page.close();
    w.send = 'ok';
    const b = await open(w, { ctx: a.ctx, path: '/voice?c=' + encodeURIComponent(DANA) });
    ok('next time, a text that made it is just there', await wait(b.page, () => /See you at 1/.test(document.getElementById('tl').innerText) && !/Sending|Not sent/.test(document.getElementById('tl').innerText)));
    ok('and was not sent again', w.sent.length === 1 && (await b.page.locator('#tl .gv-b', { hasText: 'See you at 1' }).count()) === 1);
    w.send = 'dead';
    await b.page.locator('#msg').fill('Running late');
    await b.page.evaluate(() => { document.getElementById('sendBtn').click(); });
    await b.page.close();
    const c = await open(w, { ctx: a.ctx });
    ok('one that did not is marked, in the list', await wait(c.page, (p) => /Not sent: Running late/.test(document.querySelector('[data-open="' + p + '"]').innerText), DANA), await text(c.page, `[data-open="${DANA}"]`));
    ok('and nothing resends itself', w.sent.length === 1);
    await a.ctx.close();
  },

  'A text the carrier turned away': async (ok) => {
    const w = world(), { ctx, page } = await open(w, { path: '/voice?c=' + encodeURIComponent(LAND) });
    ok('Not delivered says why, in words', /Not delivered/.test(await text(page, '#tl')) && /looks like a landline/.test(await text(page, '#tl')));
    await page.locator('#tl .err').click();
    ok('a tap offers to send it again or call', (await page.locator('#pop button').allInnerTexts()).join() === 'Send it again,Call instead');
    await page.locator('#pop button', { hasText: 'Call instead' }).click();
    await page.waitForTimeout(100);
    ok('Call instead rings them', w.posts.some((x) => x.path === '/api/call' && x.body.phone === LAND));
    await ctx.close();
  },

  'Search looks inside every text': async (ok) => {
    const w = world(), { ctx, page, errs } = await open(w, { touch: true });
    await page.locator('#mq').fill('mold');
    await wait(page, () => /Messages/.test(document.getElementById('list').innerText));
    const list = await text(page, '#list');
    ok('a word from an archived chat, months ago', /Old Archie/.test(list) && /moldy, can you help/.test(list), list);
    ok('with the word in bold and the chat marked as archived', (await page.locator('#list mark').innerText()) === 'moldy' && (await page.locator('#list .arc').count()) === 1);
    await page.locator('#list [data-hit]').click();
    await page.waitForTimeout(300);
    ok('it opens on that text and lights it up', (await page.locator('#tl .hit').innerText()).includes('moldy'));
    await page.locator('#paneBack').click();
    await page.waitForTimeout(200);
    ok('back returns to the results', !(await openPane(page)) && (await page.locator('#list [data-hit]').count()) === 1 && (await page.locator('#mq').inputValue()) === 'mold');
    await page.locator('#mq').fill('forester mold');
    await page.waitForTimeout(120);
    ok('words from two different texts still find the chat', /Old Archie/.test(await text(page, '#list')));
    await page.locator('#mq').fill('555-0305');
    await page.waitForTimeout(120);
    ok('part of a number, typed any way', (await page.locator(`#list [data-open="${NEW}"]`).count()) === 1);
    await page.locator('#mq').fill('5550305');
    await page.waitForTimeout(120);
    ok('with or without the dash', (await page.locator(`#list [data-open="${NEW}"]`).count()) === 1);
    ok('the words came once, not on every letter', w.gets.filter((g) => g.startsWith('/api/search-texts')).length === 1);
    ok('the menu button is a back arrow now', (await page.locator('#mMenuBtn').getAttribute('aria-label')) === 'Clear search');
    await page.locator('#mMenuBtn').click();
    await page.waitForTimeout(120);
    ok('and it clears the search', (await page.locator('#mq').inputValue()) === '' && /Dana Fox/.test(await text(page, '#list')) && !/Old Archie/.test(await text(page, '#list')));
    ok('no errors on the page', errs.length === 0, errs);
    await ctx.close();
    const w2 = world({ noSearch: true }), b = await open(w2);
    await b.page.locator('#mq').fill('saturday');
    await b.page.waitForTimeout(200);
    ok('if the texts can\'t be read it still searches what it has, and says so', /Dana Fox/.test(await text(b.page, '#list')) && /Couldn't search inside your messages/.test(await text(b.page, '#list')));
    await b.ctx.close();
  },

  'What can be tapped in a text': async (ok) => {
    const w = world(), { ctx, page } = await open(w, { path: '/voice?c=' + encodeURIComponent(TAP) });
    const links = await page.locator('#tl .gv-b a').evaluateAll((a) => a.map((x) => x.getAttribute('href')));
    ok('a web address, a number and an email, without the punctuation after them', links.join(' ') === 'https://www.example.com/a?b=1&c=2 tel:+14255550188 mailto:pat.lee@example.com', links);
    ok('a dollar amount is not a phone number', (await page.locator('#tl .gv-b', { hasText: 'joking' }).locator('a').count()) === 0);
    await page.locator('#tl [data-tel]').click();
    ok('a number offers Call, Text and Copy', (await page.locator('#pop button').allInnerTexts()).join() === 'Call (425) 555-0188,Text (425) 555-0188,Copy number');
    await page.keyboard.press('Escape');
    await page.locator('#tl .gv-b', { hasText: 'Be there in 25' }).click({ position: { x: 12, y: 12 } });
    ok('tapping a text shows when it was sent', (await page.locator('#tl .gv-at').count()) === 1 && /\d+:\d\d/.test(await text(page, '#tl .gv-at')));
    const tb = page.locator('#tl .gv-b.tapped');
    ok('a thumbs-up from an Android phone sits on the text it was for', (await tb.count()) === 1 && /Be there in 25/.test(await tb.innerText()) && /\u{1F44D}/u.test(await tb.locator('.gv-tap').innerText()) && !/to \u201CBe there/.test(await text(page, '#tl')));
    await ctx.close();
  },

  'The phone\'s Back closes what is on top': async (ok) => {
    // Escape is the same request on a laptop, which is how it's pressed here.
    const w = world(), { ctx, page, errs } = await open(w, { touch: true });
    const back = async () => { await page.keyboard.press('Escape'); await page.waitForTimeout(150); };
    ok('this browser has what it needs (CloseWatcher)', await page.evaluate(() => !!window.CloseWatcher && matchMedia('(pointer:coarse)').matches));
    await page.locator(`[data-open="${DANA}"]`).click();
    await page.waitForTimeout(150);
    await page.locator('#paneMore').click();
    await back();
    ok('a menu closes and the chat stays', (await page.locator('#pop').count()) === 0 && await openPane(page));
    await page.locator('#paneInfo').click();
    await page.waitForTimeout(100);
    await back();
    ok('so does conversation info', (await page.locator('.gv-info').count()) === 0 && await openPane(page));
    await page.goBack(); await page.waitForTimeout(150);
    ok('then Back goes to the list', !(await openPane(page)));
    await page.locator('#mMenuBtn').click();
    await page.waitForTimeout(100);
    await back();
    ok('the side menu closes', !(await page.locator('#drawer').evaluate((d) => d.classList.contains('on'))));
    await page.locator('#mq').fill('dana');
    await page.waitForTimeout(80);
    await back();
    ok('a search clears', (await page.locator('#mq').inputValue()) === '');
    await page.locator('#fab').click();
    await page.waitForTimeout(100);
    ok('New message is a step of its own', /new=1/.test(page.url()));
    await page.locator('#to').fill('425 555 0399');
    await page.locator('#nextBtn').click();
    await page.waitForTimeout(150);
    ok('the chat takes its place', /c=%2B14255550399/.test(page.url()));
    await page.goBack(); await page.waitForTimeout(150);
    ok('so Back from there is the list, not New message again', !(await openPane(page)) && new URL(page.url()).search === '');
    ok('no errors on the page', errs.length === 0, errs);
    await ctx.close();
  },

  'Opened from a text alert': async (ok) => {
    const w = world(), { ctx, page } = await open(w, { touch: true, path: '/voice?c=' + encodeURIComponent(DANA) });
    ok('the chat is open', await openPane(page) && /Dana Fox/.test(await text(page, '#pane .gv-ph')));
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    ok('Back leads to the list, it does not close the app', !(await openPane(page)) && new URL(page.url()).pathname === '/voice' && /Dana Fox/.test(await text(page, '#list')));
    await ctx.close();
    const b = await open(w, { path: '/voice?c=' + encodeURIComponent(DANA) });
    await b.page.locator('#paneBack').click(); await b.page.waitForTimeout(200);
    ok('so does the arrow in its corner', !(await openPane(b.page)));
    await b.ctx.close();
  },

  'The app icon': async (ok) => {
    const w = world(), a = await open(w, { path: '/voice?home=1' });
    ok('opens here, with a clean address', new URL(a.page.url()).pathname + new URL(a.page.url()).search === '/voice');
    await a.ctx.close();
    const off = await open(w, { path: '/voice?home=1', setup: () => { try { localStorage.setItem('mkd-voice-home', '0'); } catch (e) { /* */ } } });
    ok('or on the dashboard, if he has switched this screen off', new URL(off.page.url()).pathname === '/');
    const man = JSON.parse(read('manifest.webmanifest'));
    ok('the installed app keeps its identity (id "/")', man.id === '/' && man.start_url === '/voice?home=1' && man.scope === '/');
    await off.ctx.close();
  },

  'Openers that fit the moment': async (ok) => {
    const chips = async (thread, extra) => {
      const w = world(extra); w.threads = [Object.assign({ phone: DANA, name: 'Dana Fox' }, thread)];
      const a = await open(w, { path: '/voice?c=' + encodeURIComponent(DANA) });
      const t = await a.page.locator('#ops button').allInnerTexts(); await a.ctx.close(); return t;
    };
    const [fresh, photos, today, tomorrow, thanks, asked, quoted, old] = await Promise.all([
      chips({ messages: [say('in', 'I need my car done', 5 * M)] }),
      chips({ messages: [say('out', 'Can you send photos?', H), say('in', '', 5 * M, { media: [{ url: '/i/x', type: 'image/jpeg' }] })] }),
      chips({ messages: [say('out', 'See you at 1', H)], appointmentAt: now + 20 * M }),
      chips({ messages: [say('out', 'See you then', H)], appointmentAt: new Date(new Date(now).setHours(13, 0, 0, 0)).getTime() + D }),
      chips({ messages: [say('out', 'All done', H), say('in', 'Thank you so much, it looks great', 5 * M)] }),
      chips({ messages: [say('out', 'Hi', H), say('in', 'What do you charge?', 5 * M)] }),
      chips({ messages: [say('out', 'It would be $249', H), say('in', 'ok lets do it', 5 * M)], quoteTotal: 249, quote: { total: 249 } }),
      chips({ messages: [say('out', 'Hi', H), say('in', 'ok', 5 * M)] }, { style: { start: ['Hey', 'Great'] } }),
    ]);
    ok('a first text: who it is', fresh[0] === "Hey, it's Mikey.", fresh);
    ok('photos just came: thanks for them', photos[0] === 'Thanks for the photos!', photos);
    ok('the job is about to start: be there in 10', today[0] === 'Be there in 10.', today);
    ok('the job is tomorrow: still on', tomorrow.includes('Still on for tomorrow.'), tomorrow);
    ok('they said thanks and love it', thanks.join('|') === 'No problem!|Glad to hear it!', thanks);
    ok('they asked something: no chip pretends to answer it', asked.length === 0, asked);
    ok('a quote and no address yet: ask for it', quoted[0] === 'Can I get the address?', quoted);
    ok('before the server has counted his lines, his first words as before', old.join() === 'Hey,Great', old);
  },

  'Nothing is cut off or covered at his phone\'s size': async (ok) => {
    const w = world(), a = await open(w, { path: '/voice?c=' + encodeURIComponent(NEW) });
    const fits = (p) => p.locator('#whoName').evaluate((b) => b.scrollWidth <= b.clientWidth + 1 && b.scrollHeight <= b.clientHeight + 1);
    ok('a bare number shows whole in the header', (await text(a.page, '#whoName')) === '(425) 555-0305' && await fits(a.page));
    ok('with the info, call and more buttons beside it', await a.page.locator('#paneInfo').isVisible() && await a.page.locator('#paneCall').isVisible() && await a.page.locator('#paneMore').isVisible());
    await a.ctx.close();
    const b = await open(w, { path: '/voice?c=' + encodeURIComponent(LONG) });
    ok('a long name takes two lines, whole', await fits(b.page) && await b.page.locator('#whoName').evaluate((x) => x.classList.contains('long')));
    await b.ctx.close();
    const c = await open(w, { path: '/voice?c=' + encodeURIComponent(ASK) });
    await wait(c.page, () => !document.getElementById('sug').hidden);
    await c.page.waitForTimeout(100);
    const seen = () => c.page.evaluate(() => { const g = [...document.querySelectorAll('#tl .gv-b')].pop().getBoundingClientRect(), s = document.getElementById('sug').getBoundingClientRect(), t = document.getElementById('tl').getBoundingClientRect(); return g.bottom <= Math.min(s.top, t.bottom) + 1 && g.top >= t.top; });
    ok('a question for him never covers the text it is about', await seen());
    await c.page.setViewportSize({ width: 384, height: 430 });
    await c.page.waitForTimeout(150);
    ok('the keyboard opening keeps the newest text in view', await seen());
    await c.page.evaluate(() => { document.getElementById('tl').scrollTop = 0; });
    await c.page.waitForTimeout(80);
    await c.page.setViewportSize({ width: 384, height: 749 });
    await c.page.waitForTimeout(150);
    ok('scrolled up to read something, it stays where he is', (await c.page.evaluate(() => document.getElementById('tl').scrollTop)) < 5);
    await c.ctx.close();
  },
};

let pass = 0, fail = 0;
const names = Object.keys(sections);
const out = await Promise.all(names.map(async (n) => {
  const lines = [];
  const ok = (what, c, x) => { if (c) { pass++; lines.push('  ✓ ' + what); } else { fail++; lines.push('  ✗ ' + what + (x !== undefined ? ' → ' + JSON.stringify(x) : '')); } };
  try { await sections[n](ok); } catch (e) { fail++; lines.push('  ✗ stopped: ' + String(e.message).split('\n')[0]); }
  return '\n' + n + '\n' + lines.join('\n');
}));
console.log(out.join('\n'));
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
