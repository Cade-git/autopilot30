import http from "node:http";
import { chromium, type Browser } from "@playwright/test";
import { expect, test } from "./fixtures";
import { BYPASS_COOKIE_HEADER, BYPASS_HEADER, fetchTargetOrigin, installSmokeGuards } from "./guards";
import { scopedRequestForTest } from "./requestGuard";

const DUMMY_SECRET = "smoke-self-test-secret";

type Seen = { origin: string; bypass: string | null; cookieFlag: string | null };

function listen(server: http.Server): Promise<number> {
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") throw new Error("local server has no port");
      resolve(address.port);
    });
  });
}

async function withRedirectServers(run: (target: string, seen: Seen[]) => Promise<void>) {
  const seen: Seen[] = [];
  const recorder = http.createServer((req, res) => {
    seen.push({
      origin: "other",
      bypass: (req.headers[BYPASS_HEADER] as string | undefined) ?? null,
      cookieFlag: (req.headers[BYPASS_COOKIE_HEADER] as string | undefined) ?? null,
    });
    res.writeHead(200, { "content-type": "text/html" });
    res.end("<html><body>other origin</body></html>");
  });
  const otherPort = await listen(recorder);
  const target = http.createServer((req, res) => {
    seen.push({
      origin: "target",
      bypass: (req.headers[BYPASS_HEADER] as string | undefined) ?? null,
      cookieFlag: (req.headers[BYPASS_COOKIE_HEADER] as string | undefined) ?? null,
    });
    res.writeHead(302, { location: `http://127.0.0.1:${otherPort}/landed` });
    res.end();
  });
  const targetPort = await listen(target);
  try {
    await run(`http://127.0.0.1:${targetPort}`, seen);
  } finally {
    target.close();
    recorder.close();
  }
}

async function withPostServer(run: (origin: string, posts: string[]) => Promise<void>) {
  const posts: string[] = [];
  const server = http.createServer((req, res) => {
    if (req.method === "POST") posts.push(req.url ?? "");
    if (req.url === "/sw.js") {
      res.writeHead(200, { "content-type": "application/javascript" });
      res.end("self.addEventListener('install', (event) => { event.waitUntil(fetch('/from-sw', { method: 'POST', body: 'sw' })); });");
      return;
    }
    res.writeHead(200, { "content-type": "text/html" });
    res.end("<html><body>local</body></html>");
  });
  const port = await listen(server);
  try {
    await run(`http://127.0.0.1:${port}`, posts);
  } finally {
    server.close();
  }
}

test.describe("smoke self-tests", () => {
  test("page redirect to another origin does not carry the bypass header", async () => {
    await withRedirectServers(async (target, seen) => {
      const browser: Browser = await chromium.launch();
      const context = await browser.newContext();
      const page = await context.newPage();
      const attach = await installSmokeGuards(context, new URL(target).origin, DUMMY_SECRET, { blocked: [] });
      await attach(page);
      await page.goto(`${target}/start`);
      await browser.close();

      expect(seen.some((row) => row.origin === "target" && row.bypass === DUMMY_SECRET)).toBe(true);
      const leaked = seen.filter((row) => row.origin === "other" && (row.bypass || row.cookieFlag));
      expect(leaked, "cross-origin redirect must not receive the bypass header").toEqual([]);
    });
  });

  test("API redirect to another origin does not carry the bypass header", async ({ playwright }) => {
    await withRedirectServers(async (target, seen) => {
      const request = await playwright.request.newContext();
      await fetchTargetOrigin(request, `${target}/start`, new URL(target).origin, DUMMY_SECRET);
      await request.dispose();

      expect(seen.some((row) => row.origin === "target" && row.bypass === DUMMY_SECRET)).toBe(true);
      const leaked = seen.filter((row) => row.origin === "other" && (row.bypass || row.cookieFlag));
      expect(leaked, "cross-origin API redirect must not receive the bypass header").toEqual([]);
    });
  });

  test("POST from the page is aborted and never reaches the server", async () => {
    await withPostServer(async (origin, posts) => {
      const browser = await chromium.launch();
      const context = await browser.newContext({ serviceWorkers: "block" });
      const page = await context.newPage();
      const state = { blocked: [] as string[] };
      const attach = await installSmokeGuards(context, origin, undefined, state);
      await attach(page);
      await page.goto(`${origin}/`);
      const failure = await page.evaluate(async () => {
        try {
          await fetch("/write", { method: "POST", body: "nope" });
          return "sent";
        } catch (error) {
          return error instanceof Error ? error.message : String(error);
        }
      });
      await browser.close();

      expect(failure).toMatch(/abort|failed|network/i);
      expect(state.blocked.some((entry) => entry.startsWith("POST "))).toBe(true);
      expect(posts, "aborted page POST must not reach the server").toEqual([]);
    });
  });

  test("API POST is rejected and never reaches the server", async ({ playwright }) => {
    await withPostServer(async (origin, posts) => {
      const inner = await playwright.request.newContext();
      const blocked: string[] = [];
      const request = scopedRequestForTest(inner, origin, blocked);
      expect(() => request.post(`${origin}/write`, { data: "nope" })).toThrow(/Read-only smoke blocked POST/);
      await inner.dispose();

      expect(blocked.some((entry) => entry.startsWith("POST "))).toBe(true);
      expect(posts, "blocked API POST must not reach the server").toEqual([]);
    });
  });

  test("service workers are blocked so an SW POST cannot run", async () => {
    await withPostServer(async (origin, posts) => {
      const browser = await chromium.launch();
      const context = await browser.newContext({ serviceWorkers: "block" });
      const page = await context.newPage();
      await page.goto(`${origin}/`);
      await page.evaluate(async () => {
        if (!("serviceWorker" in navigator)) return;
        await navigator.serviceWorker.register("/sw.js").catch(() => null);
        await new Promise((resolve) => setTimeout(resolve, 500));
      });
      const workers = context.serviceWorkers().length;
      await browser.close();

      expect(workers, "smoke config blocks service workers").toBe(0);
      expect(posts, "blocked service worker must not POST").toEqual([]);
    });
  });
});
