import { FINE_PRINT, SKIP_PROTECTED_PREVIEW, shouldSkipProtectedPreview } from "./env";
import { expect, test } from "./fixtures";

test.beforeEach(() => {
  test.skip(shouldSkipProtectedPreview(), SKIP_PROTECTED_PREVIEW);
});

test.describe("landing", () => {
  test("loads signed out with legal copy, quiz CTAs, and no page errors", async ({ page, watch }, testInfo) => {
    const response = await page.goto("/", { waitUntil: "domcontentloaded" });
    expect(response?.status(), "landing should return 200").toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    const finePrint = page.getByText(FINE_PRINT, { exact: true });
    await expect(finePrint.first()).toBeVisible();
    expect(await finePrint.count(), "FINE_PRINT should appear exactly 4 times").toBe(4);

    await expect(page.getByText(/underweight for their height/i).first()).toBeVisible();

    const ctas = page.getByRole("link", { name: "Get Started" });
    const count = await ctas.count();
    expect(count, "landing should show Get Started CTAs").toBeGreaterThan(0);
    for (let i = 0; i < count; i++) {
      const cta = ctas.nth(i);
      await expect(cta).toBeVisible();
      const href = await cta.getAttribute("href");
      expect(href, `Get Started CTA ${i} should open the quiz`).toMatch(/^\/onboarding\/?$/);
      const box = await cta.boundingBox();
      expect(box, `Get Started CTA ${i} should have a tap target`).toBeTruthy();
      expect(box!.height, `Get Started CTA ${i} height`).toBeGreaterThanOrEqual(44);
      expect(box!.width, `Get Started CTA ${i} width`).toBeGreaterThanOrEqual(44);
    }

    expect(watch.consoleErrors, `console errors: ${watch.consoleErrors.join(" | ")}`).toEqual([]);
    expect(watch.failedRequests, `failed same-origin requests: ${watch.failedRequests.join(" | ")}`).toEqual([]);
    expect(watch.mutatingRequests, `non-GET requests: ${watch.mutatingRequests.join(" | ")}`).toEqual([]);

    if (testInfo.project.name === "mobile") {
      await page.setViewportSize({ width: 320, height: 844 });
      const overflow = await page.evaluate(() => {
        const root = document.documentElement;
        return root.scrollWidth - root.clientWidth;
      });
      expect(overflow, "landing should not scroll horizontally at 320px").toBeLessThanOrEqual(1);
    }
  });
});
