import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { rebuildUpcomingPlan } from "@/lib/demoPlan";
import { createDemoState } from "@/lib/demoSeed";
import { keepLivedDays } from "@/lib/livedPlan";
import {
  INSTALL_DISMISS_KEY,
  installBannerCopy,
  isIosDevice,
  isStandaloneDisplay,
  readInstallDismissed,
  writeInstallDismissed,
} from "@/lib/pwa";
import { isTransientSyncFailure, SYNC_RETRY_MS } from "@/lib/syncRetry";
import { fromEntries, toEntries } from "@/lib/sync";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

function memoryStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (key: string) => data[key] ?? null,
    setItem: (key: string, value: string) => {
      data[key] = value;
    },
  };
}

describe("branded recovery screens", () => {
  it("ships EasyLean error, global-error, and not-found screens with recovery CTAs", () => {
    expect(existsSync(path.join(root, "app/error.tsx"))).toBe(true);
    expect(existsSync(path.join(root, "app/global-error.tsx"))).toBe(true);
    expect(existsSync(path.join(root, "app/not-found.tsx"))).toBe(true);
    expect(read("app/error.tsx")).toContain("Try again");
    expect(read("app/error.tsx")).toContain("RecoveryScreen");
    expect(read("app/global-error.tsx")).toContain("<html");
    expect(read("app/global-error.tsx")).toContain("Try again");
    expect(read("app/not-found.tsx")).toContain('primaryHref="/"');
    expect(read("components/layout/RecoveryScreen.tsx")).toContain("Back to Today");
    expect(read("components/layout/RecoveryScreen.tsx")).toContain("APP_NAME");
  });
});

describe("settings recalculation keeps lived days and logs", () => {
  it("keeps past weigh-ins, water, workouts, and eaten meals when the plan is rebuilt", () => {
    const today = "2027-01-07";
    const built = createDemoState(today);
    const pastDate = built.plan[0].date;
    built.logs[pastDate] = {
      ...built.logs[pastDate],
      date: pastDate,
      stepsDone: true,
      weightKg: 81.2,
      waterOz: 48,
      workout: true,
    };
    built.plan[0] = {
      ...built.plan[0],
      meals: built.plan[0].meals.map((meal) => ({ ...meal, eaten: true })),
    };
    const todayDay = built.plan.find((day) => day.date === today)!;
    built.plan = built.plan.map((day) =>
      day.date !== today
        ? day
        : { ...day, meals: day.meals.map((meal, i) => (i === 0 ? { ...meal, eaten: true } : meal)) },
    );
    const eatenToday = built.plan.find((day) => day.date === today)!.meals[0];

    const next = rebuildUpcomingPlan(built, today, { ...built.profile!, dietPreference: "vegetarian", mealsPerDay: 3 });
    expect(next).not.toBe("unhealthy");
    if (typeof next === "string") return;

    expect(next.logs[pastDate]).toMatchObject({ weightKg: 81.2, waterOz: 48, workout: true, stepsDone: true });
    expect(next.plan[0].meals.every((meal) => meal.eaten)).toBe(true);
    expect(next.plan[0].meals.map((meal) => meal.mealId)).toEqual(built.plan[0].meals.map((meal) => meal.mealId));
    expect(next.plan.find((day) => day.date === today)!.meals.find((meal) => meal.slot === eatenToday.slot)).toMatchObject({
      mealId: eatenToday.mealId,
      eaten: true,
    });
    expect(todayDay.meals.length).toBeGreaterThan(0);
  });

  it("shows Saved · Plan updated and syncs after settings changes", () => {
    const settings = read("app/settings/page.tsx");
    expect(settings).toContain('toast("Saved · Plan updated")');
    expect(read("lib/store.tsx")).toContain("keepLivedDays");
    expect(read("lib/store.tsx")).toContain("flushSync");
    expect(read("lib/store.tsx")).toContain("await syncNow(true)");
    expect(read("lib/store.tsx")).toContain("filming.current || isFilming(s) || isDemo(s) || s.access !== \"paid\"");
  });
});

describe("keepLivedDays", () => {
  it("replaces only upcoming uneaten meals", () => {
    const previous = [
      { dayNumber: 1, date: "2027-01-01", meals: [{ slot: "breakfast" as const, mealId: "old-b", originalMealId: "old-b", swapCount: 0, eaten: true }] },
      { dayNumber: 2, date: "2027-01-02", meals: [{ slot: "breakfast" as const, mealId: "old-today", originalMealId: "old-today", swapCount: 1, eaten: true }] },
      { dayNumber: 3, date: "2027-01-03", meals: [{ slot: "breakfast" as const, mealId: "old-future", originalMealId: "old-future", swapCount: 0, eaten: false }] },
    ];
    const rebuilt = [
      { dayNumber: 1, date: "2027-01-01", meals: [{ slot: "breakfast" as const, mealId: "new-b", originalMealId: "new-b", swapCount: 0, eaten: false }] },
      { dayNumber: 2, date: "2027-01-02", meals: [{ slot: "breakfast" as const, mealId: "new-today", originalMealId: "new-today", swapCount: 0, eaten: false }] },
      { dayNumber: 3, date: "2027-01-03", meals: [{ slot: "breakfast" as const, mealId: "new-future", originalMealId: "new-future", swapCount: 0, eaten: false }] },
    ];
    const kept = keepLivedDays(previous, rebuilt, "2027-01-02", { diet: "everything" });
    expect(kept[0].meals[0].mealId).toBe("old-b");
    expect(kept[1].meals[0]).toMatchObject({ mealId: "old-today", eaten: true });
    expect(kept[2].meals[0].mealId).toBe("new-future");
  });
});

