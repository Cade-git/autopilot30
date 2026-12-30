import http from "node:http";
import { chromium, type Browser } from "@playwright/test";
import { expect, test } from "./fixtures";
import { BYPASS_COOKIE_HEADER, BYPASS_HEADER, fetchTargetOrigin, installSmokeGuards } from "./guards";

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

  test("POST from the page is aborted and fails the read-only guard", async ({ page, readOnly }) => {
    test.fail(true, "a POST must fail the smoke suite");
    const server = http.createServer((_req, res) => {
      res.writeHead(200, { "content-type": "text/html" });
      res.end("<html><body>local</body></html>");
    });
    const port = await listen(server);
    try {
      await page.goto(`http://127.0.0.1:${port}/`);
      await page.evaluate(() => fetch("/write", { method: "POST", body: "nope" }).catch(() => null));
      expect(readOnly.blocked.some((entry) => entry.startsWith("POST "))).toBe(true);
    } finally {
      server.close();
    }
  });
});
