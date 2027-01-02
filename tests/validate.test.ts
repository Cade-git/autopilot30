import { describe, expect, it } from "vitest";
import { createDemoState, createFilmingState } from "@/lib/demoSeed";
import { hydrateState } from "@/lib/stateHydrate";
import { isAppState } from "@/lib/storage/validate";

const damaged = (change: (s: ReturnType<typeof createDemoState>) => unknown) => {
  const s = structuredClone(createDemoState("2027-01-07"));
  change(s);
  return isAppState(s);
};

describe("saved data", () => {
  it("accepts what the app writes", () => expect(damaged(() => {})).toBe(true));
  it("accepts the filming sample", () => expect(isAppState(createFilmingState("2027-01-12"))).toBe(true));
  it("accepts saved state from before favorites existed", () => {
    const s = structuredClone(createDemoState("2027-01-07")) as { favoriteMealIds?: string[] };
    delete s.favoriteMealIds;
    expect(isAppState(s)).toBe(true);
  });
  it("accepts saved state from before food likes and dislikes existed", () => {
    const s = structuredClone(createDemoState("2027-01-07")) as { foodDislikes?: string[]; foodLikes?: string[] };
    delete s.foodDislikes;
    delete s.foodLikes;
    expect(isAppState(s)).toBe(true);
  });
  it("still loads saved state from when reminders were kept in settings", () => {
    const old = structuredClone(createDemoState("2027-01-07"));
    Object.assign(old.settings, { installBannerDismissed: true, notifications: { morningPlan: { enabled: false, time: "07:30" } } });
    expect(isAppState(old)).toBe(true);
    const loaded = hydrateState(old);
    expect(isAppState(loaded)).toBe(true);
    expect(loaded.settings.installBannerDismissed).toBe(true);
    expect(loaded.plan).toEqual(old.plan);
    expect(loaded.logs).toEqual(old.logs);
  });
  it("rejects anything a screen would crash on", () => {
    const set = (path: string, value: unknown) => (s: object) => {
      const keys = path.split(".");
      const last = keys.pop()!;
      (keys.reduce((o, k) => (o as Record<string, object>)[k], s) as Record<string, unknown>)[last] = value;
    };
    const cases: [string, unknown][] = [
      ["version", 99], ["access", "admin"], ["plan", {}], ["plan.0", null], ["plan.0.meals", []], ["plan.0.date", "soon"],
      ["plan.0.meals.0.mealId", "x"], ["plan.0.meals.0.originalMealId", "x"], ["plan.0.meals.0.fastFoodOrderId", "x"],
      ["plan.0.meals.0.slot", "__proto__"], ["targets", null], ["targets.calorieTarget", "1e9"], ["profile.startDate", "2027-02-31"],
      ["logs", []], ["logs.2027-01-01", { stepsDone: true, weightKg: "80" }], ["adjustments", [null]], ["settings", null],
      ["targets.calorieTarget", 9e18], ["plan.0.meals.1.slot", "breakfast"], ["plan.29", undefined],
    ];
    for (const [path, value] of cases) expect([path, damaged(set(path, value))]).toEqual([path, false]);
  });
});
