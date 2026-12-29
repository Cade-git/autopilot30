import { describe, expect, it } from "vitest";

const BASE = process.env.FOOD_CHIP_BASE_URL ?? "http://localhost:3000";

interface WebKitLocator {
  tap: () => Promise<void>;
  fill: (value: string) => Promise<void>;
  waitFor: () => Promise<void>;
}

interface WeightTypeState {
  value: string | null;
  sameNode: boolean;
  sameId: boolean;
  stillInDom: boolean;
  dialogs: number;
  errors: (string | undefined)[];
  fontSize: string | null;
  h1: string | null;
}

interface WebKitPage {
  goto: (url: string, options?: { waitUntil?: string }) => Promise<unknown>;
  evaluate: <T>(fn: () => T) => Promise<T>;
  reload: (options?: { waitUntil?: string }) => Promise<unknown>;
  getByText: (text: string) => { waitFor: () => Promise<void> };
  getByLabel: (text: string, options?: { exact?: boolean }) => WebKitLocator;
  locator: (selector: string, options?: { hasText?: string | RegExp }) => { first: () => WebKitLocator };
  keyboard: { type: (text: string, options?: { delay?: number }) => Promise<void> };
  waitForTimeout: (ms: number) => Promise<void>;
}

async function serverReady(): Promise<boolean> {
  try {
    const res = await fetch(`${BASE}/onboarding`, { signal: AbortSignal.timeout(1500) });
    return res.ok;
  } catch {
    return false;
  }
}

describe("weight entry WebKit typing", () => {
  it("keeps the same weight input focused while typing 185 and opens no dialog", async () => {
    if (!(await serverReady())) return;

    let webkit: { launch: () => Promise<{ newContext: (options: object) => Promise<{ newPage: () => Promise<WebKitPage> }>; close: () => Promise<void> }> };
    let devices: Record<string, object>;
    try {
      ({ webkit, devices } = (await import("playwright")) as { webkit: typeof webkit; devices: typeof devices });
    } catch {
      return;
    }

    const browser = await webkit.launch();
    try {
      const context = await browser.newContext({
        ...devices["iPhone 13"],
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
      });
      const page = await context.newPage();
      await page.goto(`${BASE}/onboarding`, { waitUntil: "networkidle" });
      await page.evaluate(() => localStorage.clear());
      await page.reload({ waitUntil: "networkidle" });
      await page.getByText("Tell us your stats").waitFor();
      await page.locator("button", { hasText: "Female" }).first().tap();
      await page.getByLabel("Age", { exact: true }).fill("32");
      await page.getByLabel("Height", { exact: true }).fill("5");
      await page.getByLabel("Inches", { exact: true }).fill("6");

      const weight = page.getByLabel("Current weight", { exact: true });
      await weight.tap();
      const start = await page.evaluate(() => {
        const input = document.activeElement as HTMLInputElement | null;
        if (input) {
          input.dataset.weightField = "1";
          input.dataset.weightId = input.id;
        }
        return {
          id: input?.id ?? null,
          dialogs: document.querySelectorAll("dialog[open], [role='dialog']").length,
        };
      });
      expect(start.id).toBeTruthy();

      for (const digit of ["1", "8", "5"]) {
        await page.keyboard.type(digit, { delay: 40 });
        await page.waitForTimeout(120);
        const state = await page.evaluate((): WeightTypeState => {
          const marked = document.querySelector<HTMLInputElement>("[data-weight-field='1']");
          const active = document.activeElement as HTMLInputElement | null;
          return {
            value: marked?.value ?? null,
            sameNode: active === marked,
            sameId: !!marked && active?.id === marked.dataset.weightId,
            stillInDom: !!marked && document.contains(marked),
            dialogs: document.querySelectorAll("dialog[open], [role='dialog']").length,
            errors: [...document.querySelectorAll("[id$='-error']")].map((el) => el.textContent?.trim()).filter(Boolean),
            fontSize: active ? getComputedStyle(active).fontSize : null,
            h1: document.querySelector("h1")?.textContent ?? null,
          };
        });
        expect(state.sameNode).toBe(true);
        expect(state.sameId).toBe(true);
        expect(state.stillInDom).toBe(true);
        expect(state.dialogs).toBe(0);
        expect(state.errors).toEqual([]);
        expect(state.fontSize).toBe("16px");
        expect(state.h1).toBe("Tell us your stats");
      }

      const typed = await page.evaluate(() => document.querySelector<HTMLInputElement>("[data-weight-field='1']")?.value ?? null);
      expect(typed).toBe("185");
    } finally {
      await browser.close();
    }
  }, 60_000);
});
