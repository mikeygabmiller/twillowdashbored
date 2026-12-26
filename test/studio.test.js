// 50/50 (/studio/), the parts that need no browser: that it opens (every file it asks for
// is there and exports what's imported), that the offline copy is current, that every
// automatic wash really reaches every corner, and that the words keep to his rules.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isCurrent, swPath } from '../scripts/studio-sw.mjs';
import { TOOLS, plan, NEVER } from '../public/studio/js/tools.js';
import { phrases, readTimes, speakTimes, syllables, talking, readsLike, clean, READ, looksBack } from '../public/studio/js/say.js';
import { sayFor, KINDS, SPOTS, TOWNS, captions, hooksFor, kindNamed, kindOf, teach, later, NOTES, EVERY_HOOK, REVIEWS } from '../public/studio/js/words.js';
import { IDEAS, ideaQueue, lastMonth } from '../public/studio/js/ideas.js';
import { level, loudness, TARGET } from '../public/studio/js/level.js';

const ROOT = fileURLToPath(new URL('../public/studio/', import.meta.url));
let pass = 0, fail = 0;
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓', n); } else { fail++; console.log('  ✗', n, x !== undefined ? '→ ' + JSON.stringify(x).slice(0, 400) : ''); } };
const section = (s) => console.log('\n' + s);
const walk = (d) => fs.readdirSync(d).flatMap((n) => { const p = path.join(d, n); return fs.statSync(p).isDirectory() ? walk(p) : [p]; });
const files = walk(ROOT), rel = (p) => path.relative(ROOT, p).split(path.sep).join('/');

section('It opens');
ok('the offline file list is current (if not: node scripts/studio-sw.mjs)', isCurrent());
const listed = JSON.parse(fs.readFileSync(swPath, 'utf8').match(/const FILES = (\[.*\]);/)[1]);
ok('every file it keeps is really there', listed.every((f) => fs.existsSync(path.join(ROOT, f === './' ? 'index.html' : f))), listed.filter((f) => f !== './' && !fs.existsSync(path.join(ROOT, f))));
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), man = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
const asked = [...html.matchAll(/(?:href|src)="(\.?\/?[^"#:]+)"/g)].map((m) => m[1]).filter((u) => !/^\/\//.test(u));
ok('everything the page links to exists', asked.length > 3 && asked.every((u) => fs.existsSync(path.join(ROOT, u))), asked.filter((u) => !fs.existsSync(path.join(ROOT, u))));
ok('the icons exist, and there is a 192 and a 512', man.icons.every((i) => fs.existsSync(path.join(ROOT, i.src))) && /192/.test(JSON.stringify(man.icons)) && /512/.test(JSON.stringify(man.icons)), man.icons);
ok('it stays out of search results', /name="robots" content="[^"]*noindex/.test(html));
const js = files.filter((f) => /\/js\/[^/]+\.js$/.test(f)), src = Object.fromEntries(js.map((f) => [path.basename(f), fs.readFileSync(f, 'utf8')])), broken = [];
const exportsOf = (s) => new Set([...s.matchAll(/export\s+(?:async\s+)?(?:function\*?|class|const|let)\s+([A-Za-z_$][\w$]*)/g)].map((m) => m[1]).concat([...s.matchAll(/export\s*\{([^}]*)\}/g)].flatMap((m) => m[1].split(',').map((x) => x.trim().split(/\s+as\s+/).pop()))));
for (const [name, s] of Object.entries(src)) for (const m of s.matchAll(/import\s*(\*\s*as\s+\w+|\{[^}]*\})\s*from\s*'\.\/([^']+)'/g)) {
  if (!src[m[2]]) { broken.push(`${name}: no ${m[2]}`); continue; } if (m[1].startsWith('*')) continue;
  const has = exportsOf(src[m[2]]); m[1].slice(1, -1).split(',').map((x) => x.trim().split(/\s+as\s+/)[0]).filter(Boolean).forEach((n) => { if (!has.has(n)) broken.push(`${name} wants ${n} from ${m[2]}`); });
}
ok('every import finds what it asks for', !broken.length, broken);

