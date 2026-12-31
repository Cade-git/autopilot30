// Small app-shell cache. Bump CACHE to drop everything stored by older versions.
const CACHE = "autopilot30-v10";
// Meal photos are cached as they are viewed, not precached. Oldest entries drop first.
const MEALS = "autopilot30-meals-v1";
const MEAL_LIMIT = 80;
// A photo or video sent from the phone's share menu waits here until the import screen picks it up and deletes it.
// The name and paths are also in lib/recipeImport.ts.
const SHARED = "easylean-shared";
const APP_PAGES = ["/today", "/meals", "/groceries", "/progress", "/settings"];
const SHELL = ["/", ...APP_PAGES, "/manifest.json"];
/**
 * The release the server sent last. A saved app page opens at once only while it is of that release, so nobody gets a
 * copy that is known to be old. Without it the server is asked first: before the first signed-in page, after signing
 * out, and for the banner's Refresh. The name is also in lib/savedPages.ts, which clears it.
 */
const RELEASE = "easylean-release";
/** How long a page may load before the saved copy opens instead. */
const SLOW_MS = 3000;
const KEEP = new Set([CACHE, MEALS, SHARED, RELEASE]);

self.addEventListener("install", (event) => {
  // Stay waiting until the page asks, so the update banner can offer a refresh.
  event.waitUntil(saveShell(SHELL));
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING" || event.data?.type === "SKIP_WAITING") self.skipWaiting();
  if (event.data?.type === "KEEP_FILES") event.waitUntil(keepFiles(event.data.files).catch(() => {}));
});

const BUILD_FILE = /^\/_next\/static\/[\w./~()%@-]+\.(?:js|css|woff2)(?:\?[\w=.-]+)?$/;
/**
 * Saves build files a page loaded before this worker was in charge of it. On a first visit the worker starts after
 * the page, so the parts a page only loads when it needs them, which no page names, went by unseen. Without them the
 * page does not open offline. The page lists what it loaded once the worker takes over (lib/loadedFiles.ts).
 */
async function keepFiles(files) {
  const wanted = [...new Set((Array.isArray(files) ? files : []).filter((file) => typeof file === "string" && BUILD_FILE.test(file) && !file.includes("..")))].slice(0, 150);
  const cache = await caches.open(CACHE);
  await Promise.all(
    wanted.map(async (file) => {
      if (await cache.match(file)) return;
      try {
        const answer = await fetch(file);
        if (answer.ok && !answer.redirected) await cache.put(file, answer);
        else await answer.body?.cancel();
      } catch {
        // No connection. The file is saved the next time the page asks for it.
      }
    }),
  );
}

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const old = (await caches.keys()).filter((name) => !KEEP.has(name));
      for (const name of old) await carryOver(name).catch(() => {}); // a full disk must not keep the new worker out
      await Promise.all(old.map((name) => caches.delete(name)));
      await self.clients.claim();
    })(),
  );
});

/** Brings pages along that could not be saved again while installing, so an update never costs the offline copy. */
async function carryOver(name) {
  if (!name.startsWith("autopilot30-v")) return;
  const [from, to] = await Promise.all([caches.open(name), caches.open(CACHE)]);
  for (const path of SHELL) {
    const page = (await to.match(path)) ? null : await from.match(path);
    if (!page) continue;
    const files = await Promise.all(filesOf(await page.clone().text()).map(async (file) => [file, (await to.match(file)) || (await from.match(file))]));
    if (files.some(([, answer]) => !answer)) continue; // without all its files it would open broken
    await Promise.all(files.map(([file, answer]) => to.put(file, answer)));
    await to.put(path, page);
  }
}

async function store(request, response) {
  if (response.ok && !response.redirected) (await caches.open(CACHE)).put(request, response.clone());
  return response;
}

/**
 * Scripts, styles and fonts that a page names. Not the 39 KB script for browsers without modules, which others never
 * run. A browser that does need it asks for it, and it is kept then.
 */
const filesOf = (html) => [...new Set(html.replace(/<script\b[^>]*\snomodule\b[^>]*>/gi, "").match(/\/_next\/static\/[\w./~()%@-]+\.(?:js|css|woff2)(?:\?[\w=.-]+)?/g))];

