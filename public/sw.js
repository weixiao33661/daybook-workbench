const CACHE_NAME = "xingji-pwa-v6";

function getScopePath() {
  try {
    const p = new URL(self.registration.scope).pathname;
    return p.endsWith("/") ? p : `${p}/`;
  } catch {
    return "/";
  }
}

self.addEventListener("install", (event) => {
  const scope = getScopePath();
  const shellAssets = [
    scope,
    `${scope}manifest.webmanifest`,
    `${scope}favicon.svg`,
    `${scope}favicon.ico`,
    `${scope}favicon-32x32.png`,
    `${scope}app-icon.png`,
    `${scope}apple-touch-icon.png`,
  ];
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(shellAssets))
      .catch(() => undefined),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const scope = getScopePath();

  // Immutable Next.js hashed assets: cache-first for instant offline load
  if (url.pathname.startsWith(`${scope}_next/static/`)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      }),
    );
    return;
  }

  // HTML navigations: network-first with offline app-shell fallback
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            void caches.open(CACHE_NAME).then((cache) => cache.put(scope, copy));
          }
          return response;
        })
        .catch(() => caches.match(request).then((hit) => hit || caches.match(scope))),
    );
    return;
  }

  // Static icons, scenes & manifest: stale-while-revalidate
  if (url.pathname.startsWith(`${scope}scenes/`)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      }),
    );
    return;
  }

  // Static icons & manifest: stale-while-revalidate
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);
      return cached || networkFetch;
    }),
  );
});
