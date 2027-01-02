import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { unstable_getResponseFromNextConfig as respond } from "next/experimental/testing/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RELEASE_CACHE } from "../lib/savedPages";
import nextConfig from "../next.config";

const SOURCE = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
const APP_PAGES = ["/today", "/meals", "/groceries", "/progress", "/settings"];
const CACHE = /const CACHE = "([^"]+)"/.exec(SOURCE)![1];
const HOST = "https://easylean.app";

type Answer = () => Response | Promise<Response>;

type Copies = Map<string, Response>;
type Asked = { path: string; redirect?: string };

/** Runs the real worker against a pretend server and cache. */
function worker(server: (path: string) => Answer, boxes = new Map<string, Copies>(), noRoomFor: (path: string) => boolean = () => false) {
  const listeners = new Map<string, (event: unknown) => void>();
  const asked: Asked[] = [];
  const messages: unknown[] = [];
  /** Tab answers are kept under their whole address, pages and files under their path. */
  const pathOf = (r: string | { url: string }) => {
    const url = new URL(typeof r === "string" ? r : r.url, HOST);
    return url.searchParams.has("_rsc") ? url.pathname + url.search : url.pathname;
  };
  const box = (name: string) => boxes.get(name) ?? boxes.set(name, new Map()).get(name)!;
  const open = (name: string) => ({
    match: async (r: string | { url: string }) => box(name).get(pathOf(r))?.clone(),
    put: async (r: string | { url: string }, response: Response) => {
      if (noRoomFor(pathOf(r))) throw new DOMException("full", "QuotaExceededError");
      box(name).set(pathOf(r), response);
    },
    keys: async () => [...box(name).keys()].map((path) => ({ url: HOST + path })),
    delete: async (r: string) => box(name).delete(pathOf(r)),
  });
  runInNewContext(SOURCE, {
    self: {
      addEventListener: (name: string, fn: (event: unknown) => void) => listeners.set(name, fn),
      clients: { claim: async () => {}, get: async () => ({ postMessage: (m: unknown) => messages.push(m) }) },
    },
    location: { origin: HOST },
    caches: {
      open: async (name: string) => open(name),
      match: async (r: string | { url: string }) => [...boxes.values()].map((b) => b.get(pathOf(r))).find(Boolean)?.clone(),
      keys: async () => [...boxes.keys()],
      delete: async (name: string) => boxes.delete(name),
    },
    fetch: async (r: string | { url: string }, init?: RequestInit) => {
      asked.push({ path: pathOf(r), redirect: init?.redirect });
      return server(pathOf(r))();
    },
    Date,
    navigator: { onLine: true },
    Response,
    URL,
    setTimeout,
  });
  /** Settles when the answer is there and all background work is done. */
  const send = (name: string, request: object = {}) => {
    const work: Promise<unknown>[] = [];
    let answer: Promise<Response> | undefined;
    listeners.get(name)!({ request, data: (request as { data?: unknown }).data, resultingClientId: "page", clientId: (request as { from?: string }).from ?? "", waitUntil: (p: Promise<unknown>) => work.push(p), respondWith: (p: Promise<Response>) => (answer = p) });
    const settled = async () => {
      await answer;
      for (let i = 0; i < work.length; i++) await work[i];
    };
    return { answer, settled };
  };
  const visit = (path: string, cache = "default") => send("fetch", { method: "GET", mode: "navigate", url: HOST + path, cache });
  /** Opens a page and gives its text, once all background work is done. */
  const read = async (path: string, cache?: string) => {
    const { answer, settled } = visit(path, cache);
    const text = await (await answer!).text();
    await settled();
    return text;
  };
  return { boxes, stored: box(CACHE), asked, messages, send, visit, read };
}

const page = (text: string, release = "r1"): Answer => () => new Response(text, { headers: { "X-Release": release } });
/** What fetch gives for a redirect that is not followed. */
const redirect: Answer = () => ({ ok: false, redirected: false, body: null, type: "opaqueredirect" }) as unknown as Response;
/** What the tab bar asks for. */
const tab = (path: string) => ({ method: "GET", mode: "cors", url: HOST + path });
const offline: Answer = () => Promise.reject(new Error("offline"));

