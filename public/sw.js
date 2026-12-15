const CACHE_NAME = 'rabbit-shell-v20261215-3';
const PRECACHE_URLS = ['/manifest.webmanifest', '/assets/rabbit-logo.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (!req || req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok && PRECACHE_URLS.includes(url.pathname)) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});

async function updateSwAppBadge(count) {
  try {
    const n = Number(count) || 0;
    if (n > 0) {
      if (self.registration && typeof self.registration.setAppBadge === 'function') {
        await self.registration.setAppBadge(n);
      } else if (typeof navigator !== 'undefined' && typeof navigator.setAppBadge === 'function') {
        await navigator.setAppBadge(n);
      }
    } else if (self.registration && typeof self.registration.clearAppBadge === 'function') {
      await self.registration.clearAppBadge();
    } else if (typeof navigator !== 'undefined' && typeof navigator.clearAppBadge === 'function') {
      await navigator.clearAppBadge();
    }
  } catch {
    // Badging API may not be supported on older platforms
  }
}

self.addEventListener('message', (event) => {
  const msg = event && event.data;
  if (!msg || typeof msg !== 'object') return;
  if (msg.type === 'RABBIT_SET_BADGE') {
    event.waitUntil(updateSwAppBadge(msg.count));
  }
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }

  const title = data.title || 'Rabbit — Labschool Cibubur';
  const options = {
    body: data.body || 'Ada aktivitas membaca baru di Rabbit!',
    icon: '/assets/rabbit-logo.png',
    badge: '/assets/rabbit-logo.png',
    tag: data.tag || 'rabbit-notif',
    renotify: true,
    data: {
      url: data.url || '/',
      tab: data.tab || '',
      event_type: data.event_type || 'activity',
    },
  };

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, options),
      updateSwAppBadge(data.badge_count || 1),
      self.clients
        .matchAll({ type: 'window', includeUncontrolled: true })
        .then((clientList) => {
          for (const client of clientList) {
            client.postMessage({ type: 'RABBIT_PUSH_RECEIVED', data: options.data });
          }
        })
        .catch(() => {}),
    ])
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const notifData = (event.notification && event.notification.data) || {};
  const targetUrl = notifData.url || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          client.postMessage({ type: 'RABBIT_NOTIF_CLICK', data: notifData });
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return null;
    })
  );
});
