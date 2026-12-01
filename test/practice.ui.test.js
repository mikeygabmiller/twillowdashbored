// Train AI → "Practice the tough moments" and "What you've taught it" (2026-12-01).
//
// Mikey wanted "the easiest possible method to judge whether it knows exactly
// what to generate or not". So: a moment, what it would send (or what it would
// ask him first), and one tap. A miss carries his reasons and, if he types it,
// his own wording. Driven here the way he'd drive it, and nothing on it may
// ever send a text.
//
//   node test/practice.ui.test.js
import { chromium } from 'playwright-core';
import fs from 'fs';

const HTML = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium' });

let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓', n); } else { fail++; console.log('  ✗', n, x !== undefined ? '→ ' + JSON.stringify(x) : ''); } };
const section = (s) => console.log('\n' + s);

const REASONS = { heard: "Didn't answer their worry", short: 'Too short', long: 'Too long', facts: 'Wrong price or facts', voice: "Doesn't sound like me", ask: 'Should have asked me' };
const MOMENTS = [
  { id: 'gift', label: 'A surprise birthday gift', last: 'good' },
  { id: 'smoke', label: 'Bought a smoker\'s truck', last: 'off' },
  { id: 'mold', label: 'Moldy car, worried about the smell', last: '' },
];
let facts = [{ id: 'f1', q: 'Can you treat mold?', a: 'Yes, $50 extra' }];
const STATS = () => ({
  ok: true, samples: 667, buckets: { price: 115 }, perBucket: {}, matchRate: 70, rounds: 43,
  style: { medLen: 87, medSentences: 2, emojiPct: 3, greetPct: 18, exclaimPct: 30 }, provider: 'claude', next: 'train',
  kept: { sent: 20, kept: 1, rate: 5, light: 6, days: 30, byProvider: {} }, lessons: { n: 0, lines: [] },
  practice: { judged: 2, good: 1, moments: MOMENTS, reasons: { short: 1 } }, facts, reasonLabels: REASONS,
});

const page = await browser.newPage({ viewport: { width: 414, height: 896 } });
const errs = [], posts = [], sends = [];
page.on('pageerror', (e) => errs.push('PAGEERROR: ' + e.message));
await page.route('**/*', async (route) => {
  const req = route.request();
  const path = new URL(req.url()).pathname;
  const json = (o) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
  let b = {};
  if (req.method() === 'POST') { try { b = JSON.parse(req.postData() || '{}'); } catch (_) { /* */ } posts.push({ path, body: b }); }
  if (path === '/') return route.fulfill({ status: 200, contentType: 'text/html', body: HTML });
  if (path === '/api/threads') return json({ ok: true, threads: [], config: { followupsEnabled: true } });
  if (path === '/api/config') return json({ ok: true, config: { followupsEnabled: true } });
  if (path === '/api/voice/stats') return json(STATS());
  if (path === '/api/ai/practice') {
    if (b.text) return json({ ok: true, card: { key: 'own:wet dog', label: 'Your own', customer: b.text, before: [], ai: 'Wet dog smell is no fun, but I can definitely help with that.' } });
    if (b.answer) return json({ ok: true, card: { key: b.id, label: 'Moldy car, worried about the smell', customer: 'My SUV got mold in the back.', before: [],
      answered: b.answer, ai: 'Sorry to hear about the mold! I steam and disinfect everything it touched. It is $50 extra. Could you send over a few photos?' } });
    if (b.id === 'mold') return json({ ok: true, card: { key: 'mold', label: 'Moldy car, worried about the smell', customer: 'My SUV got mold in the back.', before: [],
      ask: { question: 'Can you treat mold? Extra cost?', options: ['Yes, $50 extra', 'Need photos first'] } } });
    return json({ ok: true, card: { key: b.id, label: 'Moment ' + b.id, customer: 'Text for ' + b.id, before: b.id === 'smoke' ? [{ dir: 'out', body: 'Earlier text' }] : [], ai: 'Draft for ' + b.id } });
  }
  if (path === '/api/ai/practice/judge') return json({ ok: true, practice: STATS().practice });
  if (path === '/api/ai/facts') {
    if (b.remove) facts = facts.filter((f) => f.id !== b.remove);
    else if (b.a) facts = [{ id: 'f' + (facts.length + 2), q: '', a: b.a }].concat(facts);
    return json({ ok: true, facts });
  }
  if (/\/api\/(send|schedule)/.test(path)) { sends.push(path); return json({ ok: true }); }
  if (path === '/api/version') return json({ ok: true, build: 'test' });
  if (path.startsWith('/api/')) return json({ ok: true });
  return route.fulfill({ status: 200, contentType: 'text/plain', body: '' });
});
await page.goto('https://texting.test/');
await page.waitForTimeout(900);
const openTrainAI = async () => {
  await page.locator('.navitem[data-tab="more"]').click();
  await page.waitForTimeout(400);
  await page.getByText('Train AI', { exact: true }).first().click();
  await page.waitForTimeout(800);
};
const last = (p) => posts.filter((x) => x.path === p).pop();
const txt = async (sel) => ((await page.locator(sel).innerText().catch(() => '')) || '');

