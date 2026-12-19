const CACHE_NAME = 'ridemate-pwa-v2';
const APP_SHELL = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/apple-touch-icon.png',
];

const API_PATH_PREFIXES = ['/users', '/captains', '/maps', '/rides', '/socket.io'];
const DEV_PATH_PREFIXES = ['/@vite', '/@react-refresh', '/@fs', '/node_modules', '/src'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (
    API_PATH_PREFIXES.some((prefix) => url.pathname.startsWith(prefix)) ||
    DEV_PATH_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))
  ) {
    return;
  }

  // Network-first for page navigations so users always get the latest version,
  // falling back to /index.html for SPA routes when static hosts return 404 or offline
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', copy));
            return response;
          }
          if (response.status === 404) {
            const cachedShell = await caches.match('/index.html');
            if (cachedShell) return cachedShell;
            const shellResponse = await fetch('/index.html');
            if (shellResponse.ok) {
              const copy = shellResponse.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', copy));
              return shellResponse;
            }
          }
          return response;
        })
        .catch(() => caches.match('/index.html'))
    );
    return;
  }

  // Stale-while-revalidate for static assets (JS, CSS, images, fonts)
  event.respondWith(
    caches.match(request).then((cached) => {
      const fetchPromise = fetch(request)
        .then((response) => {
          if (response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);

      return cached || fetchPromise;
    })
  );
});
