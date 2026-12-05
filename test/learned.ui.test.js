// Train AI → "What it learned from your edits" (2026-12-01).
//
// Every draft is now written against a count of how Mikey edits drafts (see
// editLessons in src/index.js). This is where he can see that count instead of
// taking it on trust, plus the drafts that only needed a word or two, which
// "sent as written" alone can't tell apart from a rewrite.
//
//   node test/learned.ui.test.js
import { chromium } from 'playwright-core';
import fs from 'fs';

const HTML = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium' });

let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓', n); } else { fail++; console.log('  ✗', n, x !== undefined ? '→ ' + JSON.stringify(x) : ''); } };
const section = (s) => console.log('\n' + s);

const LINES = [
  'You made 26 of 37 shorter. Your version usually runs about 61% of the draft\'s length.',
  'You deleted the greeting from 9 of the 11 drafts that opened with one.',
  'Words you delete from drafts most: "definitely" (7), "just wanted" (4).',
];
async function run(stats) {
  const page = await browser.newPage({ viewport: { width: 414, height: 896 } });
  const errs = [];
  page.on('pageerror', (e) => errs.push('PAGEERROR: ' + e.message));
  const sends = [];
  await page.route('**/*', async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const json = (o) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
    if (path === '/') return route.fulfill({ status: 200, contentType: 'text/html', body: HTML });
    if (path === '/api/threads') return json({ ok: true, threads: [], config: { followupsEnabled: true } });
    if (path === '/api/config') return json({ ok: true, config: { followupsEnabled: true } });
    if (path === '/api/voice/stats') return json(stats);
    if (/\/api\/(send|schedule)/.test(path)) { sends.push(path); return json({ ok: true }); }
    if (path === '/api/version') return json({ ok: true, build: 'test' });
    if (path.startsWith('/api/')) return json({ ok: true });
    return route.fulfill({ status: 200, contentType: 'text/plain', body: '' });
  });
  await page.goto('https://texting.test/');
  await page.waitForTimeout(900);
  await page.locator('.navitem[data-tab="more"]').click();
  await page.waitForTimeout(400);
  await page.getByText('Train AI', { exact: true }).first().click();
  await page.waitForTimeout(800);
  return { page, errs, sends };
}
const BASE = {
  ok: true, samples: 667, buckets: { price: 115, general: 100 }, perBucket: {}, matchRate: 70, rounds: 43,
  style: { medLen: 87, medSentences: 2, emojiPct: 3, greetPct: 18, exclaimPct: 30 }, provider: 'claude', next: 'train',
};

section('With edits that agree on something');
{
  const { page, errs, sends } = await run(Object.assign({}, BASE, {
    kept: { sent: 20, kept: 1, rate: 5, light: 6, other: 4, days: 30, byProvider: {
      claude: { sent: 13, kept: 1, rate: 8 }, opus: { sent: 6, kept: 0, rate: 0 }, gemini: { sent: 1, kept: 0, rate: null } } },
    lessons: { n: 37, lines: LINES },
  }));
  ok('the section is there', await page.locator('#taiLearned').count() === 1);
  const txt = (await page.locator('#taiLearned').innerText().catch(() => '')) || '';
  ok('it says where the lessons come from', /last 37 drafts you changed/.test(txt), txt.slice(0, 200));
  ok('every lesson is listed', LINES.every((l) => txt.includes(l.slice(0, 30))), txt);
  ok('and it says every draft now does them', /Every draft is now written to do these itself/.test(txt));
  const light = (await page.locator('#taiLight').innerText().catch(() => '')) || '';
  ok('the near-misses are counted apart from the rewrites', /6 more only needed a word or two changed/.test(light), light);
  // 2026-12-05: a send that was a different text altogether is kept out of the
  // rate and named here, so the rate measures the writing.
  const other = (await page.locator('#taiOther').innerText().catch(() => '')) || '';
  ok('different-message sends are counted on their own', /4 more times you sent a different message instead/.test(other), other);
  const body = await page.locator('#taiBody').innerText().catch(() => '');
  ok('the hourly drafts get their own row', /Hourly drafts/.test(body), body.slice(0, 600));
  ok('nothing on it sends a text', sends.length === 0, sends);
  ok('no page errors', errs.length === 0, errs);
  await page.close();
}

section('Before his edits agree on anything');
{
  const { page, errs } = await run(Object.assign({}, BASE, {
    kept: { sent: 2, kept: 0, rate: null, light: 0, days: 30, byProvider: {} },
    lessons: { n: 2, lines: [] },
  }));
  ok('no empty section', await page.locator('#taiLearned').count() === 0);
  ok('and no near-miss line for zero', await page.locator('#taiLight').count() === 0);
  ok('and no different-message line for zero', await page.locator('#taiOther').count() === 0);
  ok('no page errors', errs.length === 0, errs);
  await page.close();
}

section('An older Worker that sends no lessons at all');
{
  const { page, errs } = await run(Object.assign({}, BASE, { kept: { sent: 9, kept: 3, rate: 33, days: 30, byProvider: {} } }));
  ok('the screen still draws, without the section', await page.locator('#taiLearned').count() === 0 && (await page.locator('#taiBody').count()) === 1);
  ok('no page errors', errs.length === 0, errs);
  await page.close();
}

console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
