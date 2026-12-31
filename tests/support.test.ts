import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { APP_NAME, ELIGIBILITY_NOTE, SUPPORT_EMAIL } from "@/lib/config";
import { isSitePath } from "@/lib/idle";
import { proxy } from "@/proxy";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
const htmlOf = (node: React.ReactNode) => renderToStaticMarkup(node);
const textOf = (node: React.ReactNode) =>
  htmlOf(node).replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ");

describe("support page", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("renders the support email and the four legal links", async () => {
    const { default: SupportPage } = await import("@/app/support/page");
    const html = htmlOf(SupportPage());
    expect(html).toContain(`mailto:${SUPPORT_EMAIL}`);
    expect(html).toContain(`Email ${SUPPORT_EMAIL}`);
    expect(html).toContain('href="/refunds"');
    expect(html).toContain('href="/terms"');
    expect(html).toContain('href="/privacy"');
    expect(html).toContain('href="/consumer-health-data"');
    expect(read("app/support/page.tsx")).toContain("APP_NAME");
    expect(read("app/support/page.tsx")).toContain("SUPPORT_EMAIL");
    expect(read("app/support/page.tsx")).toContain("isPaywallEnabled()");
    expect(read("app/support/page.tsx")).not.toContain("notFound");
  });

  it("reuses the refunds cancel wording for the paywall flag", async () => {
    const { default: SupportPage } = await import("@/app/support/page");
    vi.stubEnv("NEXT_PUBLIC_PAYWALL_ENABLED", "");
    const off = textOf(SupportPage());
    expect(off).toContain(`${APP_NAME} is free to use, and paid subscriptions aren't on sale, so there is no subscription to cancel.`);
    expect(off).not.toContain("tap Cancel subscription, then confirm");
    vi.stubEnv("NEXT_PUBLIC_PAYWALL_ENABLED", "true");
    const on = textOf(SupportPage());
    expect(on).toContain(`Open ${APP_NAME} Settings or Account, tap Cancel subscription, then confirm.`);
    expect(on).toContain("A subscription bought in an app store is canceled in that store's subscription settings.");
    expect(on).not.toContain("there is no subscription to cancel");
  });

  it("answers the FAQ from existing copy only", async () => {
    const { default: SupportPage } = await import("@/app/support/page");
    const text = textOf(SupportPage());
    expect(text).toContain("We usually reply within a couple of days.");
    expect(text).toContain("You can delete your account at any time from Settings or from your Account page.");
    expect(text).toContain("The link opens /reset");
    expect(text).toContain("where you choose a new password.");
    expect(text).toContain("In Settings, open Food Preferences to change foods to avoid and liked foods. Open Plan & Targets to change your plan and targets.");
    expect(text).toContain(`${APP_NAME} provides general wellness information and estimates only. It is not medical advice, and results are not guaranteed.`);
    expect(text).toContain(ELIGIBILITY_NOTE);
    expect(text).toContain("adults aged 18 or older");
  });

  it("keeps /support public and linked from the legal lists", async () => {
    const res = await proxy(new NextRequest("https://real.example/support"));
    expect(res.headers.get("location")).toBeNull();
    expect(res.status).toBe(200);
    expect(isSitePath("/support")).toBe(true);
    expect(read("components/legal/LegalChrome.tsx")).toContain('href="/support"');
    expect(read("components/site/Close.tsx")).toContain('href="/support"');
    expect(read("app/settings/page.tsx")).toContain('href="/support"');
    expect(read("components/layout/BottomNav.tsx").match(/href: "\//g)).toHaveLength(4);
  });
});
