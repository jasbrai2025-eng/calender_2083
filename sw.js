// Sunawarshi Educational Calendar 2083 - Service Worker
// Provides offline support by caching the app shell and runtime assets.

const CACHE_VERSION = "sunawarshi-calendar-v1";
const APP_SHELL_CACHE = `${CACHE_VERSION}-shell`;
const RUNTIME_CACHE = `${CACHE_VERSION}-runtime`;

// Files that make up the installable app shell — cached immediately on install.
const APP_SHELL_FILES = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-192-maskable.png",
  "./icon-512-maskable.png",
  "./apple-touch-icon.png",
  "./favicon-32.png"
];

// Third-party assets (fonts, Tailwind, Font Awesome) — cached the first time
// they're fetched successfully, so the app works fully offline after the
// very first online visit.
const RUNTIME_HOSTS = [
  "fonts.googleapis.com",
  "fonts.gstatic.com",
  "cdn.tailwindcss.com",
  "cdnjs.cloudflare.com"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(APP_SHELL_CACHE).then((cache) => {
      return cache.addAll(APP_SHELL_FILES);
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys
          .filter((key) => key.startsWith("sunawarshi-calendar-") && key !== APP_SHELL_CACHE && key !== RUNTIME_CACHE)
          .map((key) => caches.delete(key))
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  const isRuntimeHost = RUNTIME_HOSTS.some((host) => url.hostname === host);

  // Navigations (loading the app itself): network-first, falling back to
  // the cached app shell when offline. Keeps the app fresh when online,
  // still works when there's no connection.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(APP_SHELL_CACHE).then((cache) => cache.put("./index.html", copy));
          return response;
        })
        .catch(() => caches.match("./index.html"))
    );
    return;
  }

  // Same-origin app shell files or known CDN dependencies: cache-first,
  // updating the cache in the background when a fresh copy is fetched.
  if (url.origin === self.location.origin || isRuntimeHost) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkFetch = fetch(request)
          .then((response) => {
            if (response && response.status === 200) {
              const copy = response.clone();
              caches.open(isRuntimeHost ? RUNTIME_CACHE : APP_SHELL_CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => cached);
        return cached || networkFetch;
      })
    );
    return;
  }

  // Anything else: just try the network, don't intercept.
});