describe("service worker", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("does not store the sign-in redirect at install, and still finishes installing", async () => {
    const sw = worker((path) => (APP_PAGES.includes(path) ? redirect : page("landing")));
    await sw.send("install").settled();
    expect([...sw.stored.keys()].sort()).toEqual(["/", "/manifest.json"]);
    expect(sw.asked.every((r) => r.redirect === "manual")).toBe(true);
  });

  it("does not fetch the script for old browsers, but keeps it when one asks", async () => {
    const html = '<script src="/_next/static/chunks/old.js" noModule="" nonce="x"></script><script src="/_next/static/chunks/new.js" async="" nonce="x"></script>';
    const sw = worker((path) => page(path.startsWith("/_next") ? "code" : html));
    await sw.send("install").settled();
    expect(sw.stored.has("/_next/static/chunks/new.js")).toBe(true);
    expect(sw.asked.some((r) => r.path.endsWith("old.js"))).toBe(false);
    await sw.send("fetch", { method: "GET", mode: "no-cors", url: `${HOST}/_next/static/chunks/old.js` }).settled();
    expect(sw.stored.has("/_next/static/chunks/old.js")).toBe(true);
  });

  it("installs without a connection", async () => {
    const sw = worker(() => () => Promise.reject(new Error("offline")));
    await expect(sw.send("install").settled()).resolves.toBeUndefined();
  });

  it("saves every app page, with the files it needs, after one of them opened", async () => {
    let signedIn = false;
    const sw = worker((path) => {
      if (path.startsWith("/_next/static/")) return page("code");
      return APP_PAGES.includes(path) && !signedIn ? redirect : page(`${path} <script src="/_next/static/chunks/a${path.slice(1)}.js">`);
    });
    await sw.send("install").settled();
    signedIn = true;
    const visit = sw.visit("/today");
    expect(await (await visit.answer!).text()).toContain("/today");
    await visit.settled();
    for (const path of APP_PAGES) {
      expect(sw.stored.has(path)).toBe(true);
      expect(sw.stored.has(`/_next/static/chunks/a${path.slice(1)}.js`)).toBe(true);
    }
  });

  it("also fills them in when the tab bar asks for a page", async () => {
    const sw = worker(() => page("page"));
    await sw.send("fetch", tab("/groceries?_rsc=abc")).settled();
    expect(APP_PAGES.every((path) => sw.stored.has(path))).toBe(true);
  });

  it("never stores a redirected or failed page", async () => {
    const sw = worker((path) => (path === "/today" ? redirect : () => new Response("oops", { status: 500 })));
    for (const path of ["/today", "/meals"]) {
      const visit = sw.visit(path);
      await visit.answer;
      await visit.settled();
    }
    expect(sw.stored.size).toBe(0);
  });

  it("opens the saved copy offline", async () => {
    let online = true;
    const sw = worker((path) => (online ? page(path) : () => Promise.reject(new Error("offline"))));
    await sw.visit("/today").settled();
    online = false;
    expect(await (await sw.visit("/groceries").answer!).text()).toBe("/groceries");
  });

  it("opens the saved copy of the landing page after 3 seconds of silence, and keeps the late answer for next time", async () => {
    let late: (r: Response) => void = () => {};
    let slow = false;
    const sw = worker(() => (slow ? () => new Promise<Response>((done) => (late = done)) : page("old")));
    await sw.visit("/").settled();
    slow = true;
    const visit = sw.visit("/");
    let opened = false;
    void visit.answer!.then(() => (opened = true));
    await vi.advanceTimersByTimeAsync(2_900);
    expect(opened).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    expect(await (await visit.answer!).text()).toBe("old");
    late(new Response("new"));
    await visit.settled();
    expect(await sw.stored.get("/")!.clone().text()).toBe("new");
  });
});

