/* global caches, Request, Response, self */

const CACHE_PREFIX = 'field-fussion-shell-';
const BUILD_CONFIG = self.FIELD_FUSSION_PWA_CONFIG;
const CACHE_VERSION = BUILD_CONFIG.cacheVersion;
const CACHE_NAME = `${CACHE_PREFIX}${CACHE_VERSION}`;
const PRECACHE_ASSETS = BUILD_CONFIG.precacheAssets;
const SCOPE_URL = new URL(self.registration.scope);
const PRECACHE_URLS = PRECACHE_ASSETS.map(
  asset => new URL(asset, SCOPE_URL).href,
);
const PRECACHE_URL_SET = new Set(PRECACHE_URLS);
const SHELL_URL = new URL('index.html', SCOPE_URL).href;
const OFFLINE_URL = new URL('offline.html', SCOPE_URL).href;

const isApiPath = pathname => /\/api(?:\/|$)/i.test(pathname);

self.addEventListener('install', event => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      await cache.addAll(
        PRECACHE_URLS.map(
          url =>
            new Request(url, {
              cache: 'reload',
              credentials: 'omit',
            }),
        ),
      );
    })(),
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    (async () => {
      const cacheNames = await caches.keys();
      await Promise.all(
        cacheNames
          .filter(name => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
          .map(name => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', event => {
  if (event.data?.type === 'ACTIVATE_PWA_UPDATE') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', event => {
  const {request} = event;
  const requestUrl = new URL(request.url);

  if (
    request.method !== 'GET' ||
    requestUrl.origin !== SCOPE_URL.origin ||
    isApiPath(requestUrl.pathname) ||
    request.headers.has('authorization')
  ) {
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          return await fetch(request);
        } catch {
          const cache = await caches.open(CACHE_NAME);
          return (
            (await cache.match(SHELL_URL)) ||
            (await cache.match(OFFLINE_URL)) ||
            new Response('FIELD FUSSION is offline.', {
              status: 503,
              headers: {'Content-Type': 'text/plain; charset=utf-8'},
            })
          );
        }
      })(),
    );
    return;
  }

  if (!PRECACHE_URL_SET.has(request.url)) {
    return;
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      return (await cache.match(request)) || fetch(request);
    })(),
  );
});
