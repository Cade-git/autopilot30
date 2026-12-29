import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MEALS } from "@/lib/data/meals";
import { rebuildFuturePlan } from "@/lib/demoPlan";
import { applyLocalQuiz } from "@/lib/demoPlan";
import { mealAllowedByPrefs } from "@/lib/logic/foodPrefs";
import { expandWeightedPool, FAVORITE_MEAL_WEIGHT, findSwap, fitsSlot, generatePlan, getMeal, listSwapOptions } from "@/lib/plan";
import { emptyState } from "@/lib/state";
import { lbToKg } from "@/lib/units";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
const PROFILE = { dietPreference: "standard" as const, mealsPerDay: 3 as const, startDate: "2027-01-01" };
const FAVORITES = ["m01", "m07", "m21"];

const count = (plan: ReturnType<typeof generatePlan>, id: string) =>
  plan.flatMap((day) => day.meals).filter((meal) => meal.mealId === id).length;

describe("favorite meal weighting", () => {
  it("puts 4 tickets on each favorite in the slot candidate pool", () => {
    const breakfasts = MEALS.filter((meal) => fitsSlot(meal, "breakfast"));
    const expanded = expandWeightedPool(breakfasts, new Set(["m01"]));
    expect(expanded.filter((meal) => meal.id === "m01")).toHaveLength(FAVORITE_MEAL_WEIGHT);
    expect(FAVORITE_MEAL_WEIGHT).toBeGreaterThanOrEqual(3);
    expect(FAVORITE_MEAL_WEIGHT).toBeLessThanOrEqual(4);
  });

  it("makes favorited meals appear about 3×–4× more often across the 30-day plan", () => {
    const plain = generatePlan(PROFILE);
    const boosted = generatePlan(PROFILE, MEALS, FAVORITES);
    for (const id of FAVORITES) {
      const before = count(plain, id);
      const after = count(boosted, id);
      expect(after).toBeGreaterThan(before);
      if (before > 0) expect(after / before).toBeGreaterThanOrEqual(2.5);
      expect(after).toBeGreaterThanOrEqual(5);
    }
    const favoriteSlots = boosted.flatMap((day) => day.meals).filter((meal) => FAVORITES.includes(meal.mealId)).length;
    const plainSlots = plain.flatMap((day) => day.meals).filter((meal) => FAVORITES.includes(meal.mealId)).length;
    expect(favoriteSlots).toBeGreaterThan(plainSlots * 2);
  });

  it("never repeats the same meal on consecutive days when alternatives exist", () => {
    const boosted = generatePlan(PROFILE, MEALS, FAVORITES);
    boosted.forEach((day, i) => {
      const ids = day.meals.map((meal) => meal.mealId);
      expect(new Set(ids).size).toBe(ids.length);
      if (i === 0) return;
      day.meals.forEach((planned, slot) => {
        const poolSize = MEALS.filter((meal) => fitsSlot(meal, planned.slot)).length;
        if (poolSize >= 2) expect(boosted[i - 1].meals[slot].mealId).not.toBe(planned.mealId);
      });
    });
  });

  it("still excludes disliked meals even when they are favorited", () => {
    const prefs = { favoriteMealIds: ["m01", "m15"], foodDislikes: ["dairy", "fish_seafood"], foodLikes: [] as string[] };
    const plan = generatePlan(PROFILE, MEALS, prefs.favoriteMealIds, prefs);
    for (const day of plan) {
      for (const planned of day.meals) {
        expect(mealAllowedByPrefs(getMeal(planned.mealId), prefs.foodDislikes)).toBe(true);
        expect(planned.mealId).not.toBe("m01");
        expect(planned.mealId).not.toBe("m15");
      }
    }
  });
});

describe("immediate future-day reweighting", () => {
  it("rebuilds tomorrow onward and leaves today intact", () => {
    const built = applyLocalQuiz(emptyState(), {
      units: "imperial",
      sex: "female",
      age: 35,
      heightCm: 165,
      startWeightKg: lbToKg(180),
      goalWeightKg: lbToKg(155),
      activityLevel: "light",
      dietPreference: "standard",
      mealsPerDay: 3,
    }, "2027-01-12");
    expect(built).not.toBe("unhealthy");
    if (typeof built === "string") return;
    const today = "2027-01-12";
    const todayMeals = built.plan.find((day) => day.date === today)!.meals.map((meal) => meal.mealId);
    const next = rebuildFuturePlan({ ...built, favoriteMealIds: FAVORITES }, today, { favoriteMealIds: FAVORITES });
    expect(next.plan.find((day) => day.date === today)!.meals.map((meal) => meal.mealId)).toEqual(todayMeals);
    const futureFavoriteCount = next.plan.filter((day) => day.date > today).flatMap((day) => day.meals).filter((meal) => FAVORITES.includes(meal.mealId)).length;
    const beforeFuture = built.plan.filter((day) => day.date > today).flatMap((day) => day.meals).filter((meal) => FAVORITES.includes(meal.mealId)).length;
    expect(futureFavoriteCount).toBeGreaterThan(beforeFuture);
    expect(read("lib/store.tsx")).toContain("rebuildFuturePlan");
    expect(read("lib/store.tsx")).toContain("toggleFavoriteMeal");
  });
});

describe("swap meal favorite sorting", () => {
  it("ranks favorited swaps first and the UI shows a Favorite badge", () => {
    const [day] = generatePlan(PROFILE);
    const dinner = getMeal(day.meals.find((meal) => meal.slot === "dinner")!.mealId);
    const favorite = MEALS.find((meal) => meal.id !== dinner.id && fitsSlot(meal, "dinner") && Math.abs(meal.calories - dinner.calories) <= 75 && !day.meals.some((planned) => planned.mealId === meal.id));
    expect(favorite).toBeDefined();
    const options = listSwapOptions(day, "dinner", { dietPreference: "standard" }, MEALS, { favoriteMealIds: [favorite!.id] });
    expect(options[0]?.id).toBe(favorite!.id);
    expect(findSwap(day, "dinner", { dietPreference: "standard" }, MEALS, { favoriteMealIds: [favorite!.id] })?.id).toBe(favorite!.id);
    expect(read("components/meals/SwapMealSheet.tsx")).toContain("FavoriteBadge");
    expect(read("components/meals/FavoriteBadge.tsx")).toContain("Favorite");
    expect(read("components/meals/SwapMealSheet.tsx")).toContain("listSwapOptions");
  });
});
