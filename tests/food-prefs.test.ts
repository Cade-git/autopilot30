import { describe, expect, it } from "vitest";
import { calcTargets } from "@/lib/calc";
import { MEALS } from "@/lib/data/meals";
import { mealAllowedByPrefs, mealLikeScore, mealMatchesDislike } from "@/lib/logic/foodPrefs";
import { findSwap, generatePlan, getMeal } from "@/lib/plan";
import { emptyState } from "@/lib/state";
import { isAppState } from "@/lib/storage/validate";
import { fromEntries, toEntries } from "@/lib/sync";
import { lbToKg } from "@/lib/units";

const PROFILE = { dietPreference: "standard" as const, mealsPerDay: 3 as const, startDate: "2027-01-01" };

describe("food dislikes", () => {
  it("matches category synonyms and custom exclusions", () => {
    expect(mealMatchesDislike(getMeal("m15"), "fish_seafood")).toBe(true);
    expect(mealMatchesDislike(getMeal("m08"), "fish_seafood")).toBe(true);
    expect(mealMatchesDislike(getMeal("m01"), "dairy")).toBe(true);
    expect(mealMatchesDislike(getMeal("m21"), "dairy")).toBe(true);
    expect(mealMatchesDislike(getMeal("m02"), "dairy")).toBe(true);
    expect(mealMatchesDislike(getMeal("m05"), "eggs")).toBe(true);
    expect(mealMatchesDislike(getMeal("m03"), "eggs")).toBe(true);
    expect(mealMatchesDislike(getMeal("m30"), "nuts")).toBe(true);
    expect(mealMatchesDislike(getMeal("m05"), "gluten")).toBe(true);
    expect(mealMatchesDislike(getMeal("m33"), "avocado")).toBe(true);
    expect(mealMatchesDislike(getMeal("m07"), "chicken")).toBe(true);
    expect(mealMatchesDislike(getMeal("m27"), "tofu_soy")).toBe(true);
    expect(mealMatchesDislike(getMeal("m19"), "pork")).toBe(false);
    expect(mealMatchesDislike(getMeal("m07"), "cilantro")).toBe(false);
    expect(mealMatchesDislike({ ...getMeal("m07"), name: "Cilantro chicken bowl" }, "cilantro")).toBe(true);
  });

  it("never recommends disliked meals in the 30-day plan or swaps", () => {
    const prefs = { foodDislikes: ["fish_seafood", "dairy"], foodLikes: [] as string[] };
    const plan = generatePlan(PROFILE, MEALS, [], prefs);
    for (const day of plan) {
      for (const planned of day.meals) {
        expect(mealAllowedByPrefs(getMeal(planned.mealId), prefs.foodDislikes)).toBe(true);
      }
      const swap = findSwap(day, "lunch", { dietPreference: "standard" }, MEALS, prefs);
      if (swap) expect(mealAllowedByPrefs(swap, prefs.foodDislikes)).toBe(true);
    }
  });

  it("falls back without crashing when every meal in a slot is excluded", () => {
    const allIds = MEALS.map((m) => m.id);
    const plan = generatePlan(PROFILE, MEALS, [], { foodDislikes: allIds });
    expect(plan).toHaveLength(30);
    expect(plan[0].meals.length).toBeGreaterThan(0);
  });
});

describe("food likes", () => {
  it("boosts liked meals in plan generation and swap ranking", () => {
    const likes = ["chicken"];
    const plain = generatePlan(PROFILE);
    const boosted = generatePlan(PROFILE, MEALS, [], { foodLikes: likes });
    const count = (plan: typeof plain) => plan.flatMap((d) => d.meals).filter((m) => mealLikeScore(getMeal(m.mealId), likes) > 0).length;
    expect(count(boosted)).toBeGreaterThan(count(plain));

    const [day] = generatePlan(PROFILE);
    const lunch = getMeal(day.meals.find((m) => m.slot === "lunch")!.mealId);
    const liked = MEALS.find((m) => m.id !== lunch.id && mealLikeScore(m, likes) > 0 && Math.abs(m.calories - lunch.calories) <= 75 && (m.slot === "lunch" || m.alsoFits?.includes("lunch")));
    if (liked) {
      const swap = findSwap(day, "lunch", { dietPreference: "standard" }, MEALS, { foodLikes: likes });
      expect(swap && mealLikeScore(swap, likes)).toBeGreaterThan(0);
    }
  });
});

describe("food preference persistence", () => {
  it("defaults to empty arrays and round-trips through sync entries", () => {
    expect(emptyState().foodDislikes).toEqual([]);
    expect(emptyState().foodLikes).toEqual([]);
    const state = { ...emptyState(), foodDislikes: ["dairy", "cilantro"], foodLikes: ["chicken"] };
    expect(isAppState(state)).toBe(true);
    const entries = toEntries({ ...state, access: "paid", planId: "plan-1", profile: null, targets: null });
    expect(entries.foodDislikes).toEqual(["dairy", "cilantro"]);
    const restored = fromEntries(entries, emptyState());
    expect(restored.foodDislikes).toEqual(["dairy", "cilantro"]);
    expect(restored.foodLikes).toEqual(["chicken"]);
  });
});

describe("settings plan recalculation", () => {
  it("uses the 0.85 g/lb protein floor and a custom daily step target", () => {
    const targets = calcTargets({
      sex: "female",
      age: 35,
      heightCm: 165,
      startWeightKg: lbToKg(170),
      goalWeightKg: lbToKg(160),
      activityLevel: "light",
      pace: "steady",
      dailyStepTarget: 9000,
    });
    expect(targets.proteinFloorG).toBe(135);
    expect(targets.stepTarget).toBe(9000);
  });
});
