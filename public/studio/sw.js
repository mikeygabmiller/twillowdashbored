/* 50/50's own copy of itself, so it opens with no signal.
 *
 * Everything it needs is one set under one name. A new version is fetched whole into a
 * new name and waits; the page says when it's safe to swap (js/app.js). So it's never
 * half old and half new.
 *
 * The two lines between the marks are written by `node scripts/studio-sw.mjs`. Run it
 * after changing anything in public/studio; test/studio.test.js fails until you do. */
/* stamp */
const NAME = 'fifty-4d1df2e320';
const FILES = ["./fonts/Barlow-400.woff2","./fonts/Barlow-500.woff2","./fonts/Barlow-600.woff2","./fonts/Barlow-700.woff2","./fonts/BarlowCondensed-700.woff2","./fonts/BarlowCondensed-800.woff2","./fonts/CoveredByYourGrace-400.woff2","./img/icon-192.png","./img/icon-512.png","./img/icon-mask.png","./img/logo.png","./","./js/align.js","./js/app.js","./js/art.js","./js/audio.js","./js/engine.js","./js/exif.js","./js/export.js","./js/fit.worker.js","./js/fix.js","./js/gl.js","./js/home.js","./js/ideas.js","./js/importer.js","./js/level.js","./js/live.js","./js/photos.js","./js/player.js","./js/recap.js","./js/samples.js","./js/save.js","./js/say.js","./js/shaders.js","./js/shared.js","./js/shoot.js","./js/show.js","./js/split.js","./js/store.js","./js/studio.js","./js/talk.js","./js/thumb.js","./js/tools.js","./js/ui.js","./js/util.js","./js/wash.js","./js/words.js","./lib/aac-encoder.worker.js","./lib/mp4-muxer.js","./manifest.webmanifest","./samples/cargo-after.jpg","./samples/cargo-before.jpg","./samples/fits.json","./samples/mat-after.jpg","./samples/mat-before.jpg","./samples/print-mat.jpg","./samples/print-mdx.jpg","./samples/print-rav4.jpg","./samples/print-wheel.jpg","./samples/rav4-after.jpg","./samples/rav4-before.jpg","./samples/seat-after.jpg","./samples/seat-before.jpg","./samples/wheel-after.jpg","./samples/wheel-before.jpg","./studio.css"];
/* end stamp */
const HOME = new URL('./', self.location).href;
const abs = (u) => new URL(u, self.location).href;

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(NAME);
    // Four at a time, straight from the server, and all or nothing.
    const list = FILES.slice(); const one = async () => { for (let u; (u = list.shift());) { const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok || r.redirected) throw new Error(u); await c.put(abs(u), r); } };
    await Promise.all([one(), one(), one(), one()]);
  })().catch(async (err) => { await caches.delete(NAME); throw err; }));
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('fifty-') && k !== NAME && k !== 'fifty-in') await caches.delete(k); await self.clients.claim(); })());
});
self.addEventListener('message', (e) => { if (e.data === 'swap') self.skipWaiting(); });

self.addEventListener('fetch', (e) => {
  const req = e.request, u = new URL(req.url); if (u.origin !== self.location.origin || !u.href.startsWith(HOME)) return;
  if (req.method === 'POST' && u.href === abs('./share')) { e.respondWith(incoming(req)); return; }
  if (req.method !== 'GET') return;
  u.search = ''; u.hash = '';
  e.respondWith((async () => {
    const c = await caches.open(NAME), hit = await c.match(req.mode === 'navigate' ? HOME : u.href);
    return hit || fetch(req);
  })());
});

/* The phone's Share button, "50/50" picked: keep the photos, then open the app. */
async function incoming(req) {
  try {
    const f = (await req.formData()).getAll('photos').filter((x) => x && x.size), box = await caches.open('fifty-in');
    for (const k of await box.keys()) await box.delete(k);
    for (let i = 0; i < f.length; i++) await box.put(abs(`./in/${i}`), new Response(f[i], { headers: { 'content-type': f[i].type || 'image/jpeg', 'x-name': encodeURIComponent(f[i].name || `photo-${i}.jpg`) } }));
  } catch (err) { /* it says so once it opens */ }
  return Response.redirect(HOME + '#/shared', 303);
}