section('On the front of Train AI');
await openTrainAI();
const sec = await txt('#taiPracticeSec');
ok('the practice section is there, with its score in plain words', /Practice the tough moments/i.test(sec) && /It gets 1 of the 2 you've checked right/.test(sec), sec.slice(0, 300));
ok('every moment is on the map: ✓ right, ✗ missed, plain not tried', /✓ A surprise birthday gift/.test(sec) && /✗ Bought a smoker's truck/.test(sec) && /Moldy car, worried about the smell/.test(sec));
const tf = await txt('#taiFacts');
ok('what he has taught it is listed', /What you've taught it/i.test(tf) && /Can you treat mold\?/.test(tf) && /Yes, \$50 extra/.test(tf), tf);

section('A round: untried first, and it asks when it would be guessing');
await page.locator('#taiPractice').click();
await page.waitForTimeout(700);
ok('the first moment is the one never tried', last('/api/ai/practice').body.id === 'mold', last('/api/ai/practice'));
ok('it shows what they text', /My SUV got mold in the back/.test(await txt('#taiBody')));
ok('and what it would ask him first', /Can you treat mold\? Extra cost\?/.test(await txt('#ptQ')));
ok('"Remember this" starts ticked here: practice is about what he does in general', await page.locator('#ptRem').isChecked());
await page.locator('[data-pto="0"]').click();
await page.waitForTimeout(700);
const withAnswer = last('/api/ai/practice').body;
ok('his tap writes the draft, and is kept', withAnswer.answer === 'Yes, $50 extra' && withAnswer.question === 'Can you treat mold? Extra cost?' && withAnswer.remember === true, withAnswer);
ok('it shows the draft written from his answer', /I steam and disinfect everything it touched/.test(await txt('#ptAi')) && /Your answer/i.test(await txt('#taiBody')));

section('Not right: his reasons and his own wording');
await page.locator('#ptOff').click();
await page.waitForTimeout(300);
ok('the reasons are one tap each', (await page.locator('[data-ptwhy]').count()) === 6);
await page.locator('[data-ptwhy="heard"]').click();
await page.locator('[data-ptwhy="short"]').click();
await page.locator('[data-ptwhy="short"]').click();
ok('a tap turns a reason on and a second tap turns it off', await page.locator('[data-ptwhy="heard"].on').count() === 1 && await page.locator('[data-ptwhy="short"].on').count() === 0);
await page.locator('#ptMine').fill('Sorry to hear about the mold! I steam, disinfect and treat it so the smell stays gone. Send me a few photos?');
await page.locator('#ptSave').click();
await page.waitForTimeout(700);
const j1 = last('/api/ai/practice/judge').body;
ok('the miss is saved with what was wrong and what he would send', j1.key === 'mold' && j1.verdict === 'off' && JSON.stringify(j1.reasons) === '["heard"]' && /treat it so the smell stays gone/.test(j1.mine), j1);
ok('…and the AI\'s draft, so the pair can be learned', /I steam and disinfect everything it touched/.test(j1.ai));

section('Right: one tap');
ok('the next moment is the one it missed last time', last('/api/ai/practice').body.id === 'smoke', last('/api/ai/practice'));
ok('earlier texts in that conversation are shown too', /You sent earlier/i.test(await txt('#taiBody')) && /Earlier text/.test(await txt('#taiBody')));
await page.locator('#ptGood').click();
await page.waitForTimeout(700);
ok('"I\'d send this" is saved as right', last('/api/ai/practice/judge').body.verdict === 'good' && last('/api/ai/practice/judge').body.key === 'smoke');
ok('then the one it already gets right, last', last('/api/ai/practice').body.id === 'gift');
await page.locator('#ptGood').click();
await page.waitForTimeout(700);
const done = await txt('#ptDone');
ok('the round ends with the score in plain words', /2 of 3 right/.test(done), done);
await page.locator('#ptBack').click();
await page.waitForTimeout(700);

section('Try my own');
await page.locator('#taiOwn').click();
await page.waitForTimeout(300);
await page.locator('#ptOwnText').fill('My car smells like wet dog, can you help?');
await page.locator('#ptOwnGo').click();
await page.waitForTimeout(700);
ok('whatever he types is run as a moment', last('/api/ai/practice').body.text === 'My car smells like wet dog, can you help?' && /Wet dog smell is no fun/.test(await txt('#ptAi')));
await page.locator('#ptGood').click();
await page.waitForTimeout(700);
ok('and judged the same way', last('/api/ai/practice/judge').body.key === 'own:wet dog' && /1 of 1 right/.test(await txt('#ptDone')));
await page.locator('#ptBack').click();
await page.waitForTimeout(700);

section('Teaching it something outright, and taking it back');
await page.locator('#taiFactNew').fill("I don't do boats.");
await page.locator('#taiFactAdd').click();
await page.waitForTimeout(500);
ok('added', last('/api/ai/facts').body.a === "I don't do boats." && /I don't do boats\./.test(await txt('#taiFacts')));
await page.locator('[data-fact="f1"]').click();
await page.waitForTimeout(500);
ok('removed with one tap', last('/api/ai/facts').body.remove === 'f1' && !/Can you treat mold\?/.test(await txt('#taiFacts')));

section('Safety');
ok('nothing on it sends a text', sends.length === 0, sends);
ok('no page errors', errs.length === 0, errs);

console.log(`\n${pass} passed, ${fail} failed`);
await browser.close();
process.exit(fail ? 1 : 0);
