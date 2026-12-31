const CACHE_NAME = 'skipapp-v45';
// Relative to the worker's own scope, so this keeps working wherever the app
// is served from rather than only under /skip-app/.
const urlsToCache = [
  './',
  './index.html',
  './manifest.json',
  // The item photographs. They are the home screen's picture, so a skip logged
  // on a train has to land on something: cache them up front rather than on
  // first sight, or the pile comes up empty exactly when the app is offline.
  './items/drink.webp',
  './items/food.webp',
  './items/shopping.webp',
  './items/transport.webp',
  './items/fun.webp',
  './items/other.webp'
];

// Install
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      // Each file is cached on its own. cache.addAll() rejects as a unit, so a
      // single missing asset would abort the whole install and leave the app
      // with no worker at all: no offline support and no automatic updates.
      .then(cache => Promise.all(
        urlsToCache.map(url =>
          cache.add(url).catch(err => console.warn('SW: skipped', url, err))
        )
      ))
      .then(() => self.skipWaiting())
  );
});

// Activate - clean old caches
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(cacheNames => {
      return Promise.all(
        cacheNames.map(cacheName => {
          if (cacheName !== CACHE_NAME) {
            console.log('Deleting old cache:', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch - network first, fallback to cache
self.addEventListener('fetch', event => {
  event.respondWith(
    fetch(event.request)
      .then(response => {
        // Clone and cache successful responses
        if (response && response.status === 200) {
          const responseClone = response.clone();
          caches.open(CACHE_NAME).then(cache => {
            cache.put(event.request, responseClone);
          });
        }
        return response;
      })
      .catch(() => {
        // The demo link is the same page with ?demo on the end.
        return caches.match(event.request, { ignoreSearch: event.request.mode === 'navigate' });
      })
  );
});
