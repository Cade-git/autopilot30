import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isDemo, isFilming } from "@/lib/demo";
import { applyDemoQuiz, applyLocalQuiz, enterDemoApp } from "@/lib/demoPlan";
import { GET_STARTED_PATH } from "@/lib/clickwrap";
import { createFilmingState } from "@/lib/demoSeed";
import { bootDemoState, DEMO_STORAGE_KEY, demoEntryReset, demoPathOpen, demoQueryOpen } from "@/lib/demoSession";
import { filmingQueryOpen } from "@/lib/filming";
import { currentDayNumber } from "@/lib/plan";
import { emptyState } from "@/lib/state";
import { isAppState } from "@/lib/storage/validate";
import { inToCm, lbToKg } from "@/lib/units";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
const TODAY = "2027-01-12";

const ANSWERS = {
  units: "imperial" as const,
  sex: "female" as const,
  age: 35,
  heightCm: inToCm(65),
  startWeightKg: lbToKg(180),
  goalWeightKg: lbToKg(155),
  activityLevel: "light" as const,
  dietPreference: "everything" as const,
  mealsPerDay: 3 as const,
};

describe("hidden demo entry", () => {
  it("opens the quiz demo for /demo and demo=1, not filming", () => {
    expect(demoQueryOpen("?demo=1")).toBe(true);
    expect(demoQueryOpen("demo=1")).toBe(true);
    expect(demoQueryOpen("?film=1")).toBe(false);
    expect(demoPathOpen("/demo")).toBe(true);
    expect(demoPathOpen("/demo/plan")).toBe(true);
    expect(demoPathOpen("/demo/paywall")).toBe(true);
    expect(demoPathOpen("/today")).toBe(false);
    expect(demoEntryReset("/demo")).toBe(true);
    expect(demoEntryReset("/demo/plan")).toBe(false);
    expect(filmingQueryOpen("?demo=1")).toBe(false);
  });

  it("starts /demo on quiz question 1 with a fresh empty session", () => {
    const quiz = read("components/onboarding/Onboarding.tsx");
    const demoPage = read("app/demo/page.tsx");
    const demoQuiz = read("components/demo/DemoQuiz.tsx");
    expect(demoPage).toContain("DemoQuiz");
    expect(demoPage).toContain("reset");
    expect(demoPage).toContain("DemoQuickEntry");
    expect(read("components/demo/DemoQuickEntry.tsx")).toContain("Jump straight to Demo App →");
    expect(demoQuiz).toContain("resetDemoSession");
    expect(demoQuiz).toContain("<Onboarding demo");
    expect(quiz).toContain('Tell us your stats');
    expect(quiz).toContain("useState(1)");
    expect(read("lib/store.tsx")).toContain("bootDemoState(demoEntryReset())");
  });
});

describe("a demo in progress", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("comes back after a reload, and /demo itself starts over with nothing filled in", () => {
    const planned = applyDemoQuiz(emptyState(), ANSWERS, TODAY);
    if (typeof planned === "string") throw new Error(planned);
    const saved = new Map([[DEMO_STORAGE_KEY, JSON.stringify(planned)]]);
    vi.stubGlobal("window", {});
    vi.stubGlobal("localStorage", { getItem: (key: string) => saved.get(key) ?? null });
    expect(bootDemoState(false).profile?.id).toBe(planned.profile!.id);
    expect(bootDemoState(true)).toEqual(emptyState());
  });
});

describe("quiz-generated demo plan", () => {
  it("builds a personal Day-1 plan from quiz answers and keeps it after skipping the paywall", () => {
    const planned = applyDemoQuiz(emptyState(), ANSWERS, TODAY);
    expect(planned).not.toBe("unhealthy");
    if (typeof planned === "string") return;
    expect(isAppState(planned)).toBe(true);
    expect(isDemo(planned)).toBe(false);
    expect(isFilming(planned)).toBe(false);
    expect(planned.access).toBe("none");
    expect(planned.profile?.age).toBe(35);
    expect(planned.profile?.startWeightKg).toBe(lbToKg(180));
    expect(planned.profile?.goalWeightKg).toBe(lbToKg(155));
    expect(currentDayNumber(planned.profile!.startDate, TODAY)).toBe(1);
    expect(planned.plan).toHaveLength(30);
    expect(planned.favoriteMealIds).toEqual([]);

    const filming = createFilmingState(TODAY);
    const unlocked = enterDemoApp(planned);
    expect(unlocked.access).toBe("paid");
    expect(unlocked.profile).toEqual(planned.profile);
    expect(unlocked.targets).toEqual(planned.targets);
    expect(unlocked.plan).toEqual(planned.plan);
    expect(unlocked.plan).not.toEqual(filming.plan);
    expect(unlocked.favoriteMealIds).not.toEqual(["m01", "m07", "m21"]);
    expect(currentDayNumber(unlocked.profile!.startDate, TODAY)).toBe(1);
  });

  it("does not rebuild the quiz plan when entering the demo app", () => {
    expect(read("lib/store.tsx")).toContain("unlockDemoApp(s)");
    expect(read("components/demo/DemoPaywall.tsx")).toContain("enterDemoApp()");
    expect(read("components/demo/DemoPaywall.tsx")).toContain('router.push("/today")');
  });
});

