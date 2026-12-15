/* Service worker Report System.
 * Naikkan CACHE_VERSION setiap rilis agar cache lama dibersihkan.
 */
const CACHE_VERSION = 'v1';
const STATIC_CACHE = `report-system-static-${CACHE_VERSION}`;
const RUNTIME_CACHE = `report-system-runtime-${CACHE_VERSION}`;
const OFFLINE_URL = '/offline';

const PRECACHE_URLS = [
  OFFLINE_URL,
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/maskable-512.png',
  '/logo-pft.jpg',
];

const STATIC_FILE = /\.(?:css|js|mjs|png|jpe?g|svg|webp|gif|ico|woff2?|ttf)$/i;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) =>
        Promise.all(
          PRECACHE_URLS.map((url) =>
            cache.add(url).catch(() => {
              // Satu aset gagal tidak boleh membatalkan instalasi.
            })
          )
        )
      )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) => key !== STATIC_CACHE && key !== RUNTIME_CACHE
            )
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    event.waitUntil(self.skipWaiting());
  }
});

async function networkFirstNavigation(request) {
  try {
    return await fetch(request);
  } catch {
    const cache = await caches.open(STATIC_CACHE);
    const offline = await cache.match(OFFLINE_URL);

    return (
      offline ||
      new Response('Anda sedang offline.', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      })
    );
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(RUNTIME_CACHE);
  const cached = await cache.match(request);

  if (cached) {
    // Perbarui salinan di latar belakang tanpa menahan respons.
    fetch(request)
      .then((response) => {
        if (response.ok) cache.put(request, response.clone());
      })
      .catch(() => {});

    return cached;
  }

  const response = await fetch(request);

  if (response.ok) cache.put(request, response.clone());

  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;

  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Hanya tangani origin sendiri.
  if (url.origin !== self.location.origin) return;

  // Data produksi dan autentikasi tidak boleh disimpan di cache.
  if (url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstNavigation(request));
    return;
  }

  if (
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/icons/') ||
    STATIC_FILE.test(url.pathname)
  ) {
    event.respondWith(cacheFirst(request));
  }
});
