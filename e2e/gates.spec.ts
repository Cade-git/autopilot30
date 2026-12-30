import { SKIP_PROTECTED_PREVIEW, shouldSkipProtectedPreview } from "./env";
import { expect, test } from "./fixtures";

test.beforeEach(() => {
  test.skip(shouldSkipProtectedPreview(), SKIP_PROTECTED_PREVIEW);
});

test.describe("signed-out gates", () => {
  for (const path of ["/today", "/meals"] as const) {
    test(`${path} redirects signed-out visitors instead of returning 500`, async ({ request, page }) => {
      const raw = await request.get(path, { maxRedirects: 0 });
      expect(raw.status(), `${path} must not 500`).not.toBe(500);
      expect(raw.status(), `${path} should redirect signed-out visitors`).toBeGreaterThanOrEqual(300);
      expect(raw.status(), `${path} should redirect signed-out visitors`).toBeLessThan(400);

      const response = await page.goto(path, { waitUntil: "domcontentloaded" });
      expect(response?.status(), `${path} follow-through must not 500`).not.toBe(500);
      await expect(page).toHaveURL(/\/signin/);
    });
  }

  test("cron notifications without auth returns 401, never 200", async ({ request }) => {
    const res = await request.get("/api/cron/notifications");
    expect(res.status()).not.toBe(200);
    expect(res.status()).toBe(401);
  });
});
