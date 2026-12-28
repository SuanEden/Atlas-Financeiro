const BASE = new URL(self.registration.scope).pathname;
const CACHE_PREFIX = `atlas-shell-${BASE}:`;
const CACHE_NAME = CACHE_PREFIX + '__BUILD_VERSION__';
const APP_SHELL = [/* __PRECACHE__ */];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL.map((url) => new Request(url, { cache: 'reload' })))));
  // Never skipWaiting: a form or transaction may be in progress in another tab.
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
      .map((key) => caches.delete(key)),
  )).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const target = new URL(request.url);
  if (request.method !== 'GET' || target.origin !== self.location.origin) return;
  // Authentication callbacks (including code on /), banking APIs, and
  // sensitive query-bearing navigations must always go directly to network.
  if (target.pathname === '/auth/callback' || target.pathname.startsWith('/api/')
    || target.searchParams.has('code') || target.searchParams.has('error')
    || target.searchParams.has('access_token')) return;

  if (request.mode === 'navigate') {
    // Only the actual Atlas app shell is available offline; unknown paths
    // remain normal network requests, not a cached legacy screen.
    if (target.pathname !== BASE && target.pathname !== `${BASE}index.html`) return;
    event.respondWith((async () => {
      try {
        const response = await fetch(request, { cache: 'no-store' });
        if (response.ok) return response;
        return response;
      } catch {
        return (await caches.match(`${BASE}index.html`)) ?? (await caches.match(BASE)) ?? Response.error();
      }
    })());
    return;
  }

  if (APP_SHELL.some((asset) => asset !== BASE && target.pathname === asset)) {
    event.respondWith(caches.open(CACHE_NAME).then(async (cache) =>
      (await cache.match(request, { ignoreVary: true })) ?? fetch(request)));
  }
});

// Aviso sem conteúdo do servidor: o texto é fixo, sem nome, valor ou banco.
self.addEventListener('push', (event) => {
  event.waitUntil(self.registration.showNotification('NEXO Bank', {
    body: 'Você tem um vencimento hoje ou amanhã. Abra o NEXO Bank.',
    icon: `${BASE}icon-192.png`, tag: 'atlas-due',
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
    const open = windows.find((client) => new URL(client.url).pathname.startsWith(BASE));
    return open ? open.focus() : self.clients.openWindow(BASE);
  }));
});