section('Every wash reaches every corner');
const seen = (id, asp, safe, speed) => {
  const S = { x0: safe[0] * asp, x1: safe[2] * asp, y0: safe[1], y1: safe[3] }, ao = 9 / 16, sw = S.x1 - S.x0, sh = S.y1 - S.y0, vh = sw / sh > ao ? sh : sw / ao, vw = vh * ao;
  const p = plan(id, { asp, S, vw, vh, seed: 7, speed, hand: null, cx: (S.x0 + S.x1) / 2 }); let miss = 0, late = 0, n = 0;
  for (let y = 0; y < 60; y++) for (let x = 0; x < 60; x++) {
    const u = safe[0] + (x + 0.5) / 60 * (safe[2] - safe[0]), v = safe[1] + (y + 0.5) / 60 * (safe[3] - safe[1]), t = p.map.data[Math.min(p.map.h - 1, Math.floor(v * p.map.h)) * p.map.w + Math.min(p.map.w - 1, Math.floor(u * p.map.w))];
    n++; if (t >= NEVER) miss++; else if (t > p.dur + 0.2) late++;
  }
  return { miss, late, n, dur: p.dur };
};
for (const t of TOOLS.filter((x) => x.hand)) {
  const r = [[4 / 3, [0.02, 0.02, 0.98, 0.98], 1], [3 / 4, [0.05, 0.03, 0.94, 0.97], 1], [16 / 9, [0, 0, 1, 1], 1.25], [1, [0.1, 0.1, 0.9, 0.9], 0.7]].map((a) => seen(t.id, ...a));
  ok(`${t.name}: nothing left dirty, wide or tall`, r.every((x) => x.miss === 0 && x.late === 0), r);
  ok(`${t.name}: short enough to post`, r.every((x) => x.dur > 1 && x.dur < 9), r.map((x) => x.dur));
}
ok('every kind of job starts with a tool that exists, and so does what a recap swaps in', [...KINDS, ...IDEAS].every((k) => [k.tool, ...k.also].every((x) => TOOLS.some((t) => t.id === x)) && !k.also.includes(k.tool)));
ok('every spot on the camera list is a kind it knows', SPOTS.every(([n, k]) => KINDS.some((x) => x.id === k) && kindNamed(n) === k));