describe("undo and sync resilience", () => {
  it("offers Undo after meal swaps, grocery resets, and a missed-day reset", () => {
    expect(read("components/meals/useMealSwap.ts")).toContain('actionLabel: "Undo"');
    expect(read("components/meals/SwapMealSheet.tsx")).toContain('actionLabel: "Undo"');
    expect(read("app/groceries/page.tsx")).toContain("Uncheck all");
    expect(read("app/groceries/page.tsx")).toContain("restoreGroceryChecks");
    expect(read("app/progress/page.tsx")).toContain("restoreLogs");
    expect(read("app/meals/page.tsx")).toContain("rememberDay");
    expect(read("components/meals/EatingOutRescue.tsx")).toContain('actionLabel: "Undo"');
    expect(read("lib/store.tsx")).toContain("restoreGroceryChecks");
  });

  it("treats later as a transient sync failure and retries without wiping state", () => {
    expect(isTransientSyncFailure("later")).toBe(true);
    expect(isTransientSyncFailure({ later: true, status: 429, retryAfter: "2" })).toBe(true);
    expect(isTransientSyncFailure("stop")).toBe(false);
    expect(SYNC_RETRY_MS).toBe(4000);
    const store = read("lib/store.tsx");
    expect(store).toContain("isTransientSyncFailure");
    expect(store).toContain('window.addEventListener("online"');
    expect(store).toContain("retryLater");
    expect(store).not.toContain("storage.clear();\n        return;");
  });

  it("round-trips logs through sync entries so a failed upload cannot invent empty history", () => {
    const demo = createDemoState("2027-01-07");
    const built = { ...demo, access: "paid" as const, planId: "plan-1", profile: { ...demo.profile!, id: "user-1" } };
    const entries = toEntries(built);
    const restored = fromEntries(entries, built);
    expect(restored.logs[built.plan[0].date]?.weightKg).toBe(built.logs[built.plan[0].date]?.weightKg);
    expect(Object.keys(restored.logs).length).toBe(Object.keys(built.logs).length);
  });
});

describe("iPhone PWA polish", () => {
  it("keeps apple-touch-icon, standalone manifest, cover viewport, and matching theme color", () => {
    const layout = read("app/layout.tsx");
    const manifest = JSON.parse(read("public/manifest.json")) as {
      display: string;
      theme_color: string;
      start_url: string;
      icons: { src: string; sizes: string }[];
    };
    expect(layout).toContain('apple: [{ url: "/apple-touch-icon.png"');
    expect(layout).toContain('viewportFit: "cover"');
    expect(layout).toContain('themeColor: "#F5F5F7"');
    expect(layout).toContain("appleWebApp");
    expect(manifest.display).toBe("standalone");
    expect(manifest.theme_color).toBe("#F5F5F7");
    expect(manifest.start_url).toBe("/today");
    expect(manifest.icons.some((icon) => icon.src === "/apple-touch-icon.png" && icon.sizes === "180x180")).toBe(true);
    expect(existsSync(path.join(root, "public/apple-touch-icon.png"))).toBe(true);
  });

  it("detects iOS home-screen mode and persists a dismissed install hint", () => {
    expect(isIosDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)", "iPhone", 5)).toBe(true);
    expect(isIosDevice("Mozilla/5.0 (Linux; Android 14)", "Linux armv8l", 5)).toBe(false);
    expect(isStandaloneDisplay(false, true)).toBe(true);
    expect(isStandaloneDisplay(true, false)).toBe(true);
    expect(installBannerCopy(true, "EasyLean")).toContain("Add to Home Screen");
    const storage = memoryStorage();
    expect(readInstallDismissed(storage)).toBe(false);
    writeInstallDismissed(storage);
    expect(storage.data[INSTALL_DISMISS_KEY]).toBe("1");
    expect(readInstallDismissed(storage)).toBe(true);
    expect(read("components/pwa/InstallBanner.tsx")).toContain("installBannerCopy");
    expect(read("app/today/page.tsx")).toContain("writeInstallDismissed");
    expect(read("components/layout/BottomNav.tsx")).toContain("Today");
    expect(read("components/layout/BottomNav.tsx")).toContain("Meals");
    expect(read("components/layout/BottomNav.tsx")).toContain("Groceries");
    expect(read("components/layout/BottomNav.tsx")).toContain("Progress");
  });
});

describe("grocery and progress empty states", () => {
  it("explains Day 1 progress before the first weigh-in and keeps 16px inputs", () => {
    expect(read("components/progress/WeightChart.tsx")).toContain("Your trend starts with a weigh-in");
    expect(read("components/progress/WeightChart.tsx")).toContain("/today#weigh-in");
    expect(read("app/groceries/page.tsx")).toContain("Uncheck all");
    expect(read("components/onboarding/NumberField.tsx")).toContain("text-base");
    expect(read("components/onboarding/NumberField.tsx")).not.toContain("scrollIntoView");
    expect(read("lib/calc.ts")).toContain("0.85 * referenceLb");
    expect(read("lib/flags.ts")).toContain('process.env.NEXT_PUBLIC_PAYWALL_ENABLED === "true"');
  });
});

describe("local preview still opens the four tabs", () => {
  it("lets filming through AppScreen without treating it as a real quiz, and still requires a real sign-in otherwise", () => {
    const screen = read("components/layout/AppScreen.tsx");
    expect(screen).toContain("filmingSessionActive");
    expect(screen).toContain("isFilming");
    expect(screen).toContain("localPreview");
    expect(screen).toContain("hasCompletedQuiz");
    expect(screen).toContain("/signin?next=");
    expect(screen).toContain("shouldShowFinishSetup");
    expect(screen).toContain("isDemo");
  });
});
