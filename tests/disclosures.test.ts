import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PrivacyPage from "@/app/privacy/page";
import RefundsPage from "@/app/refunds/page";
import TermsPage from "@/app/terms/page";
import { Disclaimer } from "@/components/ui/Disclaimer";
import { ELIGIBILITY_NOTE } from "@/lib/config";
import { FAST_FOOD } from "@/lib/data/fastFood";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
const text = (node: React.ReactNode) =>
  renderToStaticMarkup(node).replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ");

beforeEach(() => {
  vi.stubEnv("BUSINESS_NAME", "EasyLean");
  vi.stubEnv("SUPPORT_EMAIL", "support@easylean.app");
  vi.stubEnv("REFUND_DAYS", "");
  vi.stubEnv("NEXT_PUBLIC_PAYWALL_ENABLED", "");
});
afterEach(() => vi.unstubAllEnvs());

describe("public disclosures", () => {
  it("states one age range everywhere, and that permission doesn't change it", () => {
    for (const page of [text(TermsPage()), text(PrivacyPage())]) expect(page).toContain("only for adults aged 18 to 80");
    expect(text(TermsPage())).toContain("permission from a parent, guardian or doctor doesn't change that");
    expect(text(Disclaimer())).toContain(ELIGIBILITY_NOTE);
    expect(text(Disclaimer())).toContain("not medical advice");
    expect(text(Disclaimer())).not.toContain("under 18");
  });

  it("shows the age range before the quiz and the sign-up form ask for anything", () => {
    const quiz = read("components/onboarding/Onboarding.tsx");
    expect(quiz.indexOf("{ELIGIBILITY_NOTE}")).toBeGreaterThan(-1);
    expect(quiz.indexOf("{ELIGIBILITY_NOTE}")).toBeLessThan(quiz.indexOf('label="Age"'));
    const form = read("components/account/SignInForm.tsx");
    expect(form.indexOf("{ELIGIBILITY_NOTE}")).toBeGreaterThan(-1);
    expect(form.indexOf("{ELIGIBILITY_NOTE}")).toBeLessThan(form.indexOf("Continue with Google</a>"));
  });

  it("keeps free accounts and paid subscriptions apart while the paywall is off", () => {
    const terms = text(TermsPage());
    expect(terms).toContain("Creating an account is free, and right now a free account includes the full app");
    expect(terms).toContain("Paid subscriptions aren't on sale right now");
    expect(terms).toContain("renews automatically");
    expect(text(RefundsPage())).toContain("free to use");
  });

  it("discloses the price and automatic renewal while the paywall is on", () => {
    vi.stubEnv("NEXT_PUBLIC_PAYWALL_ENABLED", "true");
    const terms = text(TermsPage());
    expect(terms).toContain("$39.99 a year or $12.99 a month");
    expect(terms).toContain("renews automatically at the same price until you cancel");
    expect(terms).not.toContain("aren't on sale");
    expect(text(PrivacyPage())).not.toContain("aren't on sale");
    expect(text(RefundsPage())).not.toContain("free to use");
  });

  it("names the operator only when a separate name is set", () => {
    expect(text(PrivacyPage())).not.toContain("EasyLean is run by EasyLean");
    vi.stubEnv("BUSINESS_NAME", "Example Co");
    expect(text(PrivacyPage())).toContain("EasyLean is run by Example Co");
  });

  it("explains each provider, retention and deletion", () => {
    const privacy = text(PrivacyPage());
    for (const name of ["Supabase", "Google Gemini", "Stripe", "Vercel", "Open Food Facts", "How long we keep it", "Deleting your data"]) expect(privacy).toContain(name);
  });

  it("makes no absolute logging or one-tap claims on the public pages", () => {
    const site = readdirSync(path.join(root, "components/site")).filter((f) => /\.tsx?$/.test(f)).map((f) => read(`components/site/${f}`)).join("\n");
    expect(site).not.toMatch(/zero food logging|skips the tracking|no logging after|1 tap|1\{"\\u00A0"\}tap/i);
    // DriveThru says "about 600 calories or less".
    expect(Math.max(...FAST_FOOD.map((f) => f.calories))).toBeLessThanOrEqual(600);
  });
});
