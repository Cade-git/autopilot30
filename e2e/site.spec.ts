import { SKIP_PROTECTED_PREVIEW, shouldSkipProtectedPreview } from "./env";
import { expect, test } from "./fixtures";

test.beforeEach(() => {
  test.skip(shouldSkipProtectedPreview(), SKIP_PROTECTED_PREVIEW);
});

test.describe("public pages and assets", () => {
  for (const path of ["/privacy", "/terms", "/refunds", "/support"] as const) {
    test(`${path} returns 200 with a heading`, async ({ page }) => {
      const response = await page.goto(path, { waitUntil: "domcontentloaded" });
      if (path === "/refunds" && response?.status() === 404) {
        test.skip(true, "/refunds is not published on this deployment");
      }
      expect(response?.status(), `${path} should return 200`).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page).toHaveURL(new RegExp(`${path}/?$`));
    });
  }

  test("manifest.json is valid and sw.js is served", async ({ request }) => {
    const manifest = await request.get("/manifest.json");
    expect(manifest.status()).toBe(200);
    const body = (await manifest.json()) as { name?: unknown; icons?: unknown };
    expect(typeof body.name).toBe("string");
    expect(String(body.name).length).toBeGreaterThan(0);
    expect(Array.isArray(body.icons)).toBe(true);
    expect((body.icons as unknown[]).length).toBeGreaterThan(0);

    const sw = await request.get("/sw.js");
    expect(sw.status()).toBe(200);
  });

  test("meal photos return webp", async ({ request }) => {
    for (const path of ["/meals/el001.webp", "/meals/thumbs/el001.webp"]) {
      const res = await request.get(path);
      expect(res.status(), path).toBe(200);
      expect(res.headers()["content-type"] ?? "", path).toMatch(/image\/webp/i);
    }
  });

  test("/api/library returns the full meal library", async ({ request }) => {
    const res = await request.get("/api/library");
    expect(res.status()).toBe(200);
    const json = (await res.json()) as { meals?: unknown };
    expect(Array.isArray(json.meals)).toBe(true);
    const meals = json.meals as unknown[];
    expect(meals.length).toBeGreaterThanOrEqual(255);
    const ids = meals.map((meal) =>
      meal && typeof meal === "object" && "id" in meal ? (meal as { id: unknown }).id : undefined,
    );
    if (ids.every((id) => id !== undefined)) {
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  test("/api/version returns JSON and matches EXPECTED_SHA when set", async ({ request }) => {
    const res = await request.get("/api/version");
    expect(res.status()).toBe(200);
    const json = (await res.json()) as { buildId?: unknown };
    expect(typeof json.buildId).toBe("string");
    expect(String(json.buildId).length).toBeGreaterThan(0);
    const expected = process.env.EXPECTED_SHA?.trim();
    if (expected) expect(json.buildId).toBe(expected);
  });

  test("signed-out demo route shows Today meals when it is public", async ({ page, watch }) => {
    const response = await page.goto("/demo", { waitUntil: "domcontentloaded" });
    const path = new URL(page.url()).pathname;
    if (!response || path === "/" || path === "") {
      test.skip(true, "/demo exists but is gated; signed-out visitors are sent home, so the demo Today check is skipped.");
    }
    expect(response!.status()).toBeLessThan(500);

    const jump = page.getByRole("button", { name: /Jump straight to Demo App/ });
    if (await jump.isVisible().catch(() => false)) {
      await jump.click();
    } else if (path.startsWith("/demo")) {
      await page.goto("/today");
    }

    await expect(page.getByRole("region", { name: "Meals" })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(/Breakfast|Lunch|Dinner|Snack/).first()).toBeVisible();
    expect(watch.consoleErrors, `console errors: ${watch.consoleErrors.join(" | ")}`).toEqual([]);
    expect(watch.failedRequests, `failed same-origin requests: ${watch.failedRequests.join(" | ")}`).toEqual([]);
  });
});
