// Network first, so news and app updates are always current; the cache is only for offline use.
// publish.yml replaces v=dev with the commit, so a new page never runs with old cached files.
const VERSION = 'v=dev';
const CACHE = `econ10-${VERSION}`;
// data/figures.json is left out: it can be missing, and one missing file would stop the installation.
const FILES = ['./', `style.css?${VERSION}`, `app.js?${VERSION}`, `weather.js?${VERSION}`, `figures.js?${VERSION}`, `friends.svg?${VERSION}`, 'manifest.webmanifest', 'icons/icon-192.png', 'data/news.json', 'data/market.json', 'data/chips.json', 'data/ai.json', 'data/pharma.json', 'data/graphic.json', 'data/food.json', 'data/electronics.json', 'data/infographic.json'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('econ10-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(e.request);
      if (res.ok) e.waitUntil(cache.put(e.request, res.clone()));
      return res;
    } catch (err) {
      const hit = await cache.match(e.request);
      if (hit) return hit;
      throw err;
    }
  })());
});