describe("app pages open from the device", () => {
  /** A device that has opened Today on release r1. `answer` is what the server says from now on. */
  const device = async () => {
    const now = { answer: ((path) => page(`${path} r1`)) as (path: string) => Answer };
    const sw = worker((path) => now.answer(path));
    await sw.visit("/today").settled();
    sw.asked.length = 0;
    return { sw, now };
  };
  const chunk = (name: string) => `<script src="/_next/static/chunks/${name}.js"></script>`;

  it("opens at once without waiting for the server, on every app page", async () => {
    const { sw, now } = await device();
    now.answer = () => () => new Promise<Response>(() => {});
    for (const path of APP_PAGES) expect(await (await sw.visit(path).answer!).text()).toBe(`${path} r1`);
  });

  it("asks the server once behind it, and opens the new release next time", async () => {
    const { sw, now } = await device();
    now.answer = (path) => page(`${path} r2`, "r2");
    expect(await sw.read("/today")).toBe("/today r1");
    expect(sw.asked.filter((r) => r.path === "/today")).toHaveLength(1);
    expect(sw.messages).toEqual([{ type: "NEW_RELEASE" }]);
    expect(await sw.read("/today")).toBe("/today r2");
    expect(sw.messages).toHaveLength(1); // nothing newer the second time
  });

  it("never opens a copy that is known to be of an older release", async () => {
    const { sw, now } = await device();
    now.answer = (path) => page(`${path} r2`, "r2");
    await sw.read("/today");
    expect(await sw.read("/groceries")).toBe("/groceries r2");
  });

  it("keeps the good copy when the refresh fails in any way", async () => {
    const answers: Answer[] = [offline, () => new Response("oops", { status: 500, headers: { "X-Release": "r2" } }), () => new Response("Sign in to the hotel Wi-Fi")];
    for (const answer of answers) {
      const { sw, now } = await device();
      now.answer = () => answer;
      expect(await sw.read("/today")).toBe("/today r1");
      expect(await sw.read("/today")).toBe("/today r1");
    }
  });

  it("does not save a page when one of its files is missing, and then asks the server first", async () => {
    const { sw, now } = await device();
    now.answer = (path) => (path.startsWith("/_next") ? () => new Response("gone", { status: 404 }) : page(`${path} r2 ${chunk("a")}`, "r2"));
    expect(await sw.read("/today")).toBe("/today r1");
    expect(await sw.stored.get("/today")!.clone().text()).toBe("/today r1");
    expect(await sw.read("/today")).toContain("/today r2");
    now.answer = () => offline;
    expect(await sw.read("/today")).toBe("/today r1");
  });

  it("tries again on the next visit when the connection dropped halfway", async () => {
    const { sw, now } = await device();
    const r2 = (path: string) => (path.startsWith("/_next") ? page("code") : page(`${path} r2 ${chunk("a")}`, "r2"));
    now.answer = (path) => (path.startsWith("/_next") ? offline : r2(path));
    expect(await sw.read("/today")).toBe("/today r1");
    now.answer = r2;
    expect(await sw.read("/today")).toBe("/today r1");
    expect(await sw.read("/today")).toContain("/today r2");
  });

  it("asks the server first after a reload, and once the release is forgotten (Refresh, signing out)", async () => {
    const { sw, now } = await device();
    now.answer = (path) => page(`${path} r2`, "r2");
    expect(await sw.read("/today", "no-cache")).toBe("/today r2");
    now.answer = (path) => page(`${path} r3`, "r3");
    sw.boxes.delete(RELEASE_CACHE);
    expect(await sw.read("/today")).toBe("/today r3");
  });

  it("asks the server first again once somebody is signed out, and keeps the offline copy", async () => {
    const { sw, now } = await device();
    now.answer = (path) => (APP_PAGES.includes(path) ? redirect : page("other"));
    expect(await sw.read("/today")).toBe("/today r1");
    expect((await sw.visit("/today").answer!).type).toBe("opaqueredirect");
    now.answer = () => offline;
    expect(await sw.read("/today")).toBe("/today r1");
  });

  it("leaves sign-in, onboarding, consent, account, legal, demo and film pages, and the API, to the server", async () => {
    const { sw, now } = await device();
    for (const path of ["/signin", "/login", "/reset", "/onboarding", "/agree", "/account", "/terms", "/privacy", "/meals/import", "/"]) {
      now.answer = () => page("first");
      await sw.read(path);
      now.answer = () => page("second");
      expect(await sw.read(path)).toBe("second");
    }
    for (const path of ["/today?film=1", "/today?demo=1"]) expect(await sw.read(path)).toBe("second");
    expect(sw.send("fetch", { method: "GET", mode: "cors", url: `${HOST}/api/access` }).answer).toBeUndefined();
  });

  it("opens a page with its own query, such as from a notification", async () => {
    const { sw, now } = await device();
    now.answer = () => offline;
    expect(await sw.read("/today?swap=dinner")).toBe("/today r1");
  });

  it("answers tab switches from the device until the next release", async () => {
    const { sw, now } = await device();
    const switchTo = async (path: string) => {
      const { answer, settled } = sw.send("fetch", tab(path));
      const text = await (await answer!).text();
      await settled();
      return text;
    };
    now.answer = () => page("tab r1");
    expect(await switchTo("/meals?_rsc=abc")).toBe("tab r1");
    now.answer = () => offline;
    expect(await switchTo("/meals?_rsc=abc")).toBe("tab r1");
    await expect(switchTo("/meals?_rsc=other")).rejects.toThrow("offline"); // the router then opens the saved page
    now.answer = () => page("r2", "r2");
    await sw.read("/today");
    expect([...sw.stored.keys()].filter((path) => path.includes("_rsc"))).toEqual([]);
    expect(await switchTo("/meals?_rsc=abc")).toBe("r2");
    now.answer = () => redirect;
    await sw.read("/today"); // signed out
    now.answer = () => page("from the server", "r2");
    expect(await switchTo("/meals?_rsc=abc")).toBe("from the server");
  });

  it("does not keep a tab with its own query", async () => {
    const { sw } = await device();
    expect(sw.send("fetch", tab("/meals?tab=recipes&_rsc=abc")).answer).toBeUndefined();
  });

  it("brings complete copies along when a new worker takes over without a connection, and leaves broken ones", async () => {
    const boxes = new Map<string, Copies>([
      ["autopilot30-v1", new Map([["/today", new Response(chunk("a"))], ["/_next/static/chunks/a.js", new Response("code")], ["/meals", new Response(chunk("lost"))]])],
      ["easylean-shared", new Map()],
    ]);
    const sw = worker(() => offline, boxes);
    await sw.send("install").settled();
    await sw.send("activate").settled();
    expect([...sw.stored.keys()].sort()).toEqual(["/_next/static/chunks/a.js", "/today"]);
    expect([...boxes.keys()].sort()).toEqual([CACHE, "easylean-shared"].sort());
  });

  it("gets the release from a header on exactly those pages", async () => {
    const release = async (path: string) => (await respond({ url: HOST + path, nextConfig })).headers.get("X-Release");
    for (const path of APP_PAGES) expect(await release(path)).toBeTruthy();
    for (const path of ["/", "/signin", "/meals/import", "/api/access"]) expect(await release(path)).toBeNull();
  });
});