const releaseOf = (response) => response.headers.get("X-Release");
const currentRelease = async () => (await (await caches.open(RELEASE)).match("/release"))?.text();

/**
 * Saves a page with the files it names, so it opens without a connection. Pages hold no personal data.
 * The page goes last: when a file is missing, the good copy from before stays.
 */
async function savePage(path, response) {
  const cache = await caches.open(CACHE);
  const release = APP_PAGES.includes(path) && releaseOf(response);
  let cutOff = false;
  try {
    await Promise.all(
      filesOf(await response.clone().text()).map(async (file) => {
        if (await cache.match(file)) return;
        const answer = await fetch(file).catch((error) => {
          cutOff = true;
          throw error;
        });
        if (!answer.ok) throw new Error(`${file}: ${answer.status}`);
        await cache.put(file, answer);
      }),
    );
    await cache.put(path, response);
  } finally {
    // Also when a file is gone or the disk is full: the next visit then asks the server first, so nobody stays on an old
    // copy. When only the connection dropped, the copy keeps opening at once and the next visit tries again.
    if (release && !cutOff) {
      const before = await currentRelease();
      await (await caches.open(RELEASE)).put("/release", new Response(release));
      if (release !== before) await dropOldTabs(release);
    }
  }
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

/** Gets an app page again behind the copy that is open. Only a good answer replaces the copy. */
async function refreshPage(event, path) {
  const before = await currentRelease();
  const response = await fetch(path, { redirect: "manual" });
  // Sent to the sign-in page. The open page finds that out too, and the next visit starts at the server.
  if (response.type === "opaqueredirect") return void (await caches.delete(RELEASE));
  if (!response.ok || !releaseOf(response)) return void (await response.body?.cancel());
  const release = releaseOf(response);
  try {
    await savePage(path, response);
  } finally {
    if (release !== before) (await self.clients.get(event.resultingClientId))?.postMessage({ type: "NEW_RELEASE" });
  }
  await fillShell();
}

/** What the app asks for when it switches tabs: a page of ours, with only the router's own mark in the address. */
const isTab = (url) => APP_PAGES.includes(url.pathname) && [...url.searchParams.keys()].join() === "_rsc";

/**
 * Tab switches. The answer holds no personal data and only changes with a release, so the one on this device is used
 * until then. `_rsc` stands for the headers that shape the answer, so the whole address is the key.
 */
async function openTab(request) {
  const cache = await caches.open(CACHE);
  const [copy, release] = await Promise.all([cache.match(request.url), currentRelease()]);
  if (copy && release && releaseOf(copy) === release) return copy;
  const response = await fetch(request);
  if (response.ok && !response.redirected && releaseOf(response)) await cache.put(request.url, response.clone()).catch(() => {});
  return response;
}

async function dropOldTabs(release) {
  const cache = await caches.open(CACHE);
  for (const request of await cache.keys()) {
    if (isTab(new URL(request.url)) && releaseOf(await cache.match(request.url)) !== release) await cache.delete(request.url);
  }
}

/** The saved copy of an app page, when it may open before the server has answered. */
async function readyCopy(request, path) {
  if (!APP_PAGES.includes(path)) return null;
  if (request.cache === "reload" || request.cache === "no-cache") return null; // somebody asked for a fresh page
  const { searchParams } = new URL(request.url);
  if (searchParams.has("demo") || searchParams.has("film")) return null; // the server decides who may see these
  const [copy, release] = await Promise.all([caches.open(CACHE).then((cache) => cache.match(path)), currentRelease()]);
  return copy && release && releaseOf(copy) === release ? copy : null;
}

/** App pages open from this device and are refreshed behind it. The update banner offers a newer release. */
async function openPage(event, path) {
  const copy = await readyCopy(event.request, path).catch(() => null);
  if (!copy) return askServer(event, path);
  event.waitUntil(refreshPage(event, path).catch(() => {})); // no connection: the copy stays
  return copy;
}

/** Network first. The saved copy opens when there is no connection or it takes too long. */
function askServer(event, path) {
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
    if (isTab(url)) event.respondWith(openTab(request));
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
