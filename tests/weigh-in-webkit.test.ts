import { describe, expect, it } from "vitest";

// Needs a running app: FOOD_CHIP_BASE_URL=http://localhost:3000 npx vitest run webkit. Without it, these show as skipped.
const BASE = process.env.FOOD_CHIP_BASE_URL ?? process.env.WEIGH_IN_BASE_URL;
const FILM_KEY = process.env.FILM_ACCESS_KEY ?? "qa-film";

interface Snap {
  fieldTop: number;
  fieldBottom: number;
  saveBottom: number;
  scrollY: number;
  vv: number;
  keyboardOpen: string | null;
}

interface WebKitPage {
  goto: (url: string, options?: { waitUntil?: string }) => Promise<unknown>;
  evaluate: <T>(fn: () => T) => Promise<T>;
  locator: (selector: string) => { waitFor: (options?: { timeout?: number }) => Promise<void>; tap: () => Promise<void> };
  waitForTimeout: (ms: number) => Promise<void>;
  setViewportSize: (size: { width: number; height: number }) => Promise<void>;
  url: () => string;
}

interface Playwright {
  webkit: { launch: () => Promise<{ newContext: (options: object) => Promise<{ newPage: () => Promise<WebKitPage> }>; close: () => Promise<void> }> };
  devices: Record<string, object>;
}

describe.skipIf(!BASE)("Today weigh-in WebKit focus", () => {
  it("does not jump the weigh-in field down when it is tapped at top ~567", async () => {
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

      const field = page.locator("#weigh-in input");
      await field.waitFor({ timeout: 10_000 });
      await page.evaluate(() => {
        const input = document.querySelector("#weigh-in input");
        if (!input) return;
        window.scrollBy(0, input.getBoundingClientRect().top - 567);
      });
      await page.waitForTimeout(200);

      const before = await page.evaluate((): Snap => {
        const input = document.querySelector("#weigh-in input")!;
        const save = document.querySelector("#weigh-in [data-keyboard-action]")!;
        return {
          fieldTop: input.getBoundingClientRect().top,
          fieldBottom: input.getBoundingClientRect().bottom,
          saveBottom: save.getBoundingClientRect().bottom,
          scrollY: window.scrollY,
          vv: window.visualViewport?.height ?? window.innerHeight,
          keyboardOpen: document.documentElement.dataset.keyboardOpen ?? null,
        };
      });
      expect(Math.abs(before.fieldTop - 567)).toBeLessThan(8);

      await field.tap();
      await page.waitForTimeout(400);
      const after = await page.evaluate((): Snap => {
        const input = document.querySelector("#weigh-in input")!;
        const save = document.querySelector("#weigh-in [data-keyboard-action]")!;
        return {
          fieldTop: input.getBoundingClientRect().top,
          fieldBottom: input.getBoundingClientRect().bottom,
          saveBottom: save.getBoundingClientRect().bottom,
          scrollY: window.scrollY,
          vv: window.visualViewport?.height ?? window.innerHeight,
          keyboardOpen: document.documentElement.dataset.keyboardOpen ?? null,
        };
      });
      expect(after.fieldTop).toBeLessThanOrEqual(before.fieldTop + 1);
      expect(after.scrollY).toBeGreaterThanOrEqual(before.scrollY - 1);

      await page.setViewportSize({ width: 390, height: 508 });
      await page.waitForTimeout(450);
      const keyboard = await page.evaluate((): Snap => {
        const input = document.querySelector("#weigh-in input")!;
        const save = document.querySelector("#weigh-in [data-keyboard-action]")!;
        return {
          fieldTop: input.getBoundingClientRect().top,
          fieldBottom: input.getBoundingClientRect().bottom,
          saveBottom: save.getBoundingClientRect().bottom,
          scrollY: window.scrollY,
          vv: window.visualViewport?.height ?? window.innerHeight,
          keyboardOpen: document.documentElement.dataset.keyboardOpen ?? null,
        };
      });
      expect(keyboard.fieldBottom).toBeLessThanOrEqual(keyboard.vv);
      expect(keyboard.saveBottom).toBeLessThanOrEqual(keyboard.vv);
    } finally {
      await browser.close();
    }
  }, 60_000);
});
