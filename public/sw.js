/* Mikey's Detailing dashboard — service worker.
 * Makes the app installable + loads instantly (and offline) by caching the
 * app shell. API calls are always live (never cached). Also receives Web Push
 * so new texts, missed calls and the morning brief ring the phone instantly
 * instead of waiting for the next poll. */
const CACHE = 'mkd-shell-v21';
const SHELL = ['/', '/manifest.webmanifest', '/dash-icon.svg', '/dash-192.png', '/dash-512.png'];

/* The texting screen, which is what the app icon opens now. It's kept as one set,
 * page and scripts together, and opened from the phone's own copy, so it's on
 * screen before the network answers and still opens with no signal. The page
 * draws his saved conversations by itself (gv-saved-v1), then the live ones.
 * A moment after each opening the set is checked against the live one; if anything
 * changed, all of it is swapped and the page is told, and it reloads itself when
 * that's safe (renew() in voice.html). So a new version shows on the same
 * opening or the next one, never half of each. */
const VOICE = 'mkd-voice-v1';
const VOICE_FILES = ['/voice', '/app/app.js', '/app/mail.js', '/app/app.css'];
const good = (r) => !!r && r.ok && r.type === 'basic' && !r.redirected;

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    await caches.open(CACHE).then((c) => c.addAll(SHELL));
    // On its own, and allowed to fail: a hiccup here must not cost him the
    // update (or the phone alerts) this worker also carries.
    await fillVoice().catch(() => {});
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== VOICE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Fetches the set and stores it if it's whole and different. True only when it
// replaced an older one: a first copy is what's already on his screen.
async function fillVoice() {
  const got = await Promise.all(VOICE_FILES.map((u) => fetch(u, { cache: 'no-cache' })));
  if (!got.every(good)) return false;
  const c = await caches.open(VOICE);
  const now = await Promise.all(got.map((r) => r.clone().text()));
  const had = await Promise.all(VOICE_FILES.map((u) => c.match(u).then((r) => (r ? r.text() : null))));
  if (now.every((t, i) => t === had[i])) return false;
  await Promise.all(VOICE_FILES.map((u, i) => c.put(u, got[i])));
  return had.every((t) => t !== null);
}

let checking = null;
function checkVoice() {
  if (!checking) {
    checking = (async () => {
      // After the page's own requests, so this never slows the opening down.
      await new Promise((r) => setTimeout(r, 2500));
      if (!(await fillVoice())) return;
      const open = await self.clients.matchAll({ type: 'window' });
      open.filter((w) => new URL(w.url).pathname === '/voice').forEach((w) => w.postMessage({ type: 'voice-new' }));
    })().catch(() => {}).then(() => { checking = null; });
  }
  return checking;
}

const kept = (name, key) => caches.open(name).then((c) => c.match(key));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never cache the backend — texts/threads must always be live.
  if (url.pathname.startsWith('/api/') || url.pathname === '/submit' ||
      url.pathname === '/sms' || url.pathname === '/call' ||
      url.pathname.startsWith('/voicemail')) {
    return;
  }

  if (req.mode === 'navigate' && url.pathname === '/voice') {
    e.waitUntil(checkVoice());
    e.respondWith(kept(VOICE, '/voice').then((r) => r || fetch(req)));
    return;
  }
  // Its scripts, from the same set, but only when it's the texting screen asking.
  // Schedule, Customers and the rest load app.js too: always live, next to their
  // own live page.
  if (VOICE_FILES.indexOf(url.pathname) > 0 && req.referrer && new URL(req.referrer).pathname === '/voice') {
    e.respondWith(kept(VOICE, url.pathname).then((r) => r || fetch(req)));
    return;
  }

  // App shell (the page itself): network-first, fall back to cache when offline.
  // Only the app itself is the shell. Opening /helper.html or /bookings.html
  // used to be saved under '/', so the next offline start opened the wrong page.
  if (req.mode === 'navigate' && url.pathname !== '/') return;
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((r) => {
          // An error page used to be saved as the app, and opened next time offline.
          if (good(r)) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put('/', copy)); }
          return r;
        })
        .catch(() => kept(CACHE, '/'))
    );
    return;
  }

  // Static assets (icons, etc.): cache-first.
  e.respondWith(kept(CACHE, req).then((c) => c || fetch(req)));
});

/* ---- Web Push -------------------------------------------------------------
 * The Worker sends pushes WITHOUT a payload (no message content ever crosses
 * the push service), so this handler asks the backend what to say. If that
 * fetch fails — offline, or the session expired — we still show a generic
 * notification, because a push that shows nothing is a spec violation on most
 * browsers and gets the subscription throttled. */
self.addEventListener('push', (e) => {
  e.waitUntil((async () => {
    let d = { title: "Mikey's Dashboard", body: 'New activity — tap to open.', url: '/' };
    try {
      if (e.data) {
        const j = e.data.json();
        if (j && j.title) d = { title: j.title, body: j.body || d.body, url: j.url || '/' };
      }
    } catch (_) { /* payloadless push is the normal path */ }
    let badge = null;
    try {
      const r = await fetch('/api/push/peek', { credentials: 'include', cache: 'no-store' });
      if (r.ok) {
        const j = await r.json();
        if (j && j.ok && j.title) d = { title: j.title, body: j.body || d.body, url: j.url || '/' };
        if (j && j.ok && typeof j.badge === 'number') badge = j.badge;
      }
    } catch (_) { /* keep the fallback headline */ }
    // The number on the app icon: how many people are waiting on him (the
    // dashboard sets the same count while it's open). Best-effort: a phone
    // without the Badging API just skips it.
    try {
      if (badge != null && self.navigator && 'setAppBadge' in self.navigator) {
        await (badge > 0 ? self.navigator.setAppBadge(badge) : self.navigator.clearAppBadge());
      }
    } catch (_) { /* never let the badge cost the notification */ }
    await self.registration.showNotification(d.title, {
      body: d.body,
      icon: '/dash-192.png',
      badge: '/icon-192.png',
      tag: 'mkd-activity',
      renotify: true,
      data: { url: d.url },
    });
  })());
});

/* Tapping the notification focuses the already-open dashboard when there is
 * one (so the PWA doesn't stack windows), otherwise opens it. */
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const target = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) {
      if (c.url.indexOf(self.registration.scope) === 0 && 'focus' in c) {
        if ('navigate' in c && target !== '/') { try { await c.navigate(target); } catch (_) {} }
        return c.focus();
      }
    }
    if (self.clients.openWindow) return self.clients.openWindow(target);
  })());
});
