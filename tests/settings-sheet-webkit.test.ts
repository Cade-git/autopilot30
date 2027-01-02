import { describe, expect, it } from "vitest";

// Needs a running app: FOOD_CHIP_BASE_URL=http://localhost:3000 npx vitest run webkit. Without it, these show as skipped.
const BASE = process.env.FOOD_CHIP_BASE_URL ?? process.env.WEIGH_IN_BASE_URL;
const FILM_KEY = process.env.FILM_ACCESS_KEY ?? "qa-film";

interface FieldSnap {
  top: number;
  bottom: number;
  dialogScroll: number;
  windowScroll: number;
  vv: number;
}

interface WebKitPage {
  goto: (url: string, options?: { waitUntil?: string }) => Promise<unknown>;
  evaluate: <T, A = undefined>(fn: (arg: A) => T, arg?: A) => Promise<T>;
  getByText: (text: string) => { tap: () => Promise<void> };
  getByLabel: (text: string, options?: { exact?: boolean }) => {
    waitFor: (options?: { timeout?: number }) => Promise<void>;
    tap: () => Promise<void>;
  };
  locator: (selector: string) => { tap: () => Promise<void> };
  waitForTimeout: (ms: number) => Promise<void>;
  setViewportSize: (size: { width: number; height: number }) => Promise<void>;
  url: () => string;
}

async function openPlanSheet(page: WebKitPage) {
  await page.goto(`${BASE}/film?k=${encodeURIComponent(FILM_KEY)}`, { waitUntil: "networkidle" });
  await page.goto(`${BASE}/settings`, { waitUntil: "networkidle" });
  expect(page.url()).toContain("/settings");
  await page.getByText("Plan & Targets").tap();
  await page.getByText("Current weight").tap();
  await page.getByLabel("Current weight", { exact: true }).waitFor({ timeout: 10_000 });
}

async function fieldSnap(page: WebKitPage, label: "Current weight" | "Goal weight"): Promise<FieldSnap> {
  return page.evaluate((wanted): FieldSnap => {
    const inputs = [...document.querySelectorAll("dialog input")] as HTMLInputElement[];
    const field = inputs.find((node) => node.labels?.[0]?.textContent === wanted) ?? inputs[wanted === "Goal weight" ? 1 : 0];
    const dialog = document.querySelector("dialog");
    return {
      top: field.getBoundingClientRect().top,
      bottom: field.getBoundingClientRect().bottom,
      dialogScroll: dialog?.scrollTop ?? 0,
      windowScroll: window.scrollY,
      vv: window.visualViewport?.height ?? window.innerHeight,
    };
  }, label);
}

async function simulateVisualViewport(page: WebKitPage, height: number) {
  await page.evaluate((nextHeight) => {
    const vv = window.visualViewport;
    if (!vv) return;
    Object.defineProperty(vv, "height", { configurable: true, get: () => nextHeight });
    vv.dispatchEvent(new Event("resize"));
    window.dispatchEvent(new Event("resize"));
  }, height);
}

interface Playwright {
  webkit: { launch: () => Promise<{ newContext: (options: object) => Promise<{ newPage: () => Promise<WebKitPage> }>; close: () => Promise<void> }> };
  devices: Record<string, object>;
}

describe.skipIf(!BASE)("Settings plan sheet WebKit keyboard", () => {
  for (const label of ["Current weight", "Goal weight"] as const) {
    for (const mode of ["viewport", "visualViewport"] as const) {
      it(`keeps ${label} fully visible when the keyboard is simulated by ${mode}`, async () => {
        const { webkit } = (await import("playwright")) as unknown as Playwright;

        const browser = await webkit.launch();
        try {
          const context = await browser.newContext({
            ignoreHTTPSErrors: true,
            viewport: { width: 390, height: 844 },
            hasTouch: true,
            isMobile: true,
          });
          const page = await context.newPage();
          await openPlanSheet(page);
          await page.getByLabel(label, { exact: true }).tap();
          await page.waitForTimeout(300);
          if (mode === "viewport") await page.setViewportSize({ width: 390, height: 508 });
          else await simulateVisualViewport(page, 508);
          await page.waitForTimeout(500);
          const snap = await fieldSnap(page, label);
          expect(snap.top).toBeGreaterThanOrEqual(0);
          expect(snap.bottom).toBeLessThanOrEqual(snap.vv + 1);
          expect(snap.top).toBeLessThan(snap.vv);
        } finally {
          await browser.close();
        }
      }, 60_000);
    }
  }

  it("restores Today scroll after the keyboard closes if the user has not scrolled", async () => {
    const { webkit } = (await import("playwright")) as unknown as Playwright;

    const browser = await webkit.launch();
    try {
      const context = await browser.newContext({
        ignoreHTTPSErrors: true,
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
      });
      const page = await context.newPage();
      await page.goto(`${BASE}/film?k=${encodeURIComponent(FILM_KEY)}`, { waitUntil: "networkidle" });
      await page.goto(`${BASE}/today`, { waitUntil: "networkidle" });
      expect(page.url()).toContain("/today");
      await page.evaluate(() => {
        const input = document.querySelector("#weigh-in input");
        if (!input) return;
        window.scrollBy(0, input.getBoundingClientRect().top - 567);
      });
      await page.waitForTimeout(200);
      const before = await page.evaluate(() => window.scrollY);
      await page.locator("#weigh-in input").tap();
      await page.setViewportSize({ width: 390, height: 508 });
      await page.waitForTimeout(500);
      const opened = await page.evaluate(() => window.scrollY);
      expect(opened).toBeGreaterThan(before);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.evaluate(() => {
        (document.activeElement as HTMLElement | null)?.blur();
      });
      await page.waitForTimeout(400);
      const restored = await page.evaluate(() => window.scrollY);
      expect(Math.abs(restored - before)).toBeLessThan(2);
    } finally {
      await browser.close();
    }
  }, 60_000);
});
