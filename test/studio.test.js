// 50/50 (/studio/), the parts that need no browser: that it opens (every file it asks for
// is there and exports what's imported), that the offline copy is current, that every
// automatic wash really reaches every corner, and that the words keep to his rules.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isCurrent, swPath } from '../scripts/studio-sw.mjs';
import { TOOLS, plan, NEVER } from '../public/studio/js/tools.js';
import { KINDS, SPOTS, TOWNS, captions, hooksFor, kindNamed, later, NOTES, EVERY_HOOK, REVIEWS } from '../public/studio/js/words.js';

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
ok('every kind of job starts with a tool that exists, and so does what a recap swaps in', KINDS.every((k) => [k.tool, ...k.also].every((x) => TOOLS.some((t) => t.id === x)) && !k.also.includes(k.tool)));
ok('every spot on the camera list is a kind it knows', SPOTS.every(([n, k]) => KINDS.some((x) => x.id === k) && kindNamed(n) === k));

section('His words');
const spots = (n) => Array.from({ length: n }, (_, i) => ({ id: 's' + i, on: true })), all = [];
for (const k of [...KINDS, { id: '' }]) for (const town of ['', ...TOWNS]) for (const n of [1, 3]) for (const ask of [false, true]) all.push({ k: k.id, town, n, ask, c: captions({ kind: k.id, town, spots: spots(n) }, { ask }) });
for (const of of ['', 'December', 'this year']) for (const towns of [[], ['Duvall'], ['Everett', 'Monroe', 'Snohomish']]) for (const ask of [false, true]) all.push({ k: 'recap', town: towns[0] || '', n: 4, ask, recap: true, c: captions({ kind: 'whole', recap: { of, towns }, spots: spots(4) }, { ask }) });
const each = (f) => all.filter((x) => !f(x)).slice(0, 2);
ok('no phone number in a Google post', !each((x) => !/\d{3}[-. )]*\d{3}[-. ]*\d{4}/.test(x.c.Google)).length);
ok('no hashtags on Facebook or Google', !each((x) => !/#/.test(x.c.Facebook + x.c.Google)).length);
ok('three to five hashtags on Instagram', !each((x) => { const n = (x.c.Instagram.match(/#\w+/g) || []).length; return n >= 3 && n <= 5; }).length);
ok('Instagram never prints a link, Facebook prints the real one when it asks', !each((x) => !/https?:/.test(x.c.Instagram) && (!x.ask || (/link in bio/.test(x.c.Instagram) && /https:\/\/mikeysdetailing\.com/.test(x.c.Facebook)))).length);
ok('only asks for the booking when he turns that on', !each((x) => x.ask || !/Want yours done/.test(Object.values(x.c).join(' '))).length);
ok("a recap of different cars never says it's the same car", all.filter((x) => x.recap).length === 18 && !each((x) => !x.recap || !/same car/i.test(Object.values(x.c).join(' '))).length && !hooksFor('whole', { of: 'December' }).some((x) => /same/i.test(x)));
ok('and names the towns the way he would', captions({ recap: { of: 'December', towns: ['Everett', 'Monroe', 'Snohomish'] }, spots: spots(4) }).Instagram.startsWith('A few from December, before and after. These were in Everett, Monroe and Snohomish.'));
ok('Duvall and Woodinville are in King County', captions({ kind: 'mat', town: 'Duvall', spots: spots(1) }).Instagram.includes('#kingcountywa') && !captions({ recap: { of: '', towns: ['Duvall'] }, spots: spots(4) }).Instagram.includes('#snohomishcounty') && captions({ kind: 'mat', town: 'Everett', spots: spots(1) }).Instagram.includes('#snohomishcounty'));
ok('exactly his twelve towns', TOWNS.length === 12 && !TOWNS.some((t) => /Lynnwood|Edmonds/.test(t)));
const said = [...all.flatMap((x) => Object.values(x.c)), ...KINDS.flatMap((k) => [...k.hooks, k.tip, k.ask, ...hooksFor(k.id)]), ...NOTES, ...EVERY_HOOK].join('\n');
ok('speaks as one person, never a team', !/\b(we|our|us|we're|we'll)\b/i.test(said), said.match(/.{0,30}\b(we|our|us|we're|we'll)\b.{0,30}/i));
ok('never claims to be licensed or insured, never names a price or his own car', !/licen[sc]ed|insured|\$\d|\bAccord\b/i.test(said));
const T = (d, h, m) => new Date(2026, 9, d, h, m).getTime();
ok('"3 hours later" only when the photos prove it', later(T(5, 13, 0), T(5, 16, 5)) === '3 hours 5 min later' && later(T(5, 13, 0), T(6, 9, 0)) === '' && later(0, T(5, 16, 0)) === '' && later(T(5, 16, 0), T(5, 13, 0)) === '', later(T(5, 13, 0), T(5, 16, 5)));
ok('reviews are whole: a name, a month and the words', REVIEWS.length > 2 && REVIEWS.every((r) => r.by && /^\w+ \d{4}$/.test(r.when) && r.text.length > 20));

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
