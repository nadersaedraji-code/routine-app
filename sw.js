/* Greatest — installable shell. Code only; user data lives in the cloud. */
const VERSION = 'routine-20261229142622';
const CORE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './favicon.ico?v=20261229142622',
  './icons/icon.svg?v=20261229142622',
  './icons/elan-192.png?v=20261229142622',
  './icons/elan-512.png?v=20261229142622',
  './icons/elan-maskable-512.png?v=20261229142622',
  './icons/contours.svg?v=20261229142622',
  './icons/orbit-field.svg?v=20261229142622',
  './vendor/chart.umd.min.js?v=20261229142622',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) => cache.addAll(CORE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key.startsWith('routine-') && key !== VERSION).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch (_) {
    return;
  }
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request, { cache: 'no-store' })
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(VERSION).then((cache) => cache.put('./index.html', copy));
          }
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(VERSION);
          return (await cache.match('./index.html')) || cache.match('./');
        })
    );
    return;
  }

  event.respondWith(
    caches.open(VERSION).then(async (cache) => {
      const cached = await cache.match(request);
      if (cached) return cached;
      const network = fetch(request)
        .then((response) => {
          if (response && response.ok) cache.put(request, response.clone());
          return response;
        })
        .catch(() => null);
      return (await network) || Response.error();
    })
  );
});
