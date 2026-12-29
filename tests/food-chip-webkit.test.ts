import { describe, expect, it } from "vitest";

const BASE = process.env.FOOD_CHIP_BASE_URL ?? "http://localhost:3000";

interface WebKitPage {
  goto: (url: string, options?: { waitUntil?: string }) => Promise<unknown>;
  evaluate: (fn: () => void) => Promise<unknown>;
  reload: (options?: { waitUntil?: string }) => Promise<unknown>;
  getByText: (text: string, options?: { exact?: boolean }) => { waitFor: () => Promise<void> };
  getByLabel: (text: string, options?: { exact?: boolean }) => { fill: (value: string) => Promise<void> };
  locator: (selector: string, options?: { hasText?: string | RegExp }) => {
    first: () => { tap: () => Promise<void> };
    filter: (options: { hasText: RegExp }) => { first: () => { tap: () => Promise<void>; getAttribute: (name: string) => Promise<string | null> } };
  };
}

async function serverReady(): Promise<boolean> {
  try {
    const res = await fetch(`${BASE}/onboarding`, { signal: AbortSignal.timeout(1500) });
    return res.ok;
  } catch {
    return false;
  }
}

describe("food chip WebKit touch taps", () => {
  it("selects a chip with tap() when the browser has touch", async () => {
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
      const context = await browser.newContext({ ...devices["iPhone 14"], hasTouch: true });
      const page = await context.newPage();
      await page.goto(`${BASE}/onboarding`, { waitUntil: "networkidle" });
      await page.evaluate(() => localStorage.clear());
      await page.reload({ waitUntil: "networkidle" });
      await page.getByText("Tell us your stats").waitFor();
      await page.locator("button", { hasText: "Female" }).first().tap();
      await page.getByLabel("Age", { exact: true }).fill("32");
      await page.getByLabel("Height", { exact: true }).fill("5");
      await page.getByLabel("Inches", { exact: true }).fill("6");
      await page.getByLabel("Current weight", { exact: true }).fill("160");
      await page.locator("button", { hasText: "Continue" }).first().tap();
      await page.getByText("What's your goal weight?").waitFor();
      await page.getByLabel("Goal weight", { exact: true }).fill("145");
      await page.locator("button", { hasText: "Continue" }).first().tap();
      await page.getByText("How active are you right now?").waitFor();
      await page.locator("button", { hasText: "Lightly active" }).first().tap();
      await page.locator("button", { hasText: "Continue" }).first().tap();
      await page.getByText("Do you have gym access?").waitFor();
      await page.locator("button", { hasText: "No gym" }).first().tap();
      await page.locator("button", { hasText: "Continue" }).first().tap();
      await page.getByText("Any food preferences?").waitFor();
      await page.locator("button", { hasText: "Standard" }).first().tap();
      await page.locator("button", { hasText: "Continue" }).first().tap();
      await page.getByText("How many meals a day?").waitFor();
      await page.locator("button", { hasText: "3 meals + snack" }).first().tap();
      await page.locator("button", { hasText: "Continue" }).first().tap();
      await page.getByText("Likes", { exact: true }).waitFor();

      const chip = page.locator("button.food-chip").filter({ hasText: /^Chicken$/ }).first();
      await chip.tap();
      await expect.poll(async () => chip.getAttribute("data-state")).toBe("selected");
    } finally {
      await browser.close();
    }
  }, 60_000);
});
