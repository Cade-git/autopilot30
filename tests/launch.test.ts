import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { CLICKWRAP_AGREEMENT, clickwrapReady, GET_STARTED_PATH, REFUND_PROMISE, SIGN_IN_PATH, SIGN_UP_PATH } from "@/lib/clickwrap";
import { ELIGIBILITY_NOTE } from "@/lib/config";

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

describe("clickwrap", () => {
  it("keeps the exact agreement and refund lines", () => {
    expect(CLICKWRAP_AGREEMENT).toBe(
      "I am at least 18 years old and agree to the Terms of Service and Privacy Policy, and understand EasyLean is general wellness guidance—not medical advice—and individual weight-loss results are not guaranteed.",
    );
    expect(REFUND_PROMISE).toBe("Cancel anytime online · Easy refunds (support@easylean.app)");
    expect(ELIGIBILITY_NOTE).toBe("For adults 18 and older");
  });

  it("blocks continue, sign-up, and checkout until the box is checked", () => {
    expect(clickwrapReady(false)).toBe(false);
    expect(clickwrapReady(true)).toBe(true);
  });

  it("puts the agreement on sign-up and checkout screens", () => {
    for (const file of [
      "components/legal/Clickwrap.tsx",
      "components/account/SignInForm.tsx",
      "components/account/ContinueToCheckout.tsx",
      "components/site/Ctas.tsx",
      "components/site/PublicPaywall.tsx",
    ]) {
      expect(read(file)).toMatch(/Clickwrap|CLICKWRAP_AGREEMENT/);
    }
    expect(read("components/legal/Clickwrap.tsx")).toContain("Terms of Service");
    expect(read("components/legal/Clickwrap.tsx")).toContain("Privacy Policy");
    expect(read("components/legal/Clickwrap.tsx")).toContain("min-h-11");
    expect(read("components/account/SignInForm.tsx")).toContain("min-h-11");
    expect(read("components/account/SignInForm.tsx")).toContain("whitespace-nowrap");
    expect(read("components/site/Close.tsx")).toContain("min-h-11");
    expect(read("components/account/SignInForm.tsx")).toContain('mode === "signup"');
    expect(read("components/site/Ctas.tsx")).toContain("disabled={busy || !ready}");
    expect(read("components/site/PublicPaywall.tsx")).toContain("Clickwrap");
    expect(read("components/site/PublicPaywall.tsx")).toContain("disabled={busy || !ready}");
  });

  it("keeps grocery week chips, price anchor, and closed-checkout notice usable on a phone", () => {
    expect(read("components/ui/SlidingPills.tsx")).toContain("shrink-0");
    expect(read("components/ui/SlidingPills.tsx")).toContain("overflow-x-auto");
    expect(read("app/groceries/page.tsx")).toContain("itemClassName");
    expect(read("components/site/Close.tsx")).toContain('id="price"');
    expect(read("components/site/Close.tsx")).toContain("scroll-mt-0");
    expect(read("components/site/Close.tsx")).toContain("safe-area-inset-top");
    expect(read("components/site/Ctas.tsx")).toContain("Checkout isn't open yet");
    expect(read("components/site/Ctas.tsx")).toContain("role=\"status\"");
    expect(read("components/site/Ctas.tsx")).not.toContain("toast(\"Checkout isn't open yet");
  });
});

describe("public launch routes", () => {
  it("opens /app on /today and keeps the PWA start on the app", async () => {
    const { default: AppEntryPage } = await import("@/app/app/page");
    expect(() => AppEntryPage()).toThrow("REDIRECT:/today");
    const manifest = JSON.parse(read("public/manifest.json")) as { start_url: string };
    expect(["/today", "/app"]).toContain(manifest.start_url.split("?")[0]);
  });

  it("sends /login on to /signin with the same query", async () => {
    const { default: LoginPage } = await import("@/app/login/page");
    await expect(LoginPage({ searchParams: Promise.resolve({ next: "yearly", mode: "signup" }) })).rejects.toThrow(
      "REDIRECT:/signin?next=yearly&mode=signup",
    );
    expect(SIGN_IN_PATH).toBe("/signin");
    expect(SIGN_UP_PATH).toBe("/signin?mode=signup");
  });

  it("keeps public marketing CTAs free of demo and view-plan buttons", () => {
    const landing = ["components/site/SiteNav.tsx", "components/site/Hero.tsx", "components/site/Ctas.tsx", "components/site/Close.tsx"]
      .map(read)
      .join("\n");
    expect(landing).not.toMatch(/View my plan/i);
    expect(landing).not.toMatch(/Try interactive demo/i);
    expect(landing).not.toMatch(/Try Demo/);
    expect(read("components/site/SiteNav.tsx")).toContain("Log in");
    expect(read("components/site/SiteNav.tsx")).toContain("Get Started");
    expect(read("components/site/SiteNav.tsx")).toContain("GET_STARTED_PATH");
    expect(read("components/site/SiteNav.tsx")).toContain("SIGN_IN_PATH");
    expect(read("components/site/Ctas.tsx")).toContain("Get Started");
    expect(read("components/site/Ctas.tsx")).toContain("GET_STARTED_PATH");
    expect(read("components/site/Ctas.tsx")).not.toContain("SIGN_UP_PATH");
    expect(read("components/site/Ctas.tsx")).not.toContain("/signin?mode=signup");
    expect(GET_STARTED_PATH).toBe("/onboarding");
    expect(read("components/site/Hero.tsx")).toContain("Skip the food tracking. Your meals are planned.");
    expect(read("components/site/Hero.tsx")).not.toMatch(/Founding 100/);
    expect(read("app/page.tsx")).toContain('params.film === "1"');
    expect(read("app/page.tsx")).toContain('redirect("/today?film=1")');
    expect(read("app/page.tsx")).not.toContain('redirect("/demo")');
    expect(read("lib/server/gates.ts")).toContain("DEMO_ACCESS_KEY");
    expect(read("lib/server/gates.ts")).toContain("FILM_ACCESS_KEY");
    expect(read("proxy.ts")).toContain("demoAccessKey");
    expect(read("proxy.ts")).toContain("filmAccessKey");
    expect(read("app/demo/page.tsx")).toContain("DemoQuiz");
    expect(read("app/demo/page.tsx")).not.toContain('redirect("/?demo=1")');
    expect(read("app/film/page.tsx")).toContain('redirect("/?film=1")');
    expect(read("components/site/Hero.tsx")).not.toContain("/demo");
    expect(read("components/site/Hero.tsx")).not.toContain("/film");
    expect(read("components/site/SiteNav.tsx")).not.toContain("/demo");
    expect(read("components/site/SiteNav.tsx")).not.toContain("/film");
  });

  it("shows the refund promise on the paywall, account, progress, and terms", () => {
    for (const file of ["components/site/Ctas.tsx", "components/site/Pricing.tsx", "components/site/PublicPaywall.tsx", "components/account/SubscriptionCard.tsx", "app/progress/page.tsx", "components/site/Close.tsx"]) {
      expect(read(file)).toContain("REFUND_PROMISE");
    }
  });
});