section('His words');
const spots = (n) => Array.from({ length: n }, (_, i) => ({ id: 's' + i, on: true })), all = [];
for (const k of [...KINDS, ...IDEAS, { id: '' }]) for (const town of ['', ...TOWNS]) for (const n of [1, 3]) for (const ask of [false, true]) all.push({ k: k.id, town, n, ask, c: captions({ kind: k.id, town, spots: spots(n) }, { ask }) });
for (const of of ['', 'December', 'this year']) for (const towns of [[], ['Duvall'], ['Everett', 'Monroe', 'Snohomish']]) for (const ask of [false, true]) all.push({ k: 'recap', town: towns[0] || '', n: 4, ask, recap: true, c: captions({ kind: 'whole', recap: { of, towns }, spots: spots(4) }, { ask }) });
const each = (f) => all.filter((x) => !f(x)).slice(0, 2);
ok('no phone number in a Google post', !each((x) => !/\d{3}[-. )]*\d{3}[-. ]*\d{4}/.test(x.c.Google)).length);
ok('no hashtags on Facebook or Google', !each((x) => !/#/.test(x.c.Facebook + x.c.Google)).length);
ok('a photo he never named is not called an interior', !captions({ kind: '', spots: spots(1) }).Instagram.includes('#interior') && captions({ kind: 'mat', spots: spots(1) }).Instagram.includes('#interior') && !captions({ kind: 'wheels', spots: spots(1) }).Instagram.includes('#interior'));
ok('three to five hashtags on Instagram', !each((x) => { const n = (x.c.Instagram.match(/#\w+/g) || []).length; return n >= 3 && n <= 5; }).length);
ok('Instagram never prints a link, Facebook prints the real one when it asks', !each((x) => !/https?:/.test(x.c.Instagram) && (!x.ask || (/link is in my bio/.test(x.c.Instagram) && /https:\/\/mikeysdetailing\.com/.test(x.c.Facebook)))).length);
ok('only asks for the booking when he turns that on', !each((x) => x.ask || !/60 seconds|link/i.test(Object.values(x.c).join(' '))).length);
ok("a recap of different cars never says it's the same car", all.filter((x) => x.recap).length === 18 && !each((x) => !x.recap || !/same car/i.test(Object.values(x.c).join(' '))).length && !hooksFor('whole', { of: 'December' }).some((x) => /same/i.test(x)));
ok('and names the towns the way he would', captions({ recap: { of: 'December', towns: ['Everett', 'Monroe', 'Snohomish'] }, spots: spots(4) }).Instagram.startsWith('Here are a few from December. I was out in Everett, Monroe and Snohomish for these.'));
ok('Duvall and Woodinville are in King County', captions({ kind: 'mat', town: 'Duvall', spots: spots(1) }).Instagram.includes('#kingcountywa') && !captions({ recap: { of: '', towns: ['Duvall'] }, spots: spots(4) }).Instagram.includes('#snohomishcounty') && captions({ kind: 'mat', town: 'Everett', spots: spots(1) }).Instagram.includes('#snohomishcounty'));
ok('exactly his twelve towns', TOWNS.length === 12 && !TOWNS.some((t) => /Lynnwood|Edmonds/.test(t)));
const said = [...all.flatMap((x) => Object.values(x.c)), ...[...KINDS, ...IDEAS].flatMap((k) => [...k.hooks, k.say, k.line, k.tip, k.how, ...hooksFor(k.id)]), sayFor({ recap: {} }), ...NOTES, ...EVERY_HOOK].join('\n');
// Mikey, 2026-12-24: "strange and unnatural"
ok('a caption is a few plain sentences: no list, no quiz question, no stock opener', !each((x) => Object.values(x.c).every((t) => !/^\d\.|\?|before and after|^Same /im.test(t) && t.replace(/#\w+/g, '').length < 400)).length, each((x) => Object.values(x.c).every((t) => !/^\d\.|\?|before and after|^Same /im.test(t) && t.replace(/#\w+/g, '').length < 400)));
ok('speaks as one person, never a team', !/\b(we|our|us|we're|we'll)\b/i.test(said), said.match(/.{0,30}\b(we|our|us|we're|we'll)\b.{0,30}/i));
ok('never claims to be licensed or insured, never names a price or his own car', !/licen[sc]ed|insured|\$\d|\bAccord\b/i.test(said));
const T = (d, h, m) => new Date(2026, 9, d, h, m).getTime();
ok('"3 hours later" only when the photos prove it', later(T(5, 13, 0), T(5, 16, 5)) === '3 hours 5 min later' && later(T(5, 13, 0), T(6, 9, 0)) === '' && later(0, T(5, 16, 0)) === '' && later(T(5, 16, 0), T(5, 13, 0)) === '', later(T(5, 13, 0), T(5, 16, 5)));
ok('reviews are whole: a name, a month and the words, short enough to read on the last screen', REVIEWS.length > 2 && REVIEWS.every((r) => r.by && /^\w+ \d{4}$/.test(r.when) && r.text.length > 10 && r.text.length < 100));
// Checked against mikeysdetailing.com/reviews/ on 2026-12-24. If this fails, somebody changed a customer's words (their
// typos are theirs) or added a review: check it against that page first, then put the new sum here.
const sum = createHash('sha256').update(REVIEWS.map((r) => [r.by, r.when, r.text].join('|')).join('\n')).digest('hex').slice(0, 16);
ok("nobody has changed a customer's words", sum === '02b9159faf614c8f', sum);

section('Words on the screen');
const tips = [...KINDS, ...IDEAS].filter((k) => k.say).map((k) => [k.id, k.say, phrases(k.say)]);
ok('there is a tip for everything but a whole car', tips.length === KINDS.length + IDEAS.length - 1);
ok('a tip loses no words when it is cut up', tips.every(([, t, p]) => p.join(' ') === clean(t)));
const cutOff = tips.flatMap(([, , p]) => p).filter((x) => x.length > 48 || /\b(a|an|the|to|of|in|and|or|but|your|with|for|before|is|are)$/i.test(x));
ok('no phrase is too long to read at a glance or stops on a word that leads into the next', !cutOff.length, cutOff);
const read = tips.map(([id, , p]) => [id, p, readTimes(p, 1.7)]);
ok('each one stays up long enough to read, one at a time', read.every(([, p, t]) => t.every((x, i) => x.t1 - x.t0 >= 1.1 && x.text.length / (x.t1 - x.t0) <= READ && (!i || Math.abs(x.t0 - t[i - 1].t1) < 0.001))));
ok('and a whole tip is done in under eleven seconds', read.every(([, , t]) => t[t.length - 1].t1 < 12.7), read.map(([id, , t]) => [id, t[t.length - 1].t1]));

section('One to shoot next');
const names = [...SPOTS.map((s) => s[0]), ...KINDS.map((k) => k.name), ...IDEAS.map((x) => x.name)], ids = [...KINDS, ...IDEAS].map((x) => x.id);
ok('every idea has its own name and says how to shoot it', new Set(ids).size === ids.length && IDEAS.every((x) => names.filter((n) => n === x.name).length === 1 && kindNamed(x.name) === x.id && x.how.length > 40 && x.how.length < 190), IDEAS.filter((x) => x.how.length >= 190).map((x) => x.id));
ok('the name and the opening line fit on a strip of tape', IDEAS.every((x) => x.name.length <= 28 && x.hooks.every((k) => k.length <= 34)), IDEAS.filter((x) => x.name.length > 28 || x.hooks.some((k) => k.length > 34)).map((x) => x.id));
const months = Array.from({ length: 12 }, (_, i) => i + 1);
ok('nothing out of season, and never fewer than fifteen to pick from', months.every((m) => { const q = ideaQueue(m); return q.length >= 15 && q.every((x) => !x.when || x.when.includes(m)); }));
ok("a season's idea comes up second at the latest, the one that runs out soonest first", months.every((m) => { const q = ideaQueue(m).filter((x) => x.when), left = q.map((x) => (lastMonth(x, m) - m + 12) % 12); return !q.length || (ideaQueue(m).indexOf(q[0]) < 2 && left.every((n, i) => !i || n >= left[i - 1])); }));
ok('"good through" counts past New Year', lastMonth(IDEAS.find((x) => x.id === 'cowl'), 10) === 1 && lastMonth(IDEAS.find((x) => x.id === 'cowl'), 1) === 1 && lastMonth(IDEAS[0], 5) === 0);
ok("what he's already shot isn't offered again", !ideaQueue(12, ['belt', 'cowl']).some((x) => x.id === 'belt' || x.id === 'cowl') && ideaQueue(12, IDEAS.map((x) => x.id)).length === 0);
const typed = { say: 'My own words' }, fresh = {}, mind = {}; teach(typed, IDEAS[0]); teach(fresh, IDEAS[0]); teach(mind, IDEAS[0]); teach(mind, kindOf('seat'));
ok('a tip only goes on when he taps for it, and changing what it is never touches his own words', typed.say === 'My own words' && !fresh.say && !mind.say);

section('Lining the words up with his voice');
// a pretend talker: each phrase takes as long as its syllables do, a real breath after a full stop, hardly any inside a sentence
const speakIt = (p, seed) => {
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, marks = [], starts = []; let t = 0.6 + rnd();
  for (const x of p) { const d = syllables(x) * (0.17 + rnd() * 0.05); starts.push(t); marks.push([t, t + d]); t += d + (/[.!?]$/.test(x) ? 0.35 + rnd() * 0.6 : /[,;:]$/.test(x) ? 0.14 + rnd() * 0.15 : 0.02); }
  const joined = []; for (const m of marks) { const l = joined[joined.length - 1]; if (l && m[0] - l[1] < 0.1) l[1] = m[1]; else joined.push([...m]); } return { marks: joined, starts, end: t };
};
const miss = [], order = []; for (const [id, , p] of tips) for (let n = 1; n < 9; n++) { const v = speakIt(p, n * 991), t = speakTimes(p, v.marks); t.forEach((x, i) => { miss.push([Math.abs(x.t0 + 0.06 - v.starts[i]), id, x.text]); if (x.t1 <= x.t0 || (i && x.t0 < t[i - 1].t1 - 0.001)) order.push([id, i]); }); }
miss.sort((a, b) => a[0] - b[0]); ok('nine phrases in ten show within a quarter second of him saying them', miss[Math.floor(miss.length * 0.9)][0] < 0.25, miss[Math.floor(miss.length * 0.9)]);
ok('none is ever badly off, and they never overlap', miss[miss.length - 1][0] < 0.8 && !order.length, [miss[miss.length - 1], order.slice(0, 3)]);
const rate = 16000, room = (sec, loud) => { let s = 7; const d = new Float32Array(sec * rate); for (let i = 0; i < d.length; i++) { s = (s * 16807) % 2147483647; d[i] = (s / 2147483647 - 0.5) * 2 * loud; } return d; };
const spoken = (loud) => { const d = room(6, 0.004 * loud); for (const [a, b] of [[1, 2.2], [3, 3.5], [4, 5.1]]) for (let i = a * rate; i < b * rate; i++) d[i | 0] += Math.sin(i * 0.07) * 0.3 * loud; return d; };
const at = (d) => talking(d, rate).map((m) => m.map((x) => Math.round(x * 10) / 10));
ok('it hears when he starts and stops, loud or quiet', [1, 0.08].every((l) => JSON.stringify(at(spoken(l))) === '[[1,2.2],[3,3.5],[4,5.1]]'), [at(spoken(1)), at(spoken(0.08))]);
ok('silence, a hissing room and a running vacuum are not him talking', !talking(new Float32Array(rate * 3), rate).length && !talking(room(3, 0.01), rate).length && !talking(room(3, 0.4), rate).length);
ok('it can tell reading the words from saying something else', tips.every(([, t, p]) => readsLike(t, speakIt(p, 5).marks)) && !readsLike(tips[0][1], [[0.5, 1.4]]) && !readsLike('Dry first.', [[0, 20]]));

section('A second look at the before while he is still talking');
const long = looksBack(5, 25);
ok('it waits for the clean photo to land, comes back every few seconds, and is gone before the end', long.length === 4 && long[0].t0 >= 6.4 && long.every((x, i) => x.t1 <= 25 && (!i || x.t0 - long[i - 1].t1 > 2)), long);
ok('a reel with nothing left to say never gets one', !looksBack(5, 6.35).length && !looksBack(5, 8).length);
ok('talking longer never moves the ones he already saw while recording', JSON.stringify(looksBack(5, 60).slice(0, 4)) === JSON.stringify(long));

section('Every reel as loud as the next');
// The standard's own check: a 1 kHz tone reads the same as its level, in both ears.
const RATE = 48000, tone = (secs, amp, hz = 1000) => Float32Array.from({ length: secs * RATE }, (_, i) => amp * Math.sin(2 * Math.PI * hz * i / RATE)), pair = (d) => [d, d.slice()], tall = (d) => d.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
ok('the meter reads a known tone right', Math.abs(loudness(pair(tone(3, 0.1))) + 20) < 0.15, loudness(pair(tone(3, 0.1))));
ok('a low hum counts for less, the way it does to an ear', loudness(pair(tone(3, 0.1, 50))) < loudness(pair(tone(3, 0.1))) - 3);
const soft = pair(tone(6, 0.09)), loud = pair(tone(6, 0.7)); level(soft); level(loud);
ok('a quiet one and a loud one come out the same', Math.abs(loudness(soft) - TARGET) < 0.5 && Math.abs(loudness(loud) - TARGET) < 0.5, [loudness(soft), loudness(loud)]);
const spiky = pair(tone(6, 0.06)); for (const d of spiky) for (let k = 0; k < 9; k++) for (let i = 0; i < 40; i++) d[RATE * 0.5 * (k + 1) + i] = 0.95 * (i % 2 ? 1 : -1); level(spiky);
ok('a spike is held down, never clipped', tall(spiky[0]) <= 0.8001 && tall(spiky[0]) > 0.5, tall(spiky[0]));
ok('it ends in silence, not a click', Math.abs(spiky[0][spiky[0].length - 1]) < 0.001);
const none = pair(new Float32Array(RATE)); level(none); ok("silence stays silence", tall(none[0]) === 0);

section('Safe to have on an open web address');
const text = files.filter((f) => /\.(js|css|html|webmanifest|json)$/.test(f) && !/\/lib\//.test(f)).map((f) => [rel(f), fs.readFileSync(f, 'utf8')]);
ok('no em dash anywhere in it', !text.some(([, s]) => /\u2014|&mdash;|&#8212;/.test(s)), text.filter(([, s]) => /\u2014|&mdash;|&#8212;/.test(s)).map((x) => x[0]));
ok('no email, no key, no customer phone number', !text.some(([, s]) => /[\w.]+@[\w-]+\.\w{2,}|api[_-]?key|Bearer |\+1\d{10}/i.test(s)), text.filter(([, s]) => /[\w.]+@[\w-]+\.\w{2,}|api[_-]?key|Bearer |\+1\d{10}/i.test(s)).map((x) => x[0]));
ok("it never calls the dashboard's private routes", !text.some(([, s]) => /['"`]\/api\//.test(s)));
const jpg = files.filter((f) => /samples\/.*\.jpg$/.test(f));
ok('the sample photos carry no location or camera data', jpg.length >= 10 && jpg.every((f) => !fs.readFileSync(f).subarray(0, 4096).includes(Buffer.from('Exif'))), jpg.filter((f) => fs.readFileSync(f).subarray(0, 4096).includes(Buffer.from('Exif'))).map(rel));
ok('light enough to open on a phone signal (under 6 MB)', files.reduce((a, f) => a + fs.statSync(f).size, 0) < 6e6, Math.round(files.reduce((a, f) => a + fs.statSync(f).size, 0) / 1e4) / 100 + ' MB');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
