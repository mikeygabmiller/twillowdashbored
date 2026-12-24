// Makes a 50/50 reel from the command line, with the same code the phone runs. For checking
// a change by eye, and for making reels in a batch (new album photos, for instance).
//
//   node scripts/studio-render.mjs --pair before.jpg,after.jpg --hook "Same RAV4." --out reel.mp4
//   node scripts/studio-render.mjs --pair b.jpg,a.jpg --tool foam --stills 0.6,2.1,3.0 --out look.jpg
//
//   --pair B,A      two photos, in order. Repeat for more spots. One photo alone is taken as a
//                   side-by-side (before on the left) and cut in two. Add tool=foam and
//                   name=Back seat after the photos to give that spot its own. Blur a plate or
//                   a face with hidebefore=0.62:0.8:0.05 (across, down, size; + between two),
//                   and hideafter= the same. Lining up happens on the blurred photo.
//                   The camera finds what changed by itself; focus=0.7:0.6 points it.
//   --kind mat      what it is (see KINDS in words.js): picks the tool, the tip and the caption
//   --tool spray    or choose the tool yourself (see TOOLS in tools.js)
//   --say "text"    a tip to read while it washes, or `--say tip` for the one that suits --kind
//   --voice a.wav   somebody talking over it: the tools step back, --say follows the voice
//   --review "Monica M."   end on one of his real Google reviews (see REVIEWS in words.js)
//   --recap         the pairs are different cars, so the caption never says "same car"
//   --hook --note --town --format 9:16|4:5|1:1 --tape blue --beat none --speed 1 --seed 7
//   --no-sound --no-labels --no-end
//   --stills T,T    a sheet of frames instead of a video, or one frame at full size (a cover).
//   --at 0.5        half size, much quicker
//   --captions      also prints what to post with it
// A video needs ffmpeg. Frames are split between a few browsers because each one depends only
// on its time, never on the one before.
import { chromium } from 'playwright-core';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, readFile, mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { cpus, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const arg = { pair: [] }, av = process.argv.slice(2);
for (let i = 0; i < av.length; i++) {
  const k = av[i].replace(/^--/, ''); if (/^no-/.test(k) || k === 'captions' || k === 'recap') { arg[k] = true; continue; }
  const v = av[++i]; if (k === 'pair') arg.pair.push(v.split(',')); else arg[k] = v;
}
if (!arg.pair.length || !arg.out) { console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').filter((l) => l.startsWith('//')).map((l) => l.slice(3)).join('\n')); process.exit(1); }
const PUB = fileURLToPath(new URL('../public/', import.meta.url)), work = mkdtempSync(join(tmpdir(), 'fifty-')), out = resolve(arg.out), files = arg.pair.map((p) => p.filter((f) => !/^\w+=/.test(f)).map((f) => resolve(f))), own = arg.pair.map((p) => Object.fromEntries(p.filter((f) => /^\w+=/.test(f)).map((f) => [f.slice(0, f.indexOf('=')), f.slice(f.indexOf('=') + 1)])));
const lost = [...files.flat(), ...(arg.voice ? [resolve(arg.voice)] : [])].filter((f) => !existsSync(f)); if (lost.length) { console.error('No such file: ' + lost.join(', ')); process.exit(1); }
const TYPE = { html: 'text/html', js: 'text/javascript', woff2: 'font/woff2', css: 'text/css', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', json: 'application/json' };
const server = createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if (q.method === 'POST') { const b = []; q.on('data', (d) => b.push(d)); q.on('end', () => { writeFileSync(join(work, u.replace(/[^\w.]/g, '')), Buffer.concat(b)); r.end(); }); return; }
  if (u === '/') { r.setHeader('content-type', 'text/html'); return r.end('<!doctype html><link rel="stylesheet" href="/studio/studio.css"><body>'); }
  const m = /^\/in\/(\d+)\/(\d+)$/.exec(u), f = u === '/voice' ? resolve(arg.voice) : m ? files[+m[1]][+m[2]] : join(PUB, u);
  readFile(f, (e, d) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', TYPE[f.split('.').pop().toLowerCase()] || 'application/octet-stream'); r.end(d); });
});
await new Promise((go) => server.listen(0, '127.0.0.1', go));
const url = `http://localhost:${server.address().port}/`, stills = arg.stills ? arg.stills.split(',').map(Number) : null, N = stills ? 1 : Math.max(1, Math.min(4, +arg.jobs || Math.round(cpus().length / 2)));
const reel = { ...(arg.tool && { tool: arg.tool }), hook: arg.hook || '', note: arg.note || '', format: arg.format || '9:16', tape: arg.tape || 'blue', beat: arg.beat || 'none', speed: +arg.speed || 1, seed: +arg.seed || 7, sound: !arg['no-sound'], labels: !arg['no-labels'], end: !arg['no-end'] };

const hands = await Promise.all(Array.from({ length: N }, async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage(); p.on('pageerror', (e) => { console.error('page error: ' + e.message); process.exitCode = 1; }); await p.goto(url); return { b, p };
}));
const setup = async ({ n, own, reel, kind, scale, say, voice, recap, review }) => {
  const [P, H, W, E0, A, Y] = await Promise.all(['player', 'photos', 'words', 'engine', 'audio', 'say'].map((m) => import(`/studio/js/${m}.js`))), k = W.kindOf(kind), said = [];
  const c = document.createElement('canvas'), f = E0.FORMATS[reel.format]; c.width = Math.round(f.w * scale / 2) * 2; c.height = Math.round(f.h * scale / 2) * 2; const E = await P.makeEngine(c);
  const get = async (i, j) => { const r = await fetch(`/in/${i}/${j}`); return H.readFile(new File([await r.blob()], `${i}-${j}.jpg`, { type: r.headers.get('content-type') })); }; let ok = true;
  for (let i = 0; i < n.length; i++) {
    let two; if (n[i] === 1) { two = await H.splitPicture(await get(i, 0)); if (!two) throw new Error(`photo ${i + 1} doesn't look like a side-by-side`); two = [two.before, two.after]; } else two = [await get(i, 0), await get(i, 1)];
    ['hidebefore', 'hideafter'].forEach((k, j) => { const s = (own[i][k] || '').split('+').filter(Boolean).map((q) => q.split(':').map(Number)).map(([x, y, r]) => ({ x, y, r })); if (s.length) two[j] = { ...two[j], c: H.hideOn(two[j].c, s) }; });
    const fit = await H.lineUp(two[0].c, two[1].c); ok = ok && fit.ok; said.push(fit.ok ? `lined up (${fit.n} matching points, confidence ${fit.conf.toFixed(2)})` : "didn't line up"); E.addPair({ before: two[0].c, after: two[1].c, fit: fit.ok ? fit : {}, spot: 'p' + i, name: own[i].name || '', tool: own[i].tool || null, focus: own[i].focus ? { x: +own[i].focus.split(':')[0], y: +own[i].focus.split(':')[1] } : null }, n.length > 2 ? 1600 : n.length > 1 ? 1900 : 2200);
  }
  if (voice) { const b = window.V = await A.openVoice(await (await fetch('/voice')).blob()); reel.voice = { at: 1, dur: b.duration, marks: Y.talking(b.getChannelData(0), b.sampleRate) }; }
  reel.say = say === 'tip' ? W.sayFor({ kind, recap }) : say;
  if (review) { reel.review = W.REVIEWS.find((r) => r.by === review); if (!reel.review) throw new Error(`no review by ${review}`); }
  E.set({ ...E0.DEFAULT_REEL, ...reel, tool: reel.tool || (!ok ? 'snap' : k ? k.tool : 'tape') }); E.build(); window.E = E; return { said, d: E.duration, w: E.W, h: E.H, tool: E.segs.map((s) => s.tool).join(', '), segs: E.segs.map((s) => [s.lay, s.r0, s.r1].map((x) => +x.toFixed(2))) };
};
const info = (await Promise.all(hands.map(({ p }) => p.evaluate(setup, { n: files.map((f) => f.length), own, reel, kind: arg.kind || '', scale: +arg.at || 1, say: arg.say || '', voice: !!arg.voice, review: arg.review || '', recap: arg.recap ? { of: '', towns: [] } : null }))))[0];
info.said.forEach((s, i) => console.log(`pair ${i + 1}: ${s}`)); console.log(`${info.tool}, ${info.d.toFixed(1)} s, ${info.w}x${info.h}, washes at ${info.segs.map((s) => s[1] + ' to ' + s[2]).join(' and ')}`);
mkdirSync(dirname(out), { recursive: true }); const t0 = Date.now();
if (stills) {
  const b64 = await hands[0].p.evaluate(async (ts) => {
    const E = window.E; if (ts.length === 1) { E.draw(ts[0]); return E.out.toDataURL('image/jpeg', 0.94).split(',')[1]; }
    const w = 270, h = Math.round(w * E.H / E.W), cols = Math.min(6, ts.length), c = document.createElement('canvas'); c.width = cols * (w + 6); c.height = Math.ceil(ts.length / cols) * (h + 6); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.fillStyle = '#777'; g.fillRect(0, 0, c.width, c.height);
    ts.forEach((t, i) => { E.draw(t); const x = (i % cols) * (w + 6), y = Math.floor(i / cols) * (h + 6); g.drawImage(E.out, x, y, w, h); g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x, y, 48, 20); g.fillStyle = '#fff'; g.font = '14px sans-serif'; g.fillText(t.toFixed(2), x + 6, y + 15); });
    return c.toDataURL('image/jpeg', 0.9).split(',')[1];
  }, stills); writeFileSync(out, Buffer.from(b64, 'base64'));
} else {
  const fps = 30, n = Math.round(info.d * fps), loud = reel.sound || arg.voice || reel.beat !== 'none';
  if (loud) await hands[0].p.evaluate(async ({ s, b }) => {
    const { renderTrack } = await import('/studio/js/audio.js'), a = await renderTrack(window.E, { tools: s, beatId: b, voice: window.V || null }), L = a.length, v = new DataView(new ArrayBuffer(44 + L * 4)), w = (o, t) => [...t].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0))), l = a.getChannelData(0), r = a.getChannelData(a.numberOfChannels > 1 ? 1 : 0);
    w(0, 'RIFF'); v.setUint32(4, 36 + L * 4, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, a.sampleRate, true); v.setUint32(28, a.sampleRate * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, L * 4, true);
    for (let i = 0; i < L; i++) { v.setInt16(44 + i * 4, Math.max(-1, Math.min(1, l[i])) * 32767, true); v.setInt16(46 + i * 4, Math.max(-1, Math.min(1, r[i])) * 32767, true); }
    await fetch('/sound.wav', { method: 'POST', body: v.buffer });
  }, { s: reel.sound, b: reel.beat });
  let next = 0, made = 0, said = 0; const step = 6; // a few at a time, so the browsers finish together
  await Promise.all(hands.map(async ({ p }) => { while (next < n) { const a = next; next += step; await p.evaluate(async ({ a, b, fps }) => { for (let i = a; i < b; i++) { window.E.draw(i / fps); const q = await new Promise((y) => window.E.out.toBlob(y, 'image/jpeg', 0.98)); await fetch(`/f${String(i).padStart(5, '0')}.jpg`, { method: 'POST', body: q }); } }, { a, b: Math.min(n, a + step), fps }); made += step; if (Date.now() - said > 15000) { said = Date.now(); console.log(`${Math.min(made, n)} of ${n} frames`); } } }));
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', join(work, 'f%05d.jpg'), ...(loud ? ['-i', join(work, 'sound.wav')] : []), '-vf', 'scale=in_color_matrix=bt601:in_range=full:out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-profile:v', 'high', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv', ...(loud ? ['-c:a', 'aac', '-b:a', '192k', '-shortest'] : []), '-movflags', '+faststart', out], { encoding: 'utf8' });
  if (r.status) { console.error(r.error ? 'ffmpeg is needed to make a video: ' + r.error.message : r.stderr); process.exitCode = 1; }
}
if (arg.captions) { const c = await hands[0].p.evaluate(async (job) => (await import('/studio/js/words.js')).captions(job), { kind: arg.kind || '', town: arg.town || '', recap: arg.recap ? { of: '', towns: [] } : null, spots: own.map((o) => ({ on: true, name: o.name || '' })) }); for (const [k, v] of Object.entries(c)) console.log(`\n--- ${k} ---\n${v}`); }
await Promise.all(hands.map(({ b }) => b.close())); server.close(); rmSync(work, { recursive: true, force: true });
if (!process.exitCode) console.log(`${out} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
