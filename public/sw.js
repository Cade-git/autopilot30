// Small app-shell cache. Bump CACHE to drop everything stored by older versions.
const CACHE = "autopilot30-v7";
// A photo or video sent from the phone's share menu waits here until the import screen picks it up and deletes it.
// The name and paths are also in lib/recipeImport.ts.
const SHARED = "easylean-shared";
const SHELL = ["/", "/today", "/meals", "/groceries", "/progress", "/manifest.json"];

self.addEventListener("install", (event) => {
  // Stay waiting until the page asks, so the update banner can offer a refresh.
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)));
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING" || event.data?.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== SHARED).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function store(request, response) {
  // A redirected copy cannot be replayed for a page visit.
  if (response.ok && !response.redirected) (await caches.open(CACHE)).put(request, response.clone());
  return response;
}

async function keepShared(request) {
  await caches.delete(SHARED); // only the latest share is kept
  try {
    const form = await request.formData();
    const files = form.getAll("files").filter((f) => typeof f === "object" && f.size > 0).slice(0, 4);
    const cache = await caches.open(SHARED);
    const words = ["title", "text", "url"].map((k) => [k, String(form.get(k) || "").slice(0, 8000)]);
    await Promise.all(files.map((file, i) => cache.put(`/shared-recipe/${i}`, new Response(file, { headers: { "Content-Type": file.type || "application/octet-stream" } }))));
    await cache.put("/shared-recipe/info", Response.json({ ...Object.fromEntries(words), files: files.length }));
    return Response.redirect("/meals/import?shared=1", 303);
  } catch {
    return Response.redirect("/meals/import?shared=missed", 303);
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method === "POST" && url.origin === location.origin && url.pathname === "/meals/import/share") {
    event.respondWith(keepShared(request));
    return;
  }
  if (request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/") || url.pathname === "/version") return;

  // Hashed build files never change: cache first.
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || /^\/meals\/[^/]+\.\w+$/.test(url.pathname)) {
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

self.addEventListener("push", (event) => {
  let payload = { title: "EasyLean", body: "Open EasyLean for today's plan.", url: "/today" };
  try {
    if (event.data) payload = { ...payload, ...event.data.json() };
  } catch {
    const text = event.data && event.data.text();
    if (text) payload.body = text;
  }
  event.waitUntil(
    self.registration.showNotification(payload.title || "EasyLean", {
      body: payload.body || "Open EasyLean for today's plan.",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: { url: payload.url || "/today" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url || "/today";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) {
          client.focus();
          if ("navigate" in client) client.navigate(url);
          return;
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
