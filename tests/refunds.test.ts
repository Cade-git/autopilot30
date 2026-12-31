import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { SUPPORT_EMAIL } from "@/lib/config";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

describe("refunds and legal updates", () => {
  it("ships a /refunds page that never depends on a missing route", async () => {
    const { default: RefundsPage } = await import("@/app/refunds/page");
    const page = RefundsPage();
    expect(page).toBeTruthy();
    const src = read("app/refunds/page.tsx");
    expect(src).toContain("Cancel anytime");
    expect(src).not.toContain("1 tap");
    expect(src).toContain(SUPPORT_EMAIL);
    expect(src).toContain('href="/terms"');
    expect(src).toContain('href="/settings"');
    expect(src).toContain("EasyLean");
    expect(src).not.toContain("notFound");
  });

  it("links refunds from Settings and discloses Gemini plus Web Push on /privacy", () => {
    expect(read("app/settings/page.tsx")).toContain('href="/refunds"');
    expect(read("components/account/SubscriptionCard.tsx")).toContain('<Link href="/refunds" className={actionRow}>Request a refund');
    const privacy = read("app/privacy/privacy.md");
    expect(privacy).toContain("Google's Gemini API");
    expect(privacy).toContain("Please do not upload medical records, photos of people, or other private information");
    expect(privacy).toContain("push subscription endpoint");
  });

  it("attributes Open Food Facts results and never hotlinks OFF photos", () => {
    const search = read("components/meals/FoodSearch.tsx");
    expect(search).toContain('hit.source === "off"');
    expect(search).toContain("https://world.openfoodfacts.org");
    expect(search).toContain("ODbL");
    expect(search).not.toMatch(/openfoodfacts\.org\/images|image_url|imageUrl/);
  });
});