describe("who is signed in", () => {
  const ME = { paid: true, user: "me" };
  const access = (from: string) => ({ method: "GET", mode: "cors", url: `${HOST}/api/access`, from });
  /** A device with Today saved. `who` answers each question about who is signed in, in turn. */
  const device = async (who: Answer[]) => {
    let n = 0;
    const sw = worker((path) => (path === "/api/access" ? who[Math.min(n++, who.length - 1)] : page(path)));
    await sw.visit("/today").settled();
    sw.asked.length = 0;
    return { sw, asked: () => sw.asked.filter((r) => r.path === "/api/access").length };
  };
  const says = (body: { user?: string | null; paid?: boolean; deleted?: boolean }, status = 200): Answer =>
    () => Response.json(body, { status, headers: body.user ? { "X-User": body.user } : {} });

  it("is asked as the page starts to open, once, and the page that opened gets that answer", async () => {
    const { sw, asked } = await device([says(ME), says({ paid: true, user: "somebody else" })]);
    await sw.visit("/today").answer;
    expect(asked()).toBe(1); // before the page asked anything
    expect(await (await sw.send("fetch", access("page")).answer!).json()).toEqual(ME);
    expect(asked()).toBe(1);
    expect([...sw.boxes.values()].some((box) => box.has("/api/access"))).toBe(false);
  });

  it("is never told to another tab, nor twice to the same one", async () => {
    const { sw } = await device([says(ME)]);
    await sw.visit("/today").answer;
    expect(sw.send("fetch", access("another tab")).answer).toBeUndefined(); // goes to the server itself
    await sw.send("fetch", access("page")).answer;
    expect(sw.send("fetch", access("page")).answer).toBeUndefined();
  });

  it("is asked again by the page when nobody is signed in, or the server could not say", async () => {
    for (const first of [says({ paid: false, user: null }), says({}, 503), offline]) {
      const { sw, asked } = await device([first, says({ paid: false, user: null, deleted: true })]);
      await sw.visit("/today").answer;
      expect(await (await sw.send("fetch", access("page")).answer!).json()).toMatchObject({ deleted: true });
      expect(asked()).toBe(2);
    }
  });

  it("is not kept for a page that asks much later", async () => {
    const { sw, asked } = await device([says(ME), says({ paid: false, user: null })]);
    await sw.visit("/today").answer;
    const now = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 6000);
    expect(await (await sw.send("fetch", access("page")).answer!).json()).toMatchObject({ user: null });
    now.mockRestore();
    expect(asked()).toBe(2);
  });

  it("is not asked for pages that come from the server, such as after signing out", async () => {
    const { sw, asked } = await device([says(ME)]);
    sw.boxes.delete(RELEASE_CACHE);
    await sw.visit("/today").answer;
    await sw.visit("/signin").answer;
    expect(asked()).toBe(0);
  });
});

