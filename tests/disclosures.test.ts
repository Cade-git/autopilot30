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
    for (const page of [text(TermsPage()), text(PrivacyPage())]) expect(page).toContain("adults aged 18 or older");
    expect(text(TermsPage())).toContain("permission from a parent or guardian does not change this requirement");
    expect(ELIGIBILITY_NOTE).toBe("For adults 18 and older");
    expect(text(Disclaimer())).toContain(ELIGIBILITY_NOTE);
    expect(text(Disclaimer())).toContain("For adults 18 and older, and not for anyone already below a healthy weight for their height.");
    expect(text(Disclaimer())).toContain("not medical advice");
    expect(text(Disclaimer())).not.toContain("under 18");
    expect(text(Disclaimer())).not.toContain("older..");
    expect(text(Disclaimer())).not.toContain("older.,");
  });

  it("shows the age range before the quiz and the sign-up form ask for anything", () => {
    const quiz = read("components/onboarding/Onboarding.tsx");
    expect(quiz.indexOf("{ELIGIBILITY_NOTE}")).toBeGreaterThan(-1);
    expect(quiz.indexOf("{ELIGIBILITY_NOTE}")).toBeLessThan(quiz.indexOf('label="Age"'));
    const form = read("components/account/SignInForm.tsx");
    expect(form.indexOf("{ELIGIBILITY_NOTE}")).toBeGreaterThan(-1);
    expect(form.indexOf("{ELIGIBILITY_NOTE}")).toBeLessThan(form.indexOf("Continue with Google"));
    expect(quiz).toContain("We can&apos;t make a plan for anyone under 18.");
    expect(quiz).toContain("quizAgeError");
    expect(read("lib/logic/quizFieldErrors.ts")).toContain("Enter an age of 18 or older.");
    expect(quiz).toContain("DoctorCheckNote");
    expect(read("components/legal/DoctorCheckNote.tsx")).toContain(
      "If you are 65 or older or have a medical condition, check with your doctor before you start a new diet or exercise plan.",
    );
    expect(read("components/site/Close.tsx")).toContain(
      "Anyone under 18, or already below a healthy weight for their height (BMI under 18.5): it won't make a plan for them.",
    );
    expect(read("components/account/SignInForm.tsx")).toContain("{ELIGIBILITY_NOTE}.");
    expect(read("components/account/AgreeForm.tsx")).toContain("{ELIGIBILITY_NOTE}.");
    expect(read("components/onboarding/Onboarding.tsx")).toContain("{ELIGIBILITY_NOTE}.");
    expect(read("components/site/Ctas.tsx")).toContain("{ELIGIBILITY_NOTE}.");
    expect(read("components/site/Ctas.tsx")).not.toContain("{ELIGIBILITY_NOTE}</");
    expect(read("components/site/Ctas.tsx")).not.toContain("{ELIGIBILITY_NOTE}<");
    for (const match of read("components/site/Ctas.tsx").matchAll(/\{ELIGIBILITY_NOTE\}/g)) {
      expect(read("components/site/Ctas.tsx")[match.index! + "{ELIGIBILITY_NOTE}".length]).toBe(".");
    }
  });

  it("keeps free accounts and paid subscriptions apart while the paywall is off", () => {
    const terms = text(TermsPage());
    expect(terms).toContain("Creating an account is free, and as of the Effective Date a free account includes the full app");
    expect(terms).toContain("Paid subscriptions are not on sale as of the Effective Date");
    expect(terms).toContain("renew automatically");
    expect(text(RefundsPage())).toContain("free to use");
  });

  it("discloses the price and automatic renewal while the paywall is on", () => {
    vi.stubEnv("NEXT_PUBLIC_PAYWALL_ENABLED", "true");
    const terms = text(TermsPage());
    expect(terms).toContain("$39.99 per year or $12.99 per month");
    expect(terms).toContain("renew automatically");
    expect(text(RefundsPage())).not.toContain("free to use");
  });

  it("names the operator only when a separate name is set", () => {
    expect(text(PrivacyPage())).toContain("EasyLean, the operator of the EasyLean website and app");
    expect(text(PrivacyPage())).not.toContain("EasyLean is run by EasyLean");
  });

  it("explains each provider, retention and deletion", () => {
    const privacy = text(PrivacyPage());
    for (const name of ["Supabase", "Google Gemini", "Stripe", "Vercel", "Open Food Facts", "Data Retention", "Account deletion"]) expect(privacy).toContain(name);
  });

  it("makes no absolute logging or one-tap claims on the public pages", () => {
    const site = readdirSync(path.join(root, "components/site")).filter((f) => /\.tsx?$/.test(f)).map((f) => read(`components/site/${f}`)).join("\n");
    expect(site).not.toMatch(/zero food logging|skips the tracking|no logging after|1 tap|1\{"\\u00A0"\}tap/i);
    // DriveThru says "about 600 calories or less".
    expect(Math.max(...FAST_FOOD.map((f) => f.calories))).toBeLessThanOrEqual(600);
  });
});
