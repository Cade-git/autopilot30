// Small app-shell cache. Files of older releases are dropped by themselves. Bump CACHE only to drop everything at once.
const CACHE = "autopilot30-v11";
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

/**
 * What opens, without a connection, for a page that has no saved copy. It is written out here, mark included, so it
 * is on the device from the moment the worker is, and needs nothing else to load. Trying again is the first button, for
 * everybody: a visitor who is signed out has no Today to go back to. It also tries again by itself once the connection is back.
 */
const OFFLINE_MARK = "data:image/webp;base64,UklGRngFAABXRUJQVlA4IGwFAABwHgCdASp4AHgAPj0ejUUiIaERjVRIIAPEpu4DBnhm09AGz08FAz7KZD/xG/YDrVOmu3WqA7O/6r9sHaA8wD9KP8Z1APMB+ynUA+yX+q/IB+uHWAegB+zPpMftJ8DX7Dftr8BP7Of+32AP//h4+U6ym3Rf2S6iuQHal3bGBfbM8a1Gx9IHxrf8HlE+lP1y+AT9Wv+P16f3A9hr9cmRUiYFTH8TSsT3M2Lcdz/8uMXbeUViqq53Sgab+KT/oMxMZ7y3IkcCscAQnXC9f1LEpJGXVVQTsyvSzx1XKI/5Yp+Qf/eNTKklsuXv5EaSrz6QZ////Tfx3A49L/9NtgAA/ZP3/oUK5o53Ojjf9y+RAuM2+4RF+2AhJd55Nq5YUiaBl6g+3SHT/VIG8Oy+ZsHzn8w4u6+y6AipXeFEAvLUOWZWa8c1kCLqXxKkMFLNoVxpYB61En/oxdKiEyL3HvoTHvP//KDwxLG4mR9i08mASMHvu425zB/ajMfVytbFDisoAuAHQX04sX9A0kb+WROSYtn38/OpERKXjIU4As7czz/izP+fXq+l/nsjaJL8NSbVEak9qmizj+gRYPexW48VPY3df92f+EjWLN4wvlcdfyi6xt68Y0qZacRteXBsnOPmHVvTKjjZyTE+Mxh7VfSmSxCEf5oFph+xdANbDeprmuppGtk1DVR5Xtm309yQfdSj5SFT3H3PHBKWnU9Z/NaMYOvWpfG+0GoHEo5pnBnU4meB9Z+OpgN5szv4dQqqpK64jdm+2vmb04Y34WYFPvsICox0B6FI7xCdy9Ink3YShZADTkdWoaf0JlTOw18OshTN4xjPumkh1THviFOz6rWj/dFh1xpfEHi94t0yTlFxx40dJCPph/UKkZbHNldAlLfR17jsy5vXNnpxgPYnKLzmwUnCfbI1v870K6+AndvLAjF0cxReyPpYXqhaZQ1qmAyR6zIP9xBJfjWM35sMhc/GchZNP1jv/+wSk+8teGqaisc/wk/OschCEWNScjxIWwnKVW/fghnpQx7fb4vXoWiR8l4LNw0CPXnuMt9pvpV2tIPUZ9wsbt1/GBtwcVUnktnSGOt/LfApM57AQu1S6rkeKpdt34F6EGBqii5JcqeNEhB3N4UjLYQLfcRTCjn0jbZe92MTcXAirerKQxc+7GfO/KE7hRWJ5HwZwaXEmid0oiUV4Mnc3mPlWnuu7eaXIzBawZyT8A/H+PYeiUgj9yTYfz28eE/B+N/hzdGrv9oRvmAaLHELNrvrLWS2m0l5cHgYdruZRbyZLT0yy+Hb4XuMmEPWNhoPLSSFYo77vJ+wHgeoFNWVeByJYzmun0MlWF9a0LCKWUq5v4qoReLB/0l4t/arUhohSpNkCoBSmMdAFrCf7guI/X9/+OiHL/EeKgWhii4dNM3gb1v9VCtrLysXNjQ2qlEz/M5NtMhJoW/wxPaFhzlY+b9uxpwKxt68Pda9VBwrKCAbFfb/B/+qztf+3hj8N5aePOYHuZDv9jdLd+2P8LMw3BmMTtHV/XzKl5Enwl3OUKyoth3UaiPNQQJ5ILhlwbqvsTXvlOZAng2ZPKTe+/yZRrqageyqjBK3zmSmuNz1YeCj2RqRvoXE4ikE7ThIBr/g/n7p3eALOEMZL7Lj8VmKux/H2lX8boRl8l6NHO1bgdb/vWy0sXaIQ7FQQ/tDjdBfF0Xi743HUc5kUc5b3/e9QPsVPwL+v6q94Ovzb6vnuHkkAN/Z3KCwnyadybBiPYvuNx+Uu+2Za7775+Kg7Z9kaSYPeImky8NNmDgMqFPky3/EEgkBX+cHA0SA94EqRUhW37sPohaLwsvHgngZGwVcnqHPIoEB4twIAA==";
const OFFLINE_PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#F5F5F7">
<title>You&#39;re offline: EasyLean</title>
<style>
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;min-height:100vh;min-height:100dvh;display:flex;flex-direction:column;justify-content:center;background:#F5F5F7;color:#1D1D1F;font:400 16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:center;padding:calc(24px + env(safe-area-inset-top)) 16px calc(24px + env(safe-area-inset-bottom))}
main{width:100%;max-width:448px;margin:0 auto}
.brand{display:flex;align-items:center;justify-content:center;gap:8px;margin:0 0 20px;font:500 20px/28px ui-serif,"New York",Georgia,serif;letter-spacing:-0.04em}
.brand img{width:36px;height:36px;border-radius:9px}
h1{margin:0;font:500 24px/30px ui-serif,"New York",Georgia,serif;letter-spacing:-0.04em}
p{margin:8px 0 24px;font-size:15px;line-height:22px;color:#606066}
a,button{display:flex;align-items:center;justify-content:center;width:100%;min-height:52px;margin:0;padding:0 20px;border-radius:9999px;font:inherit;font-weight:700;text-decoration:none;cursor:pointer;transition:transform .12s;-webkit-tap-highlight-color:transparent}
button{border:0;background:#006BE0 linear-gradient(145deg,#ffffff38,transparent 58%);box-shadow:inset 0 1px 1px #ffffffae,0 8px 18px #006be047;color:#fff}
a{margin-top:8px;border:1px solid #DEDEE3;background:#fff;color:#1D1D1F;font-weight:600}
a:active,button:active{transform:scale(.978)}
a:focus-visible,button:focus-visible{outline:3px solid #006BE0;outline-offset:3px}
@media (prefers-reduced-motion:reduce){a,button{transition:none}a:active,button:active{transform:none}}
</style>
</head>
<body>
<main>
<div class="brand"><img src="${OFFLINE_MARK}" alt="" width="36" height="36">EasyLean</div>
<h1>You&#39;re offline</h1>
<p>This page needs a connection.</p>
<button type="button" onclick="location.reload()">Try again</button>
<a href="/today">Back to Today</a>
</main>
<script>addEventListener("online",function(){location.reload()})</script>
</body>
</html>`;
const offlinePage = () =>
  new Response(OFFLINE_PAGE, { status: 503, statusText: "Offline", headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });

self.addEventListener("install", (event) => {
  // Stay waiting until the page asks, so the update banner can offer a refresh.
  event.waitUntil(saveShell(SHELL));
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING" || event.data?.type === "SKIP_WAITING") self.skipWaiting();
  if (event.data?.type === "KEEP_FILES") event.waitUntil(keepFiles(event.data.files).catch(() => {}));
});

/** A build file that is being fetched right now: the app pages are saved side by side and share nearly all of theirs. */
const fetching = new Map();

/** Saves a build file unless it is here already. Gives false when the server no longer has it, and throws without a connection. */
function keepFile(cache, file) {
  if (!fetching.has(file)) {
    const work = (async () => {
      if (await cache.match(file)) return true;
      const answer = await fetch(file);
      if (answer.ok && !answer.redirected) await cache.put(file, answer);
      else await answer.body?.cancel();
      return answer.ok;
    })().finally(() => fetching.delete(file));
    fetching.set(file, work);
  }
  return fetching.get(file);
}

const BUILD_FILE = /^\/_next\/static\/[\w./~()%@-]+\.(?:js|css|woff2)(?:\?[\w=.-]+)?$/;
/**
 * Saves build files a page loaded before this worker was in charge of it. On a first visit the worker starts after
 * the page, so the parts a page only loads when it needs them, which no page names, went by unseen. Without them the
 * page does not open offline. The page lists what it loaded once the worker takes over (lib/loadedFiles.ts).
 */
async function keepFiles(files) {
  const wanted = [...new Set((Array.isArray(files) ? files : []).filter((file) => typeof file === "string" && BUILD_FILE.test(file) && !file.includes("..")))].slice(0, 150);
  const cache = await caches.open(CACHE);
  await Promise.all(wanted.map((file) => keepFile(cache, file).catch(() => {}))); // without a connection: the next time the page asks for it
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

const LIST = /^\/_next\/static\/shell-[\w-]+\.json$/;
/**
 * Everything the app pages of a release can ask for, also what they only load when it is needed, such as a sheet. No
 * page names those, and a first visit may never have loaded them. The build writes the list (lib/shellFiles.ts).
 */
async function partsOf(cache, release, named) {
  const query = /\?.*$/.exec(named.find((file) => /\.js\b/.test(file)) ?? "")?.[0] ?? ""; // some hosts mark the files of a release
  const list = `/_next/static/shell-${release}.json${query}`;
  if (!(await keepFile(cache, list))) return [];
  const files = await (await cache.match(list)).json().catch(() => []);
  return files.map((file) => file + query).filter((file) => BUILD_FILE.test(file));
}

const releaseOf = (response) => response.headers.get("X-Release");
const currentRelease = async () => (await (await caches.open(RELEASE)).match("/release"))?.text();

/**
 * Saves a page with the files it names, so it opens without a connection. Pages hold no personal data.
 * The page goes last: when a file is missing, the good copy from before stays.
 */
async function savePage(path, response) {
  const lost = (error) => {
    if (error?.name !== "QuotaExceededError") cutOff = true; // a full disk is not a lost connection
    throw error;
  };
  const cache = await caches.open(CACHE);
  const release = APP_PAGES.includes(path) && releaseOf(response);
  let cutOff = false;
  try {
    const named = filesOf(await response.clone().text());
    const parts = release ? await partsOf(cache, release, named).catch(lost) : [];
    await Promise.all([
      ...named.map(async (file) => {
        if (!(await keepFile(cache, file).catch(lost))) throw new Error(`${file} is gone`);
      }),
      // One that is gone breaks only what needs it. Without a connection the page waits, so it never opens half.
      ...parts.map((file) => keepFile(cache, file).catch(lost)),
    ]);
    await cache.put(path, response);
  } finally {
    // Also when a file is gone or the disk is full: the next visit then asks the server first, so nobody stays on an old
    // copy. When only the connection dropped, the copy keeps opening at once and the next visit tries again.
    if (release && !cutOff) {
      const before = await currentRelease();
      await (await caches.open(RELEASE)).put("/release", new Response(release));
      if (release !== before) {
        // The release on screen and the new one were used last, whatever else came by in between.
        for (const used of [before, release]) if (used) await moveListLast(cache, used).catch(() => {});
        await dropOldTabs(release);
      }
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
/** Once somebody is signed in, saves the app pages that are missing or of an older release. */
function fillShell() {
  filling ??= (async () => {
    const cache = await caches.open(CACHE);
    const [release, ...saved] = await Promise.all([currentRelease(), ...APP_PAGES.map((path) => cache.match(path))]);
    await saveShell(APP_PAGES.filter((_, i) => !saved[i] || (release && releaseOf(saved[i]) !== release)));
    await dropOldFiles();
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

const isListOf = (url, release) => new URL(url).pathname === `/_next/static/shell-${release}.json`;
async function moveListLast(cache, release) {
  const key = (await cache.keys()).find((request) => isListOf(request.url, release));
  const list = key && (await cache.match(key.url));
  if (!list) return;
  await cache.delete(key.url);
  await cache.put(key.url, list);
}

/** How many releases keep their files here. A tab that was left open still loads parts of the release it started with. */
const RELEASES_KEPT = 3;
/** Forgets build files that only older releases used, so they don't pile up. */
async function dropOldFiles() {
  const cache = await caches.open(CACHE);
  const [release, ...pages] = await Promise.all([currentRelease(), ...APP_PAGES.map((path) => cache.match(path))]);
  if (!release) return; // after a Refresh or a sign-out: the next visit says which one counts
  const files = (await cache.keys()).map((request) => request.url).filter((url) => new URL(url).pathname.startsWith("/_next/static/"));
  const lists = files.filter((url) => LIST.test(new URL(url).pathname)); // used longest ago first
  if (lists.length <= RELEASES_KEPT) return;
  const open = [release, ...pages.map((page) => page && releaseOf(page))]; // never the files of a page that is saved here
  const kept = lists.filter((url, i) => i >= lists.length - RELEASES_KEPT || open.some((one) => one && isListOf(url, one)));
  const used = new Set(kept.map((url) => new URL(url).pathname));
  for (const url of kept) for (const file of await (await cache.match(url)).json()) used.add(file);
  for (const path of SHELL) for (const file of filesOf((await (await cache.match(path))?.text()) ?? "")) used.add(new URL(file, location.origin).pathname);
  // Fonts stay the same from release to release, and no list names them.
  await Promise.all(files.filter((url) => !used.has(new URL(url).pathname) && !/\.woff2\b/.test(url)).map((url) => cache.delete(url)));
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

/**
 * Nothing personal is on screen until the server says who is signed in, so that is asked the moment an app page starts to
 * open and not when the page's first script runs. The answer is for that one page, once, and is never saved.
 */
const WHO = "/api/access";
const WHO_FRESH_MS = 5000;
const who = new Map(); // the page that is opening -> when it was asked, and the answer
function askWho(page) {
  for (const [id, { at }] of who) if (Date.now() - at > WHO_FRESH_MS) who.delete(id);
  if (!page || navigator.onLine === false) return null;
  const answer = fetch(WHO, { cache: "no-store" }).catch(() => null);
  who.set(page, { at: Date.now(), answer });
  return answer;
}

/** The page's own question. It is asked again when nobody is signed in: only the page can say whose copy this device has. */
async function answerWho(request, page) {
  const { at, answer } = who.get(page);
  who.delete(page);
  const early = Date.now() - at <= WHO_FRESH_MS ? await answer : null;
  return early?.ok && early.headers.get("X-User") ? early : fetch(request);
}

/** App pages open from this device and are refreshed behind it. The update banner offers a newer release. */
async function openPage(event, path) {
  const copy = await readyCopy(event.request, path).catch(() => null);
  if (!copy) return askServer(event, path);
  const asked = askWho(event.resultingClientId);
  // After that answer, so the two don't share the connection. No connection: the copy stays.
  event.waitUntil(Promise.resolve(asked).then(() => refreshPage(event, path)).catch(() => {}));
  return copy;
}

/** Network first. The saved copy opens when there is no connection or it takes too long. */
function askServer(event, path) {
  const { request } = event;
  const saved = () => caches.match(path);
  // Never another page in its place: Today opened at a different address fails there.
  const offline = async () => (await saved()) || offlinePage();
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
  if (request.method === "GET" && url.origin === location.origin && url.pathname === WHO && who.has(event.clientId)) {
    event.respondWith(answerWho(request, event.clientId));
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