describe("meal photo caching", () => {
  it("covers the photos and never the /meals page", async () => {
    const cacheFor = async (path: string) => (await respond({ url: HOST + path, nextConfig })).headers.get("Cache-Control");
    for (const path of ["/meals/el001.webp", "/meals/thumbs/el001.webp"]) {
      expect(await cacheFor(path)).toBe("public, max-age=604800, stale-while-revalidate=2592000");
    }
    for (const path of ["/meals", "/meals/import"]) expect(await cacheFor(path)).toBeNull();
  });
});

describe("a first visit", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const files = ["/_next/static/chunks/app.js", "/_next/static/chunks/lazy-sheet.js", "/_next/static/chunks/lazy-chart.js", "/_next/static/chunks/lazy-share.js"];
  /** Today names one script. The three others are only loaded when the page runs, so no page names them. */
  const server = (down = false) => (path: string): Answer =>
    down ? offline : path === "/today" ? page('<script src="/_next/static/chunks/app.js"></script>today') : files.includes(path) ? page(`code of ${path}`) : redirect;

  it("saves what the page loaded before the worker took over, so Today opens offline after one visit", async () => {
    const boxes = new Map<string, Copies>();
    const sw = worker(server(), boxes);
    // The worker installs while the page is already running: it saves Today and the one script Today names.
    await sw.send("install").settled();
    expect(sw.stored.has("/_next/static/chunks/lazy-sheet.js")).toBe(false);
    // It takes over, and the page lists what it had loaded by itself.
    await sw.send("message", { data: { type: "KEEP_FILES", files } }).settled();
    for (const file of files) expect(sw.stored.has(file)).toBe(true);

    // The connection is gone. Today and every part of it still come from the device.
    const later = worker(server(true), boxes);
    expect(await later.read("/today")).toContain("today");
    for (const file of files) {
      const { answer } = later.send("fetch", { method: "GET", mode: "no-cors", url: HOST + file });
      expect(await (await answer!).text()).toBe(`code of ${file}`);
    }
  });

  /** One release: Today names one script, and the build's list also has the sheet that script loads later. */
  const release = (id: string, sheet: Answer = () => new Response("sheet"), list: Answer = () => Response.json([`/_next/static/chunks/${id}.js`, `/_next/static/chunks/${id}-sheet.js`])) => (path: string): Answer =>
    APP_PAGES.includes(path) ? page(`<script src="/_next/static/chunks/${id}.js?dpl=${id}"></script>${path} ${id}`, id)
    : path === `/_next/static/chunks/${id}.js` ? () => new Response("code")
    : path === `/_next/static/chunks/${id}-sheet.js` ? sheet
    : path === `/_next/static/shell-${id}.json` ? list
    : redirect;

  it("saves the parts that no page names and the first visit never loaded, before Today counts as saved", async () => {
    const boxes = new Map<string, Copies>();
    const sw = worker(release("r1"), boxes);
    await sw.send("install").settled();
    expect(sw.stored.has("/_next/static/chunks/r1-sheet.js")).toBe(true);
    expect([...sw.stored.keys()].indexOf("/today")).toBeGreaterThan([...sw.stored.keys()].indexOf("/_next/static/chunks/r1-sheet.js"));
    for (const path of APP_PAGES) expect(await worker(() => offline, boxes).read(path)).toContain(`${path} r1`);
    // The five pages share their files: each one is asked for once.
    for (const file of ["r1.js", "r1-sheet.js"]) expect(sw.asked.filter((r) => r.path.endsWith(`/${file}`))).toHaveLength(1);
    expect(sw.asked.filter((r) => r.path.includes("/shell-"))).toHaveLength(1);
  });

  it("also when a shared script was already saved by the landing page or sign-in", async () => {
    const boxes = new Map<string, Copies>();
    const landing = (path: string): Answer => (path === "/" ? page('<script src="/_next/static/chunks/r1.js?dpl=r1"></script>home', "") : APP_PAGES.includes(path) ? redirect : release("r1")(path));
    await worker(landing, boxes).send("install").settled();
    const sw = worker(release("r1"), boxes);
    await sw.visit("/today").settled();
    expect(sw.stored.has("/_next/static/chunks/r1-sheet.js")).toBe(true);
  });

  it("never leaves Today saved without a part when the connection drops, and finishes on the next visit", async () => {
    const boxes = new Map<string, Copies>();
    await worker(release("r1", offline), boxes).send("install").settled();
    // Half of it would open as "This page didn't load". Instead it says that there is no connection.
    expect(await worker(() => offline, boxes).read("/today")).toContain("You&#39;re offline");
    await worker(release("r1"), boxes).visit("/today").settled();
    expect(await worker(() => offline, boxes).read("/today")).toContain("/today r1");
  });

  it("saves the parts of a new release while the old one is open, and every app page moves to it", async () => {
    const boxes = new Map<string, Copies>();
    await worker(release("r1"), boxes).read("/today");
    const sw = worker(release("r2"), boxes);
    expect(await sw.read("/today")).toContain("r1");
    expect(sw.stored.has("/_next/static/chunks/r2-sheet.js")).toBe(true);
    for (const path of APP_PAGES) expect(await worker(() => offline, boxes).read(path)).toContain(`${path} r2`);
    // The tab that is open still runs r1, so its parts are still here.
    expect(sw.stored.has("/_next/static/chunks/r1-sheet.js")).toBe(true);
  });

  it("does not lose the page over a part or a list that is gone", async () => {
    const gone: Answer = () => new Response("gone", { status: 404 });
    for (const server of [release("r3", gone), release("r3", undefined, gone), release("r3", undefined, () => new Response("<html>Wi-Fi login"))]) {
      const boxes = new Map<string, Copies>();
      await worker(server, boxes).read("/today");
      expect(await worker(() => offline, boxes).read("/today")).toContain("/today r3");
    }
  });

  it("drops the files that only older releases used, but not those of the last three, fonts, or the saved landing page", async () => {
    const boxes = new Map<string, Copies>();
    const kept = new Map<string, Response>([["/_next/static/media/serif.woff2", new Response("font")], ["/", new Response('<script src="/_next/static/chunks/home.js"></script>')], ["/_next/static/chunks/home.js", new Response("home")]]);
    boxes.set(CACHE, new Map(kept));
    for (const id of ["r1", "r2", "r3"]) await worker(release(id), boxes).read("/today");
    const stored = boxes.get(CACHE)!;
    expect(stored.has("/_next/static/chunks/r1-sheet.js")).toBe(true);
    await worker(release("r4"), boxes).read("/today");
    expect([...stored.keys()].filter((file) => file.includes("r1"))).toEqual([]);
    for (const id of ["r2", "r3", "r4"]) for (const file of [`chunks/${id}.js`, `chunks/${id}-sheet.js`, `shell-${id}.json`]) expect(stored.has(`/_next/static/${file}`), file).toBe(true);
    for (const file of kept.keys()) expect(stored.has(file), file).toBe(true);
    // Going back to an older release: its files count as in use, however long ago they were first saved.
    for (const id of ["r2", "r5"]) await worker(release(id), boxes).read("/today");
    await worker(release("r2"), boxes).read("/today");
    expect(stored.has("/_next/static/chunks/r2-sheet.js")).toBe(true);
    expect(await worker(() => offline, boxes).read("/today")).toContain("/today r2");
  });

  it("keeps the files of the release on screen, also after going back to it or when newer ones never finished", async () => {
    const back = new Map<string, Copies>();
    for (const id of ["r2", "r3", "r4", "r2", "r5"]) await worker(release(id), back).read("/today");
    expect(back.get(CACHE)!.has("/_next/static/chunks/r2-sheet.js")).toBe(true);
    const weak = new Map<string, Copies>();
    await worker(release("r1"), weak).read("/today");
    for (const id of ["r2", "r3", "r4"]) await worker(release(id, offline), weak).read("/today");
    await worker(release("r5"), weak).read("/today");
    expect(weak.get(CACHE)!.has("/_next/static/chunks/r1-sheet.js")).toBe(true);
    expect(await worker(() => offline, weak).read("/today")).toContain("/today r5");
  });

  it("does not stay on the old release when the phone has no room for the new one", async () => {
    const boxes = new Map<string, Copies>();
    await worker(release("r1"), boxes).read("/today");
    const full = (path: string) => path.includes("/chunks/r2");
    expect(await worker(release("r2"), boxes, full).read("/today")).toContain("r1");
    expect(await worker(release("r2"), boxes, full).read("/today")).toContain("r2");
    expect(await worker(() => offline, boxes).read("/today")).toContain("/today r1");
  });

  it("does not fetch a file it already has, and saves nothing but our own build files", async () => {
    const sw = worker(server());
    await sw.send("install").settled();
    const before = sw.asked.length;
    await sw.send("message", { data: { type: "KEEP_FILES", files: ["/_next/static/chunks/app.js", "/api/access", "https://evil.example/x.js", "/_next/static/../../api/secret.js", 7, null] } }).settled();
    expect(sw.asked.length).toBe(before);
    await sw.send("message", { data: { type: "KEEP_FILES", files: "nonsense" } }).settled();
    await sw.send("message", { data: { type: "KEEP_FILES" } }).settled();
    expect(sw.asked.length).toBe(before);
  });

  it("keeps a file under its whole address when the host adds a query to it", async () => {
    const sw = worker(() => page("code"));
    await sw.send("message", { data: { type: "KEEP_FILES", files: ["/_next/static/chunks/lazy.js?dpl=abc_1"] } }).settled();
    expect(sw.asked.map((r) => r.path)).toEqual(["/_next/static/chunks/lazy.js"]);
    expect(sw.stored.size).toBe(1);
  });

  it("keeps going when the connection drops halfway, and never saves a failed answer", async () => {
    const sw = worker((path) => (path.includes("lazy-chart") ? offline : path.includes("lazy-share") ? () => new Response("gone", { status: 404 }) : server()(path)));
    await sw.send("install").settled();
    await sw.send("message", { data: { type: "KEEP_FILES", files } }).settled();
    expect(sw.stored.has("/_next/static/chunks/lazy-sheet.js")).toBe(true);
    expect(sw.stored.has("/_next/static/chunks/lazy-chart.js")).toBe(false);
    expect(sw.stored.has("/_next/static/chunks/lazy-share.js")).toBe(false);
  });
});