describe("demo paywall skip", () => {
  it("shows the 1-tap skip only on the demo paywall", () => {
    const skip = "Skip paywall → Enter Demo App";
    expect(read("components/demo/DemoPaywall.tsx")).toContain(skip);
    expect(read("app/demo/paywall/page.tsx")).toContain("DemoPaywall");
    for (const file of [
      "components/site/Ctas.tsx",
      "components/site/Pricing.tsx",
      "components/site/Close.tsx",
      "app/page.tsx",
      "app/signin/page.tsx",
      "app/onboarding/page.tsx",
      "components/onboarding/Onboarding.tsx",
      "components/onboarding/PlanReveal.tsx",
    ]) {
      expect(read(file)).not.toContain(skip);
    }
    expect(read("app/onboarding/page.tsx")).not.toContain('redirect("/#price")');
    expect(read("components/site/Ctas.tsx")).toContain("Start Your Plan");
    expect(read("components/site/PublicPaywall.tsx")).not.toContain(skip);
    expect(read("app/paywall/page.tsx")).not.toContain(skip);
  });
});

describe("public Get Started funnel", () => {
  it("sends Get Started to quiz question 1, then Day-1 preview, then clickwrap paywall", () => {
    expect(GET_STARTED_PATH).toBe("/onboarding");
    expect(read("components/site/SiteNav.tsx")).toContain("href={GET_STARTED_PATH}");
    expect(read("components/site/SiteNav.tsx")).toContain("href={SIGN_IN_PATH}");
    expect(read("components/site/Ctas.tsx")).toContain("href={GET_STARTED_PATH}");
    expect(read("components/site/Ctas.tsx")).not.toContain("SIGN_UP_PATH");
    expect(read("components/onboarding/Onboarding.tsx")).toContain("See my plan");
    expect(read("components/onboarding/QuizStep.tsx")).toContain("continueLabel");
    expect(read("components/onboarding/Onboarding.tsx")).toContain('router.replace("/onboarding/plan")');
    expect(read("components/onboarding/PlanReveal.tsx")).toContain("Here's your first week");
    expect(read("components/onboarding/PlanReveal.tsx")).toContain('isPaywallEnabled() ? "/paywall"');
    expect(read("components/onboarding/PlanReveal.tsx")).toContain("SIGN_UP_PATH");
    expect(read("components/onboarding/PlanReveal.tsx")).toContain("Create Free Account");
    expect(read("components/site/PublicPaywall.tsx")).toContain("Clickwrap");
    expect(read("components/site/PublicPaywall.tsx")).toContain("Start Your Plan");
    expect(read("components/site/PublicPaywall.tsx")).toContain("/api/checkout");
    expect(read("app/paywall/page.tsx")).toContain("PublicPaywall");
    expect(read("app/onboarding/page.tsx")).not.toContain("checkAccess");
  });

  it("builds the public Day-1 preview from quiz answers without unlocking the app", () => {
    const planned = applyLocalQuiz(emptyState(), ANSWERS, TODAY);
    expect(planned).not.toBe("unhealthy");
    if (typeof planned === "string") return;
    expect(isAppState(planned)).toBe(true);
    expect(planned.access).toBe("none");
    expect(planned.profile?.age).toBe(35);
    expect(currentDayNumber(planned.profile!.startDate, TODAY)).toBe(1);
    expect(planned.plan[0].meals.length).toBeGreaterThan(0);
  });
});

describe("filming stays on /film", () => {
  it("still loads the instant Day-12 pre-populated state", () => {
    const filming = createFilmingState(TODAY);
    expect(isFilming(filming)).toBe(true);
    expect(filming.access).toBe("paid");
    expect(currentDayNumber(filming.profile!.startDate, TODAY)).toBe(12);
    expect(filming.favoriteMealIds).toEqual(["m01", "m07", "m21"]);
    expect(read("lib/store.tsx")).toContain("bootFilmingState");
    expect(filmingQueryOpen("?film=1")).toBe(true);
    expect(filmingQueryOpen("?film=0")).toBe(false);
    expect(read("app/film/page.tsx")).toContain('redirect("/?film=1")');
    expect(read("app/page.tsx")).toContain('redirect("/today?film=1")');
  });
});
