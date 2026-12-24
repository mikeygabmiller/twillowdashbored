// Photos sent here from the phone's own Share button. The service worker put them in a
// little box; this empties it and hands them over like any others.
import { go } from './app.js';
import { toast } from './ui.js';

export default async function shared(page) {
  const box = await caches.open('fifty-in').catch(() => null), keys = box ? await box.keys() : [], files = [];
  for (const k of keys) { const r = await box.match(k); files.push(new File([await r.blob()], decodeURIComponent(r.headers.get('x-name') || 'photo.jpg'), { type: r.headers.get('content-type') || 'image/jpeg' })); await box.delete(k); }
  go('/', true);
  // Home first, so closing the sheet lands somewhere that makes sense.
  await new Promise((ok) => setTimeout(ok, 120));
  if (!files.length) return void toast('No photos came through. Try "Use photos" instead.');
  const m = await import('./importer.js'); m.take(files);
  void page;
}
