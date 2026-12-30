import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { unstable_getResponseFromNextConfig as respond } from "next/experimental/testing/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import nextConfig from "../next.config";

const SOURCE = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
const APP_PAGES = ["/today", "/meals", "/groceries", "/progress", "/settings"];
const HOST = "https://easylean.app";

type Answer = () => Response | Promise<Response>;

/** Runs the real worker against a pretend server and cache. */
function worker(server: (path: string) => Answer) {
  const listeners = new Map<string, (event: unknown) => void>();
  const stored = new Map<string, Response>();
  const asked: { path: string; redirect?: string }[] = [];
  const pathOf = (r: string | { url: string }) => (typeof r === "string" ? r : new URL(r.url).pathname);
  const cache = {
    match: async (r: string | { url: string }) => stored.get(pathOf(r))?.clone(),
    put: async (r: string | { url: string }, response: Response) => void stored.set(pathOf(r), response),
  };
  runInNewContext(SOURCE, {
    self: { addEventListener: (name: string, fn: (event: unknown) => void) => listeners.set(name, fn) },
    location: { origin: HOST },
    caches: { open: async () => cache, match: cache.match, keys: async () => [], delete: async () => true },
    fetch: async (r: string | { url: string }, init?: RequestInit) => {
      asked.push({ path: pathOf(r), redirect: init?.redirect });
      return server(pathOf(r))();
    },
    Response,
    URL,
    setTimeout,
  });
  /** Settles when the answer is there and all background work is done. */
  const send = (name: string, request: object = {}) => {
    const work: Promise<unknown>[] = [];
    let answer: Promise<Response> | undefined;
    listeners.get(name)!({ request, waitUntil: (p: Promise<unknown>) => work.push(p), respondWith: (p: Promise<Response>) => (answer = p) });
    const settled = async () => {
      for (let i = 0; i < work.length; i++) await work[i];
    };
    return { answer, settled };
  };
  const visit = (path: string) => send("fetch", { method: "GET", mode: "navigate", url: HOST + path });
  return { stored, asked, send, visit };
}

const page = (text: string): Answer => () => new Response(text);
/** What fetch gives for a redirect that is not followed. */
const redirect: Answer = () => ({ ok: false, redirected: false, body: null }) as unknown as Response;

describe("service worker", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("does not store the sign-in redirect at install, and still finishes installing", async () => {
    const sw = worker((path) => (APP_PAGES.includes(path) ? redirect : page("landing")));
    await sw.send("install").settled();
    expect([...sw.stored.keys()].sort()).toEqual(["/", "/manifest.json"]);
    expect(sw.asked.every((r) => r.redirect === "manual")).toBe(true);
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

  it("also fills them in when the tab bar asks for a page, without touching that request", async () => {
    const sw = worker(() => page("page"));
    const { answer, settled } = sw.send("fetch", { method: "GET", mode: "cors", url: `${HOST}/groceries?_rsc=abc` });
    await settled();
    expect(answer).toBeUndefined();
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

  it("opens the saved copy after 3 seconds of silence, and keeps the late answer for next time", async () => {
    let late: (r: Response) => void = () => {};
    let slow = false;
    const sw = worker(() => (slow ? () => new Promise<Response>((done) => (late = done)) : page("old")));
    await sw.visit("/groceries").settled();
    slow = true;
    const visit = sw.visit("/groceries");
    let opened = false;
    void visit.answer!.then(() => (opened = true));
    await vi.advanceTimersByTimeAsync(2_900);
    expect(opened).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    expect(await (await visit.answer!).text()).toBe("old");
    late(new Response("new"));
    await visit.settled();
    expect(await sw.stored.get("/groceries")!.clone().text()).toBe("new");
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
