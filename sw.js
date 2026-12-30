/* Offline cache. Bump CACHE on every release so clients refresh. */
const CACHE = 'evergreen-run-planner-v2.10.0';
const ASSETS = [
  './', './index.html', './css/app.css',
  './js/util.js', './js/mcmillan-data.js', './js/pace-engine.js', './js/zones.js',
  './js/library.js', './js/methods.js', './js/load.js', './js/planner.js', './js/export.js', './js/export-devices.js', './js/app.js',
  './manifest.webmanifest', './assets/icon.svg'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* Network first, fall back to cache, so a deployed update is picked up at once
 * but the app still works on a flight or a trail with no signal. */
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res && res.ok && new URL(e.request.url).origin === location.origin) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
      }
      return res;
    }).catch(() => caches.match(e.request).then((hit) => hit || caches.match('./index.html')))
  );
});
