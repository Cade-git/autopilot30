import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { MEALS } from "@/lib/data/meals";
import { rebuildFuturePlan } from "@/lib/demoPlan";
import { applyLocalQuiz } from "@/lib/demoPlan";
import { mealAllowedByPrefs } from "@/lib/logic/foodPrefs";
import { findSwap, fitsSlot, generatePlan, getMeal, listSwapOptions } from "@/lib/plan";
import { emptyState } from "@/lib/state";
import { lbToKg } from "@/lib/units";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
const PROFILE = { dietPreference: "everything" as const, mealsPerDay: 3 as const, startDate: "2027-01-01" };
const FAVORITES = [MEALS.find((m) => m.slot === "breakfast")!.id, MEALS.find((m) => m.slot === "lunch" && m.protein === "chicken")!.id, MEALS.find((m) => m.slot === "dinner" && m.protein === "beef")!.id];

const DISLIKED = MEALS.filter((m) => m.protein === "seafood").slice(0, 2).map((m) => m.id);

const count = (plan: ReturnType<typeof generatePlan>, id: string) =>
  plan.flatMap((day) => day.meals).filter((meal) => meal.mealId === id).length;

describe("favorite meal weighting", () => {

  it("serves favorites clearly more often, and never more than twice a week", () => {
    const plain = generatePlan(PROFILE);
    const boosted = generatePlan(PROFILE, MEALS, FAVORITES);
    const total = (plan: typeof plain) => FAVORITES.reduce((sum, id) => sum + count(plan, id), 0);
    expect(total(boosted)).toBeGreaterThanOrEqual(total(plain) * 2);
    for (const id of FAVORITES) {
      expect(count(boosted, id), id).toBeGreaterThanOrEqual(4);
      for (let week = 0; week < 4; week++) expect(count(boosted.slice(week * 7, week * 7 + 7), id)).toBeLessThanOrEqual(2);
    }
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
    const prefs = { favoriteMealIds: DISLIKED, foodDislikes: ["dairy", "fish_seafood"], foodLikes: [] as string[] };
    const plan = generatePlan(PROFILE, MEALS, prefs.favoriteMealIds, prefs);
    for (const day of plan) {
      for (const planned of day.meals) {
        expect(mealAllowedByPrefs(getMeal(planned.mealId), prefs.foodDislikes)).toBe(true);
        expect(DISLIKED).not.toContain(planned.mealId);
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
      dietPreference: "everything",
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
    const options = listSwapOptions(day, "dinner", { dietPreference: "everything" }, MEALS, { favoriteMealIds: [favorite!.id] });
    expect(options[0]?.id).toBe(favorite!.id);
    expect(findSwap(day, "dinner", { dietPreference: "everything" }, MEALS, { favoriteMealIds: [favorite!.id] })?.id).toBe(favorite!.id);
    expect(read("components/meals/SwapMealSheet.tsx")).toContain("FavoriteBadge");
    expect(read("components/meals/FavoriteBadge.tsx")).toContain("Favorite");
    expect(read("components/meals/SwapMealSheet.tsx")).toContain("swapGroups");
  });
});
