const CACHE_NAME = 'hrms-core-pwa-v5';
const ASSETS_TO_CACHE = [
  '/manifest.json',
  '/favicon.ico',
  '/apple-touch-icon.png',
  '/icons/icon-192x192.png',
  '/icons/icon-512x512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS_TO_CACHE).catch(() => {});
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    })
  );
  self.clients.claim();
});

// Only the app icons/manifest are served from cache. Everything else (pages, page data,
// JS chunks, API calls) goes straight to the network untouched, so a flaky connection
// never turns into a failed request inside the service worker.
const STATIC_PATHS = new Set(ASSETS_TO_CACHE);

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin || !STATIC_PATHS.has(url.pathname) || url.search) return;

  event.respondWith(
    caches.match(req).then((cached) => cached || fetch(req))
  );
});

// Push notification listener (plays the phone's notification sound + vibration)
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { body: event.data ? event.data.text() : '' };
  }
  const title = data.title || 'HRMS Notification';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || 'You have a new update.',
      icon: data.icon || '/icons/icon-192x192.png',
      badge: data.badge || '/icons/icon-192x192.png',
      tag: data.tag || undefined,
      renotify: Boolean(data.tag),
      silent: false,
      vibrate: data.vibrate || [200, 100, 200],
      requireInteraction: Boolean(data.requireInteraction),
      data: { url: data.url || '/portal/attendance' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || '/portal/attendance';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const c of clientList) {
        if ('focus' in c) {
          if ('navigate' in c) c.navigate(target).catch(() => {});
          return c.focus();
        }
      }
      return clients.openWindow(target);
    })
  );
});