describe("a page with no saved copy, without a connection", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  /** A device that opened Today, so every app page is saved, and then lost its connection. */
  const cutOff = async () => {
    let online = true;
    const sw = worker((path) => (online ? page(`${path} saved`) : offline));
    await sw.visit("/today").settled();
    online = false;
    sw.asked.length = 0;
    return sw;
  };

  it("gets a short offline page of its own, never Today under another address", async () => {
    const sw = await cutOff();
    for (const path of ["/support", "/privacy", "/terms", "/refunds", "/account", "/signin", "/meals/import", "/no-such-page"]) {
      const answer = await sw.visit(path).answer!;
      const text = await answer.text();
      expect(answer.status, path).toBe(503);
      expect(answer.headers.get("Content-Type"), path).toContain("text/html");
      expect(text, path).toContain("You&#39;re offline");
      expect(text, path).not.toContain("/today saved");
    }
  });

  it("still opens Today and the other saved app pages", async () => {
    const sw = await cutOff();
    for (const path of APP_PAGES) {
      const answer = await sw.visit(path).answer!;
      expect(answer.status, path).toBe(200);
      expect(await answer.text(), path).toBe(`${path} saved`);
    }
  });

  it("gives the offline page for an app page that was never saved, instead of Today", async () => {
    let online = true;
    // Only Today could be saved: the others answered with an error.
    const sw = worker((path) => (!online ? offline : path === "/today" ? page("/today saved") : () => new Response("no", { status: 500 })));
    await sw.visit("/today").settled();
    online = false;
    expect(await sw.read("/today")).toBe("/today saved");
    const answer = await sw.visit("/meals").answer!;
    expect(answer.status).toBe(503);
    expect(await answer.text()).not.toContain("/today saved");
  });

  it("is there before anything was ever saved, and needs no other file", async () => {
    const sw = worker(() => offline);
    await sw.send("install").settled();
    const text = await sw.read("/today");
    expect(text).toContain("You&#39;re offline");
    // One link, to Today. No script, style, font or picture that would have to load.
    expect([...text.matchAll(/(?:href|src)="([^"]+)"/g)].map((m) => m[1]).filter((to) => !to.startsWith("data:"))).toEqual(["/today"]);
    expect(text).toContain(">Back to Today</a>");
    expect(text).not.toMatch(/url\(|@import|<link/);
  });

  it("offers trying again first, for a visitor who has no Today, and Today second", async () => {
    const sw = worker(() => offline);
    const text = await sw.read("/refunds");
    const again = text.indexOf('<button type="button" onclick="location.reload()">Try again</button>');
    expect(again).toBeGreaterThan(-1);
    expect(text.indexOf(">Back to Today</a>")).toBeGreaterThan(again);
    expect(text.match(/<button/g)).toHaveLength(1);
  });

  it("says nothing it cannot know: no promise about saved data, no claims", async () => {
    const sw = worker(() => offline);
    const words = (await sw.read("/support")).replace(/<style>[\s\S]*?<\/style>|<script>[\s\S]*?<\/script>|<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    expect(words).toBe("You&#39;re offline: EasyLean EasyLean You&#39;re offline This page needs a connection. Try again Back to Today");
  });
});
