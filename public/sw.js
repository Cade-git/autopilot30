// Small app-shell cache. Bump CACHE to drop everything stored by older versions.
const CACHE = "autopilot30-v9";
// Meal photos are cached as they are viewed, not precached. Oldest entries drop first.
const MEALS = "autopilot30-meals-v1";
const MEAL_LIMIT = 80;
// A photo or video sent from the phone's share menu waits here until the import screen picks it up and deletes it.
// The name and paths are also in lib/recipeImport.ts.
const SHARED = "easylean-shared";
const APP_PAGES = ["/today", "/meals", "/groceries", "/progress", "/settings"];
const SHELL = ["/", ...APP_PAGES, "/manifest.json"];
/** How long a page may load before the saved copy opens instead. */
const SLOW_MS = 3000;
const KEEP = new Set([CACHE, MEALS, SHARED]);

self.addEventListener("install", (event) => {
  // Stay waiting until the page asks, so the update banner can offer a refresh.
  event.waitUntil(saveShell(SHELL));
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING" || event.data?.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !KEEP.has(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function store(request, response) {
  if (response.ok && !response.redirected) (await caches.open(CACHE)).put(request, response.clone());
  return response;
}

/** Saves a page with the scripts and styles it names, so it opens without a connection. Pages hold no personal data. */
async function savePage(path, response) {
  const cache = await caches.open(CACHE);
  const html = await response.clone().text();
  await cache.put(path, response);
  const files = new Set(html.match(/\/_next\/static\/[\w./~()%@-]+\.(?:js|css|woff2)(?:\?[\w=.-]+)?/g));
  await Promise.all(
    [...files].map(async (file) => {
      if (await cache.match(file)) return;
      const answer = await fetch(file);
      if (answer.ok) await cache.put(file, answer);
    }),
  );
}

/**
 * Before sign-in the app pages answer with a redirect, and a redirected copy cannot be replayed for a page visit.
 * "manual" gives an answer without a body: following it and dropping the page left the worker stuck installing.
 */
async function saveShell(paths) {
  await Promise.all(
    paths.map(async (path) => {
      try {
        const response = await fetch(path, { redirect: "manual" });
        if (response.ok) await savePage(path, response);
        else await response.body?.cancel();
      } catch {
        // No connection. The next visit fills it in.
      }
    }),
  );
}

let filling = null;
/** Once somebody is signed in, saves the app pages that are still missing. */
function fillShell() {
  filling ??= (async () => {
    const cache = await caches.open(CACHE);
    const saved = await Promise.all(APP_PAGES.map((path) => cache.match(path)));
    await saveShell(APP_PAGES.filter((_, i) => !saved[i]));
  })().finally(() => {
    filling = null;
  });
  return filling;
}

/** Network first, so deploys show up at once. The saved copy opens when there is no connection or it takes too long. */
function openPage(event, path) {
  const { request } = event;
  const saved = () => caches.match(path);
  const offline = async () => (await saved()) || (await caches.match("/today")) || Response.error();
  if (!SHELL.includes(path)) return fetch(request).catch(offline);
  const network = fetch(request).then((response) => {
    if (response.ok && !response.redirected) {
      const save = savePage(path, response.clone());
      event.waitUntil((APP_PAGES.includes(path) ? save.then(fillShell) : save).catch(() => {}));
    }
    return response;
  });
  event.waitUntil(network.catch(() => {})); // it may still arrive after the saved copy opened
  const slow = new Promise((done) => setTimeout(done, SLOW_MS)).then(saved).then((copy) => copy || network);
  return Promise.race([network, slow]).catch(offline);
}

async function storeMeal(request, response) {
  if (!(response.ok && !response.redirected)) return response;
  const cache = await caches.open(MEALS);
  await cache.put(request, response.clone());
  const keys = await cache.keys();
  if (keys.length > MEAL_LIMIT) await Promise.all(keys.slice(0, keys.length - MEAL_LIMIT).map((key) => cache.delete(key)));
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
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || /^\/meals\/(?:thumbs\/)?[^/]+\.\w+$/.test(url.pathname)) {
    const meal = /^\/meals\/(?:thumbs\/)?[^/]+\.\w+$/.test(url.pathname);
    event.respondWith(
      caches.match(request).then((hit) => hit || fetch(request).then((r) => (meal ? storeMeal(request, r) : store(request, r)))),
    );
    return;
  }

  // The tab bar asking for a page means somebody is signed in, also when they got here without a full page load.
  if (url.searchParams.has("_rsc") && APP_PAGES.includes(url.pathname)) {
    event.waitUntil(fillShell().catch(() => {}));
    return;
  }

  if (request.mode === "navigate") event.respondWith(openPage(event, url.pathname));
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
      actions: (payload.actions || []).slice(0, 2).map((action, i) => ({ action: String(i), title: action.title })),
      data: { url: payload.url || "/today", actions: (payload.actions || []).map((action) => action.url) },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data;
  const url = (event.action && data?.actions?.[Number(event.action)]) || data?.url || "/today";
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
