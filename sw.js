// Well or Call service worker. (Cache names keep the old "ticketrail-" prefix on purpose.) Keeps the app working offline.
// Page: network first, so updates show up; cached copy when offline.
// Fonts, icons, manifest: cache first.
// Bump VERSION on every deploy. A changed sw.js is how the installed app learns there is an update:
// the new worker installs, waits, and the page shows "New version ready. Tap to update."
// Old caches are deleted when the new worker activates. Saved progress (localStorage) is never touched.
const VERSION = '2026-12-02.4';
const CACHE = 'ticketrail-' + VERSION;
const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Archivo:wght@400;600;800&family=IBM+Plex+Mono:wght@500;600&display=swap';
const ASSETS = ['./', './index.html', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // no-cache: fill the new cache from the server, not the browser's HTTP cache.
    await c.addAll(ASSETS.map(u => new Request(u, { cache: 'no-cache' })));
    // Fonts: cache the stylesheet and every font file it points to. Offline still works without them.
    try {
      const res = await fetch(FONT_CSS);
      if (res.ok) {
        const css = await res.clone().text();
        await c.put(FONT_CSS, res);
        const urls = [...css.matchAll(/url\((https:[^)]+)\)/g)].map(m => m[1]);
        await Promise.all(urls.map(u => fetch(u).then(r => r.ok && c.put(u, r)).catch(() => {})));
      }
    } catch (err) {}
    // No skipWaiting here. On first install there is no old worker, so this one activates right away.
    // On an update it waits until she taps the banner.
  })());
});

// The page sends this when she taps "New version ready. Tap to update."
self.addEventListener('message', e => {
  if (e.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('ticketrail-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      try {
        // no-cache: always check with the server. GitHub Pages lets browsers reuse a page for 10 minutes otherwise.
        const res = await fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' });
        if (res.ok) c.put('./index.html', res.clone());
        return res;
      } catch (err) {
        return (await c.match('./index.html')) || Response.error();
      }
    })());
    return;
  }
  const font = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (font || url.origin === location.origin) {
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok && font) c.put(req, res.clone());
      return res;
    })());
  }
});
