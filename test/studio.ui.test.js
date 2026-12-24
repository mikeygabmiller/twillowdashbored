// 50/50 (/studio/) the way he uses it: open it on a phone, hand it two photos in the wrong
// order, get a finished reel without touching anything else. Then wash one by finger, shoot
// a job with the see-through camera, and open the whole thing with no signal.
//
// Served from a real address on this machine instead of page.route, because the offline copy
// (a service worker) only works on one.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PUB = fileURLToPath(new URL('../public/', import.meta.url)), SAMPLES = path.join(PUB, 'studio/samples/');
const TYPE = { html: 'text/html', js: 'text/javascript', woff2: 'font/woff2', css: 'text/css', jpg: 'image/jpeg', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json' };
let pass = 0, fail = 0, down = false, version = '';
const ok = (n, c, x) => { if (c) { pass++; console.log('  ✓', n); } else { fail++; console.log('  ✗', n, x !== undefined ? '→ ' + JSON.stringify(x).slice(0, 400) : ''); } };
const section = (s) => console.log('\n' + s);

const server = http.createServer((q, r) => {
  if (down) return q.socket.destroy();
  const u = decodeURIComponent(q.url.split('?')[0]); let f = path.join(PUB, u);
  if (u.endsWith('/index.html')) { r.writeHead(307, { location: u.slice(0, -10) }); return r.end(); }   // what Cloudflare does
  if (u.endsWith('/')) f += 'index.html';
  fs.readFile(f, (e, d) => {
    if (e) { r.statusCode = 404; return r.end(); }
    if (version && u.endsWith('/sw.js')) d = Buffer.from(d.toString().replace(/fifty-[0-9a-f]+/, 'fifty-' + version));
    r.setHeader('content-type', TYPE[f.split('.').pop()] || 'application/octet-stream'); r.end(d);
  });
});
await new Promise((go) => server.listen(0, '127.0.0.1', go));
const url = `http://localhost:${server.address().port}/studio/`;

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--autoplay-policy=no-user-gesture-required'] });
const errs = [];
const open = async (o = {}) => {
  const c = await browser.newContext({ viewport: { width: 384, height: 760 }, hasTouch: true, isMobile: true, ...o }), p = await c.newPage(); p.setDefaultTimeout(30000);
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  return { c, p };
};
const go = (p, h) => p.evaluate((x) => { location.hash = '#' + x; }, h);
const jobNow = (p) => p.evaluate(async () => { const S = await import('/studio/js/store.js'), j = await S.getJob(location.hash.split('/')[2]); return { title: j.title, kind: j.kind, reel: j.reel, recap: j.recap, spots: j.spots.map((s) => ({ name: s.name, tool: s.tool, on: s.on, ok: !!(s.fit && s.fit.ok), n: s.fit && s.fit.n, hand: s.hand ? s.hand.length : 0, before: s.before, after: s.after })) }; });
// how much is going on in the picture: a blank or wiped canvas scores near zero
const busy = (p) => p.evaluate(() => { const c = document.querySelector('.reel canvas'), x = document.createElement('canvas'); x.width = x.height = 40; const g = x.getContext('2d'); g.drawImage(c, 0, 0, 40, 40); const d = g.getImageData(0, 0, 40, 40).data; let m = 0, v = 0; for (let i = 0; i < d.length; i += 4) m += d[i + 1]; m /= 1600; for (let i = 0; i < d.length; i += 4) v += (d[i + 1] - m) ** 2; return Math.sqrt(v / 1600); });
const tidy = (p) => p.evaluate(() => {
  const W = document.documentElement.clientWidth, o = [], slides = (e) => { for (let q = e.parentElement; q; q = q.parentElement) if (/auto|scroll/.test(getComputedStyle(q).overflowX) && q.scrollWidth > q.clientWidth + 1) return true; return false; };
  if (document.documentElement.scrollWidth > W + 1) o.push('the page slides sideways');
  for (const e of document.querySelectorAll('button,h1,h2,h3,p,label,input')) {
    const b = e.getBoundingClientRect(), s = getComputedStyle(e), n = (e.getAttribute('aria-label') || e.textContent).slice(0, 26); if (!b.width || !b.height || s.visibility === 'hidden' || e.closest('.off-screen') || e.classList.contains('off-screen')) continue;
    if ((b.right > W + 1 || b.left < -1) && !slides(e)) o.push('off the side: ' + n);
    if (e.scrollWidth > e.clientWidth + 2 && s.overflow !== 'visible' && e.tagName !== 'INPUT' && s.textOverflow !== 'ellipsis') o.push('cut off: ' + n);
    if (e.tagName === 'BUTTON' && b.height < 38 && !e.closest('.swatches')) o.push('small to tap: ' + n);
  }
  return [...new Set(o)];
});

try {
  const { c, p } = await open(); let loads = 0; p.on('load', () => loads++);
  section('Opening it');
  await p.goto(url); await p.waitForSelector('.tile');
  ok('his four sample jobs are there on the first open', await p.locator('.tile').count() === 4);
  ok('the two ways to start are on the first screen', await p.locator('text=Shoot a job').isVisible() && await p.locator('text=Use photos').isVisible());
  const off = []; const chk = async (n) => (await tidy(p)).forEach((x) => off.push(n + ': ' + x)); await p.waitForTimeout(500); await chk('home');
  const says = () => p.locator('.idea canvas').getAttribute('aria-label'), one1 = await says(); await p.click('.idea >> text=Another idea'); const two2 = await says(), three3 = (await p.click('.idea >> text=Another idea'), await says());
  ok('it offers one thing to shoot next, and another when he asks', !!one1 && new Set([one1, two2, three3]).size === 3, [one1, two2, three3]); await chk('ideas');
  const again = await c.newPage(); await again.goto(url); const later1 = await again.locator('.idea canvas').getAttribute('aria-label'); await again.close(); ok("and it's still the one he left it on the next time", later1 === three3, [later1, three3]);

  section('Two photos, wrong order, nothing else touched');
  const t0 = Date.now(), [pick] = await Promise.all([p.waitForEvent('filechooser'), p.click('text=Use photos')]);
  await pick.setFiles([SAMPLES + 'rav4-after.jpg', SAMPLES + 'rav4-before.jpg']);
  await p.waitForURL(/#\/job\/(?!s-)/); await p.waitForSelector('.tool'); await p.waitForTimeout(400);
  const j = await jobNow(p); ok('it lands on a finished reel', j.spots.length === 1 && j.spots[0].on, j); ok('the photos lined up by themselves', j.spots[0].ok && j.spots[0].n > 60, j.spots[0]);
  console.log('    (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s from picking to playing)');
  const like = await p.evaluate(async () => {
    const S = await import('/studio/js/store.js'), P = await import('/studio/js/photos.js'), k = (await S.getJob(location.hash.split('/')[2])).spots[0];
    const small = (q) => { const x = document.createElement('canvas'); x.width = x.height = 48; const g = x.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(q, 0, 0, 48, 48); return g.getImageData(0, 0, 48, 48).data; };
    const file = async (n) => { const i = new Image(); i.src = '/studio/samples/' + n; await i.decode(); return small(i); }, kept = async (id) => { const q = await P.picture(id); return small(q.c || q); };
    const gap = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return Math.round(s / a.length * 100) / 100; };
    const [db, da, kb, ka] = [await file('rav4-before.jpg'), await file('rav4-after.jpg'), await kept(k.before), await kept(k.after)];
    return { beforeIsBefore: gap(kb, db), beforeIsAfter: gap(kb, da), afterIsAfter: gap(ka, da) };
  });
  ok('and it knew which one was the before', like.beforeIsBefore < 8 && like.afterIsAfter < 8 && like.beforeIsAfter > like.beforeIsBefore * 3, like);
  ok('it asks what it is, so the right tool and tip come with it', await p.locator('.ask').count() === 1);
  await p.locator('.ask button', { hasText: 'Cargo area' }).first().click(); await p.waitForTimeout(400);
  const j2 = await jobNow(p); ok('one tap picks the tool that suits it', j2.kind === 'cargo' && j2.reel.tool === 'spray', j2.reel);

  section('A whole day of photos at once');
  const day = await p.evaluate(async () => {
    const P = await import('/studio/js/photos.js'), U = await import('/studio/js/util.js'), T = Date.UTC(2026, 9, 1, 18), H = 3600e3;
    const get = async (n, taken) => { const x = await P.readFile(new File([await (await fetch('/studio/samples/' + n + '.jpg')).blob()], n + '.jpg', { type: 'image/jpeg', lastModified: 1 })); return { ...x, id: n, taken }; };
    const names = ['rav4-after', 'mat-before', 'seat-after', 'cargo-before', 'wheel-before', 'rav4-before', 'mat-after', 'seat-before', 'cargo-after', 'wheel-after'], list = [];
    for (const [i, n] of names.entries()) list.push(await get(n, T + (/before/.test(n) ? 0 : 3 * H) + i * 20e3));
    const all = await P.pairUp(list), as = (r) => ({ pairs: r.pairs.map((q) => q.before.id + '>' + q.after.id).sort(), loose: r.loose.map((x) => x.id), extra: r.extra.map((x) => x.id) });
    // Two afters a few seconds apart look far more like each other than like the before.
    const A = list.find((x) => x.id === 'mat-after'), k = U.makeCanvas(A.w * 0.97, A.h * 0.97); k.getContext('2d').drawImage(A.c, -A.w * 0.015, -A.h * 0.015);
    const twice = await P.pairUp([list.find((x) => x.id === 'mat-before'), A, { ...A, c: k, w: k.width, h: k.height, id: 'mat-after again', taken: A.taken + 15e3 }]);
    const mixed = []; for (const [b, a] of [['seat', 'wheel'], ['cargo', 'seat'], ['wheel', 'mat'], ['mat', 'rav4']]) if ((await P.lineUp(list.find((x) => x.id === b + '-before').c, list.find((x) => x.id === a + '-after').c)).ok) mixed.push(b + ' on ' + a);
    // A side-by-side he made himself, next to ten ordinary photos that must never be cut in half.
    const B = list.find((x) => x.id === 'seat-before'), S = list.find((x) => x.id === 'seat-after'), side = U.makeCanvas(1200, 800), g = side.getContext('2d'); [B, S].forEach((x, i) => g.drawImage(x.c, x.w * 0.08, 0, x.h * 0.75, x.h, i * 600, 0, 600, 800));
    const two = await P.splitPicture({ c: side, w: 1200, h: 800, name: 'side.jpg' }), cut = []; for (const x of list) if (await P.splitPicture(x)) cut.push(x.id);
    return { all: as(all), twice: as(twice), mixed, side: two && [two.before.w, two.after.w, two.fit.ok], cut };
  });
  ok('ten photos in any order come out as the five right pairs', day.all.pairs.join() === 'cargo,mat,rav4,seat,wheel'.split(',').map((n) => `${n}-before>${n}-after`).join() && !day.all.loose.length, day.all);
  ok("two afters in a row don't pair with each other", day.twice.pairs.length === 1 && /^mat-before>mat-after/.test(day.twice.pairs[0]) && day.twice.extra.length === 1, day.twice);
  ok('two photos of different spots are never bent onto each other', !day.mixed.length, day.mixed);
  ok('a side-by-side is cut where the two photos meet', day.side && Math.abs(day.side[0] - 600) < 12 && Math.abs(day.side[1] - 600) < 12 && day.side[2], day.side);
  ok('and an ordinary photo never is', !day.cut.length, day.cut);

  section('Every way to wash it draws a picture');
  const tools = await p.evaluate(async () => (await import('/studio/js/tools.js')).TOOLS.map((t) => t.id)), blank = [];
  await p.evaluate(() => { const b = document.querySelector('.mute'); if (b.getAttribute('aria-label') === 'Turn sound off') b.click(); });
  for (const t of tools) { await p.click(`[data-tool=${t}]`); await p.waitForTimeout(650); const b = await busy(p); if (b < 4) blank.push([t, b]); }
  ok(`all ${tools.length} of them`, tools.length === 10 && !blank.length, blank);
  for (const t of ['words', 'sound', 'look', 'spots']) { await p.click('#tab-' + t); await p.waitForTimeout(150); await chk(t); }
  await p.click('#tab-wash'); await p.waitForTimeout(150); await chk('wash');

  section('Where the camera looks');
  const look = await p.evaluate(async () => {
    const P = await import('/studio/js/photos.js'), Y = await import('/studio/js/player.js'), U = await import('/studio/js/util.js'), D = await import('/studio/js/engine.js');
    const base = (await P.readFile(new File([await (await fetch('/studio/samples/rav4-after.jpg')).blob()], 'x.jpg', { type: 'image/jpeg' }))).c, E = await Y.makeEngine(U.makeCanvas(270, 480)), out = {};
    // Crumbs on one side of a wide photo, and the sun moved on the other, which isn't dirt. At a
    // fifth, that's a clear patch of sun. Past a quarter the sun can win ("Choose what to show").
    for (const [side, x0, sun] of [['left', 0.04, 0.68], ['right', 0.72, 0]]) {
      const b = U.makeCanvas(base.width, base.height), a = U.makeCanvas(base.width, base.height), gb = b.getContext('2d'), ga = a.getContext('2d'), W = base.width, H = base.height; gb.drawImage(base, 0, 0); ga.drawImage(base, 0, 0);
      let s = 9; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 700; i++) { gb.fillStyle = r() < 0.5 ? '#c9a06a' : '#e8d3ab'; gb.fillRect((x0 + r() * 0.24) * W, (0.3 + r() * 0.6) * H, 5 + r() * 9, 4 + r() * 7); }
      ga.fillStyle = 'rgba(255,240,205,.20)'; ga.fillRect(sun * W, 0, 0.32 * W, H);
      const fit = await P.lineUp(b, a); E.clearPairs(); E.addPair({ before: b, after: a, fit: fit.ok ? fit : {} }, 700); E.set({ ...D.DEFAULT_REEL, tool: 'steam', hook: 'x', say: '', end: false }); E.build();
      const g = E.segs[0], path = g.pl.path; out[side] = { looks: g.fx / g.rt.asp, lands: E.cam(g, g.t1 - 0.02).x / g.rt.asp, from: path[0].x / g.rt.asp, to: path[path.length - 1].x / g.rt.asp };
    }
    E.dispose(); return out;
  });
  ok('it opens on the crumbs, not on the sunny side', look.left.looks < 0.4 && look.right.looks > 0.6, look);
  ok('the crumbs get cleaned last', look.left.from > look.left.to && look.right.from < look.right.to, look);
  ok('and the after is a picture of where they were', Math.abs(look.left.lands - look.left.looks) < 0.06 && Math.abs(look.right.lands - look.right.looks) < 0.06, look);
  const aim = () => p.evaluate(async () => { const S = await import('/studio/js/store.js'), j = await S.getJob('s-rav4'); return j.spots[0].focus || null; });
  await go(p, '/job/s-rav4'); await p.waitForSelector('.tool'); await p.click('#tab-look'); await p.click('text=Choose what to show'); await p.waitForSelector('.w-pic'); await p.waitForTimeout(300); await chk('choose what to show');
  const pic = await p.locator('.w-pic').boundingBox(); await p.mouse.move(pic.x + pic.width * 0.5, pic.y + pic.height * 0.5); await p.mouse.down(); await p.mouse.move(pic.x + pic.width * 0.08, pic.y + pic.height * 0.5, { steps: 4 }); await p.mouse.up();
  await p.click('text=Show this part'); await p.waitForSelector('.washer', { state: 'detached' }); await p.waitForTimeout(700); const own = await aim(); ok('he can drag the frame onto the part he wants', own && own.x < 0.3, own);
  await p.click('text=Choose what to show'); await p.waitForSelector('.w-pic'); await p.click('text=Pick for me'); await p.waitForSelector('.washer', { state: 'detached' }); await p.waitForTimeout(700); ok('and hand it back', (await aim()) === null, await aim());
  await p.click('#tab-wash');

  section('Washing it with a finger');
  await p.click('[data-tool=spray]'); await p.click('text=Wash it yourself'); await p.waitForSelector('.w-pad'); await p.waitForTimeout(900); await chk('finger wash');
  const box = await p.locator('.w-pad').boundingBox(), at = (x, y) => [box.x + box.width * x, box.y + box.height * y];
  await p.mouse.move(...at(0.03, 0.12)); await p.mouse.down();
  for (let r = 0; r < 6; r++) for (let i = 0; i <= 5; i++) await p.mouse.move(...at(0.03 + 0.94 * (r % 2 ? 1 - i / 5 : i / 5), 0.12 + r * 0.155));
  await p.mouse.up(); const pct = parseInt(await p.locator('.w-foot output').textContent(), 10); ok('it counts what he has cleaned', pct > 90, pct);
  await p.waitForTimeout(300); if (await p.locator('.w-foot .btn.red').count()) await p.click('.w-foot .btn.red').catch(() => {});
  await p.waitForSelector('.washer', { state: 'detached' }); await p.waitForTimeout(600);
  const j3 = await jobNow(p); ok('and his own wash is now the video', j3.spots[0].hand > 20, j3.spots[0]);

  section('Showing the customer');
  await go(p, '/show/s-rav4'); await p.waitForSelector('.big .split'); await p.waitForTimeout(300); await chk('customer view');
  ok('full screen, with his logo', await p.locator('.sig').isVisible());

  section('Keeping his photos, and deleting by accident');
  const mine = (await p.evaluate(async () => { const S = await import('/studio/js/store.js'); await S.saveJob(S.newJob({ title: 'Throwaway', spots: [S.newSpot({ before: 'sample:mat-before', after: 'sample:mat-after' })] })); return (await S.listJobs()).find((j) => !j.sample && j.title !== 'Throwaway').id; }));
  await go(p, '/'); await p.waitForSelector('.tile'); await p.waitForTimeout(500);
  const got = [], more = async (name, item) => { await p.locator('.tile', { hasText: name }).first().locator('[aria-label^="More for"]').click(); await p.waitForSelector('.sheet .items'); await p.waitForTimeout(300); await chk('job menu'); await p.locator('.sheet .item', { hasText: item }).click(); await p.waitForSelector('.sheet', { state: 'detached' }); };
  const title = await p.evaluate(async (id) => (await (await import('/studio/js/store.js')).getJob(id)).title, mine); p.on('download', (d) => got.push(d.suggestedFilename()));
  await more(title, 'Save photos to phone'); await p.waitForSelector('text=2 photos saved to your downloads'); await p.waitForTimeout(200);
  ok('both photos come out, named before and after', got.length === 2 && /-before\.jpg$/.test(got[0]) && /-after\.jpg$/.test(got[1]), got);
  ok('the newest job is the big one at the top', /Throwaway/.test(await p.textContent('.hero'))); await more('Throwaway', 'Delete'); await p.waitForTimeout(700); const hid = [await p.locator('.tile', { hasText: 'Throwaway' }).count(), /Throwaway/.test(await p.textContent('.hero'))];
  await more(title, 'Delete'); await p.waitForTimeout(500); await p.click('.toast button'); await p.waitForTimeout(6800);
  const left = await p.evaluate(async (id) => { const S = await import('/studio/js/store.js'), l = await S.listJobs(); return { mine: l.some((j) => j.id === id), thrown: l.some((j) => j.title === 'Throwaway') }; }, mine);
  ok('a deleted job is off the whole screen, the big picture too', !hid[0] && !hid[1], hid); ok('Undo keeps the job, and a job he meant to delete is really gone', left.mine && !left.thrown && await p.locator('.tile', { hasText: title }).first().isVisible(), left);

  section('A recap of several jobs');
  await go(p, '/'); await p.waitForSelector('.tile'); await p.click('text=Make a recap'); await p.waitForSelector('.picks'); await p.waitForTimeout(500); await chk('recap');
  ok('it picks the jobs for him', /from 5 jobs/.test(await p.textContent('.foot .btn')), await p.textContent('.foot .btn'));
  await p.click('.foot .btn'); await p.waitForURL(/#\/job\/(?!s-)/); await p.waitForSelector('.tool'); await p.waitForTimeout(700); const rec = await jobNow(p);
  ok('one spot from each, every one washed a different way', rec.spots.length === 5 && new Set(rec.spots.map((s) => s.tool)).size === 5 && rec.spots.every((s) => s.ok), rec.spots.map((s) => [s.name, s.tool]));
  ok("it doesn't name a month the photos can't prove", rec.recap.of === '' && rec.reel.hook === 'A few of my favorites.', [rec.recap, rec.reel.hook]);
  await p.click('.chips [role=radio] >> nth=2'); await p.waitForTimeout(200); await p.click('[data-tool=slide]'); await p.waitForTimeout(600); const rec2 = await jobNow(p);
  ok('he can change one spot and leave the rest', rec2.spots[1].tool === 'slide' && rec2.spots.every((s, i) => i === 1 || s.tool === rec.spots[i].tool), rec2.spots.map((s) => s.tool)); await chk('recap, wash');
  await p.click('#tab-spots'); await p.waitForTimeout(200); await chk('recap, photos'); await p.click('.spot .nm >> nth=1'); await p.waitForSelector('#sp-n'); await p.waitForTimeout(300); await chk('one spot'); await p.fill('#sp-n', 'Kid row'); await p.keyboard.press('Enter'); await p.waitForTimeout(700);
  ok('and name it', (await jobNow(p)).spots[1].name === 'Kid row' && /Kid row/.test(await p.locator('.spot').nth(1).textContent()));
  const kept = await p.evaluate(async () => {
    const S = await import('/studio/js/store.js'), all = await S.listJobs(), r = all.find((j) => j.recap), mine = all.find((j) => !j.sample && !j.recap), id = mine.spots[0].before, has = async (x) => !!(await S.getPhoto(x)), o = { shared: r.spots.some((s) => s.before === id) };
    const twin = await S.saveJob(S.newJob({ title: 'twin', spots: [S.newSpot({ before: id, after: mine.spots[0].after })] })); await S.removeJob(twin); o.afterTwin = await has(id); await S.removeJob(r); o.afterRecap = await has(id);
    const lone = await S.addPhoto(new Blob(['x'], { type: 'image/jpeg' }), { w: 1, h: 1, taken: 0 }), solo = await S.saveJob(S.newJob({ title: 'solo', spots: [S.newSpot({ before: lone.id })] })); await S.removeJob(solo); o.goneWhenUnused = !(await has(lone.id)); return o;
  });
  ok('deleting a job never takes a photo another one still uses', kept.shared && kept.afterTwin && kept.afterRecap && kept.goneWhenUnused, kept);

  section('A tip on the screen, and no microphone');
  await go(p, '/job/s-rav4'); await p.waitForSelector('.tool'); await p.click('#tab-words'); await p.click('text=Use a tip for the cargo area'); await p.waitForTimeout(500);
  ok('one tap puts a tip on it', /along the grooves/.test((await jobNow(p)).reel.say)); await chk('words');
  const wall = () => p.evaluate(async () => { const { getPlayer } = await import('/studio/js/app.js'), e = (await getPlayer()).E; return { d: e.duration, card: !!(e.wall && e.wall.card) }; }), bare = await wall();
  await p.click('text=Add a real Google review'); await p.waitForSelector('.quote'); await p.waitForTimeout(500); const one = [await p.textContent('.quote blockquote'), await p.textContent('.quote figcaption b')], with1 = await wall(); await chk('a review');
  ok('a review goes on the last screen, with time to read it', with1.card && with1.d > bare.d + 1.5 && one[0].length > 10, [bare, with1]); ok("he can't type over a customer's words", await p.locator('.quote input, .quote textarea, .quote [contenteditable]').count() === 0);
  await p.click('text=Show a different one'); await p.waitForTimeout(500); ok('one tap shows another', await p.textContent('.quote blockquote') !== one[0] && (await jobNow(p)).reel.review.text !== one[0]);
  await p.click('[aria-label="Take the review off"]'); await p.waitForTimeout(400); ok('and it comes off again', !(await jobNow(p)).reel.review && !(await wall()).card);
  await p.click('#tab-sound'); await p.click('text=Talk over it'); await p.waitForSelector('.talker'); await p.waitForTimeout(250); await chk('talk over it'); ok('the words to read are already there', /along the grooves/.test(await p.inputValue('#t-w')));
  await p.click('#t-w'); await p.waitForTimeout(200); ok('tapping the words never hides the record button for good', await p.locator('.rec').isVisible());
  await p.click('.rec'); await p.waitForSelector('text=Try again'); ok('with no microphone it says so and how to fix it', /microphone/i.test(await p.textContent('.talker .w-foot'))); await p.click('.talker [aria-label=Cancel]'); await p.waitForSelector('.talker', { state: 'detached' });
  ok('and he is back on the reel, still playing', await p.locator('.reel canvas').count() === 1 && await busy(p) > 8);

  section('No camera');
  await go(p, '/shoot'); await p.waitForSelector('.nocam'); ok('it says so and offers another way', /camera/i.test(await p.locator('.nocam').textContent()) && await p.locator('.nocam button, .nocam a').count() > 0); await chk('no camera');
  ok('nothing off the side, cut off or too small to tap', !off.length, off);

  section('No signal');
  await go(p, '/'); await p.waitForSelector('.start'); await p.evaluate(() => navigator.serviceWorker.ready.then(() => new Promise((y) => { const f = () => (navigator.serviceWorker.controller ? y() : setTimeout(f, 60)); f(); })));
  ok('it saved itself for later without reloading', loads === 1, loads);
  down = true; server.closeAllConnections(); await p.reload(); await p.waitForSelector('.tile'); ok('it still opens, with his jobs', await p.locator('.tile').count() === 5);
  await p.evaluate(() => { const f = document.createElement('form'); f.method = 'POST'; f.enctype = 'multipart/form-data'; f.action = './share'; f.innerHTML = '<input type=file name=photos multiple id=shf>'; document.body.append(f); });
  await p.setInputFiles('#shf', [SAMPLES + 'cargo-after.jpg', SAMPLES + 'cargo-before.jpg']); await p.evaluate(() => document.querySelector('#shf').form.submit());
  await p.waitForURL(/#\/job\/(?!s-)/); await p.waitForSelector('.tool'); ok("photos sent from the phone's Share button still become a reel", (await jobNow(p)).spots[0].ok);
  down = false; version = 'bbbbbbbbbb'; loads = 0; await p.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update())); await p.waitForFunction(() => navigator.serviceWorker.getRegistration().then((r) => !!r.waiting)); await p.waitForTimeout(1500);
  ok('a new version never interrupts a job he has open', loads === 0, loads);
  await go(p, '/'); await p.waitForSelector('.tile'); await p.reload(); await p.waitForFunction(() => caches.keys().then((k) => k.includes('fifty-bbbbbbbbbb') && !navigator.serviceWorker.controller?.state.includes('redundant'))); await p.waitForTimeout(1200); await p.waitForSelector('.tile');
  ok('it takes over the next time he opens it, and his jobs are all still there', await p.locator('.tile').count() === 6); await c.close(); version = '';

  section('The see-through camera');
  // a pretend camera pointed at the RAV4: dirty on the first visit, then the same view, brighter
  const cam = await open({ permissions: ['camera'], serviceWorkers: 'block' }), q = cam.p;
  await q.addInitScript(() => {
    const cv = document.createElement('canvas'); cv.width = 1280; cv.height = 960; const g = cv.getContext('2d'), im = new Image(); im.src = '/studio/samples/rav4-before.jpg';
    setInterval(() => { if (!im.naturalWidth) return; g.filter = window.__after || sessionStorage.after ? 'brightness(1.12)' : 'none'; const s = Math.max(1280 / im.naturalWidth, 960 / im.naturalHeight); g.drawImage(im, (1280 - im.naturalWidth * s) / 2, (960 - im.naturalHeight * s) / 2, im.naturalWidth * s, im.naturalHeight * s); }, 90);
    navigator.mediaDevices.getUserMedia = async () => cv.captureStream(12);
  });
  await q.goto(url); await q.waitForSelector('.tile'); const next = () => q.locator('.idea canvas').getAttribute('aria-label'), was = await next(); await q.click('.idea >> text=Shoot this'); await q.waitForFunction(() => { const b = document.querySelector('.shutter'); return b && !b.disabled; });
  ok('"Shoot this" opens the camera on that spot', await q.locator('.spotrow [aria-pressed=true]').textContent() === was); await q.click('.shutter'); await q.waitForSelector('.pile'); await q.click('text=Done'); await q.waitForSelector('.waiting');
  ok('and home moves on to the next one', await next() !== was, [was, await next()]);
  await q.evaluate(() => { sessionStorage.after = '1'; }); await q.click('.waiting .open'); await q.waitForURL(/#\/job\//, { timeout: 45000 }); await q.waitForSelector('.tool'); const told = await jobNow(q), its = await q.evaluate(async (n) => (await import('/studio/js/ideas.js')).IDEAS.find((x) => x.name === n), was);
  ok('its reel opens with its own words, and no tip until he taps for one', told.kind === its.id && told.reel.hook === its.hooks[0] && !told.reel.say, [told.kind, told.reel.hook, told.reel.say]);
  await q.evaluate(() => { sessionStorage.removeItem('after'); }); await go(q, '/'); await q.waitForSelector('.idea'); await q.click('text=Shoot a job'); await q.waitForFunction(() => { const b = document.querySelector('.shutter'); return b && !b.disabled; }); await q.waitForTimeout(300);
  await q.click('.spotrow >> text=Cargo area'); await q.click('.shutter'); await q.waitForSelector('.pile'); await q.click('text=Done'); await q.waitForSelector('.waiting'); ok('the before is saved and waiting for its after', true);
  await q.evaluate(() => { sessionStorage.after = '1'; }); await q.click('.waiting .open'); await q.waitForSelector('.ghost:not([hidden])'); ok('the before shows through for the second visit', true);
  await q.waitForURL(/#\/job\//, { timeout: 45000 }); await q.waitForSelector('.tool'); const shot = await jobNow(q); ok('it took the after by itself once it lined up, and the reel was ready', shot.spots[0].ok && !!shot.spots[0].after, shot.spots[0]); await cam.c.close();

  section('Saving the video on a phone that fights back');
  // This Chromium can't write H.264, so the good path is checked by hand in real Chrome (docs/STUDIO.md).
  // Here the phone says it can and then fails every single way, and a video has to come out anyway.
  const bad = await open({ serviceWorkers: 'block' }), w = bad.p; await w.addInitScript(() => {
    window.tried = []; window.VideoEncoder = class { constructor() { this.state = 'unconfigured'; } configure(k) { this.state = 'configured'; this.k = k; } encode() { window.tried.push([this.k.width, this.k.hardwareAcceleration || '']); throw new Error('no'); } get encodeQueueSize() { return 0; } async flush() {} close() { this.state = 'closed'; } };
    window.VideoEncoder.isConfigSupported = async () => ({ supported: true });
  });
  await w.goto(url); await w.waitForSelector('.tile'); await w.evaluate(async () => { const E = await import('/studio/js/engine.js'); Object.assign(E.FORMATS['9:16'], { w: 270, h: 480 }); }); await go(w, '/job/s-mat'); await w.waitForSelector('.tool'); await w.waitForTimeout(500);
  await w.click('text=Save video'); await w.waitForSelector('.save.done', { timeout: 90000 }); const tried = await w.evaluate(() => window.tried);
  ok('it tries the chip, then software, then both smaller, by itself', JSON.stringify(tried) === JSON.stringify([[270, ''], [270, 'prefer-software'], [180, ''], [180, 'prefer-software']]), tried);
  const film = await w.evaluate(async () => { const v = document.querySelector('.save.done video'); if (!v.videoWidth) await new Promise((r) => { v.onloadeddata = r; setTimeout(r, 4000); }); return [v.videoWidth, v.videoHeight]; }); ok('and still comes out with a video', film[0] === 270 && film[1] === 480, film);
  ok("and says Instagram may not take it, before he finds out", /Instagram may not take this one/.test(await w.locator('.save.done .hint').first().textContent())); await bad.c.close();

  section('His voice over it');
  // a pretend microphone that says four words, with a breath between them
  const mic = await open({ permissions: ['microphone'], serviceWorkers: 'block' }), m = mic.p; await m.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => { const a = new AudioContext(), o = a.createOscillator(), g = a.createGain(), d = a.createMediaStreamDestination(); o.frequency.value = 190; g.gain.value = 0; o.connect(g); g.connect(d); o.start(); window.__talk = () => { const t = a.currentTime; [0.3, 1.2, 2.1, 3.0].forEach((x) => { g.gain.setValueAtTime(0.3, t + x); g.gain.setValueAtTime(0, t + x + 0.6); }); }; return d.stream; };
  });
  await m.goto(url); await m.waitForSelector('.tile'); await go(m, '/job/s-rav4'); await m.waitForSelector('.tool'); await m.click('#tab-sound'); await m.click('text=Talk over it'); await m.waitForSelector('.talker'); await m.click('.rec');
  await m.waitForSelector('.rec[aria-label="Stop recording"]'); await m.evaluate(() => window.__talk()); await m.waitForTimeout(3900); await m.click('.rec'); await m.waitForSelector('.talker .flip'); await m.waitForTimeout(200);
  (await tidy(m)).forEach((x) => off.push('hearing it back: ' + x)); await m.fill('#t-w', 'One. Two. Three. Four.'); await m.click('text=Use it'); await m.waitForSelector('.talker', { state: 'detached' }); await m.waitForTimeout(700);
  const spoke = async () => m.evaluate(async () => { const S = await import('/studio/js/store.js'), j = await S.getJob('s-rav4'), v = await S.getVoice('s-rav4'); return { voice: j && j.reel.voice, say: j && j.reel.say, kept: v ? v.blob.size : 0 }; }), v1 = await spoke();
  ok('it kept what he said, and knows when he was talking', v1.kept > 2000 && v1.voice && v1.voice.marks.length === 4 && v1.voice.marks.every(([a, b]) => Math.abs(b - a - 0.6) < 0.2), v1);
  ok('the words he fixed go with it', v1.say === 'One. Two. Three. Four.', v1.say);
  await m.click('[aria-label="Take your voice off"]'); await m.waitForTimeout(500); const v2 = await spoke(); await m.click('.toast button'); await m.waitForTimeout(500); const v3 = await spoke();
  ok('he can take it off, and Undo puts it back', v2.voice === null && v3.voice && v3.voice.at === v1.voice.at && v3.kept === v1.kept, [v2, v3]);
  const v4 = await m.evaluate(async () => { const S = await import('/studio/js/store.js'); await S.removeJob(await S.getJob('s-rav4')); return !!(await S.getVoice('s-rav4')); }); ok('deleting the job deletes the recording', v4 === false); await mic.c.close();
  ok('no errors on any screen', !errs.length, errs);
} catch (e) { fail++; console.log('  ✗ stopped: ' + e.message.split('\n')[0]); if (errs.length) console.log('    page errors: ' + JSON.stringify(errs).slice(0, 600)); }
await browser.close(); server.close(); server.closeAllConnections();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
