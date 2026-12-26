// Small app-shell cache. Bump CACHE to drop everything stored by older versions.
const CACHE = "autopilot30-v4";
const SHELL = ["/", "/today", "/meals", "/groceries", "/progress", "/manifest.json"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function store(request, response) {
  // A redirected copy cannot be replayed for a page visit.
  if (response.ok && !response.redirected) (await caches.open(CACHE)).put(request, response.clone());
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;

  // Hashed build files never change: cache first.
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || url.pathname.startsWith("/meals/")) {
    event.respondWith(caches.match(request).then((hit) => hit || fetch(request).then((r) => store(request, r))));
    return;
  }

  // Pages: network first, so deploys show up at once; cached copy when offline.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((r) => (SHELL.includes(url.pathname) ? store(url.pathname, r) : r))
        .catch(async () => (await caches.match(url.pathname)) || (await caches.match("/today")) || Response.error()),
    );
  }
});
