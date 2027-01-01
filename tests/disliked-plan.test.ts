import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MEALS } from "@/lib/data/meals";
import { STAPLES } from "@/lib/data/staples";
import { applyLocalQuiz } from "@/lib/demoPlan";
import { dislikesOnPlate, hasSomethingToPlan, swapOutDisliked } from "@/lib/dislikedPlan";
import { customRecipesToMeals, type CustomRecipe } from "@/lib/logic/customRecipes";
import { dislikesIn, mealIsPlannable, nameDislikes } from "@/lib/logic/foodPrefs";
import { getMeal } from "@/lib/plan";
import { emptyState } from "@/lib/state";
import { isAppState } from "@/lib/storage/validate";
import type { AppState } from "@/lib/types";

const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const TODAY = "2027-01-05";
const start = (): AppState => {
  const made = applyLocalQuiz(emptyState(), {
    units: "imperial", sex: "female", age: 35, heightCm: 165, startWeightKg: 80, goalWeightKg: 70, activityLevel: "light", dietPreference: "everything", mealsPerDay: 3,
  } as never, "2027-01-01", false, "u");
  if (typeof made === "string") throw new Error(made);
  return made;
};
const everything = [...MEALS, ...STAPLES].map((m) => m.ingredients[0].name);
const stuckDays = (s: AppState) => s.plan.filter((d) => d.date >= TODAY && d.meals.some((m) => dislikesOnPlate(m, s.foodDislikes).length));

describe("a disliked food never stays in the plan quietly", () => {
  it("is swapped out of today and every day ahead when no new plan could be made", () => {
    const before = { ...start(), foodDislikes: ["chicken", "eggs", "dairy"] };
    expect(stuckDays(before).length).toBeGreaterThan(5);
    const after = swapOutDisliked(before, TODAY);
    expect(stuckDays(after)).toEqual([]);
    expect(isAppState(after)).toBe(true);
    after.plan.forEach((day, i) => {
      if (day.date < TODAY) return expect(day).toBe(before.plan[i]);
      expect(new Set(day.meals.map((m) => m.mealId)).size).toBe(day.meals.length);
      day.meals.forEach((m, n) => {
        // What was fine stays exactly as it was.
        if (!dislikesOnPlate(before.plan[i].meals[n], before.foodDislikes).length) expect(m).toEqual(before.plan[i].meals[n]);
      });
    });
    expect(swapOutDisliked(after, TODAY)).toBe(after);
  });

  it("leaves eaten meals and restaurant orders alone", () => {
    const s = { ...start(), foodDislikes: ["chicken", "eggs", "dairy", "beef", "fish_seafood"] };
    const plan = s.plan.map((d) => (d.date === TODAY ? { ...d, meals: d.meals.map((m, i) => ({ ...m, eaten: i === 0, fastFoodOrderId: i === 1 ? "f01" : undefined })) } : d));
    const day = swapOutDisliked({ ...s, plan }, TODAY).plan.find((d) => d.date === TODAY)!;
    const was = plan.find((d) => d.date === TODAY)!;
    expect(day.meals.slice(0, 2)).toEqual(was.meals.slice(0, 2));
  });

  it("is marked on every meal left when there is nothing to swap to", () => {
    const s = { ...start(), foodDislikes: everything };
    expect(hasSomethingToPlan(s)).toBe(false);
    expect(hasSomethingToPlan({ ...s, foodDislikes: ["chicken"] })).toBe(true);
    expect(swapOutDisliked(s, TODAY)).toBe(s);
    for (const day of s.plan.filter((d) => d.date >= TODAY)) for (const m of day.meals) expect(dislikesOnPlate(m, everything).length).toBeGreaterThan(0);
  });

  it("is wired to both ways a plan can fail, and to the screens", () => {
    const store = read("lib/store.tsx");
    const run = store.slice(store.indexOf("runFoodPrefPlanRef.current = async"), store.indexOf("resumeFoodPrefPlanRef.current = async"));
    expect(run.match(/swapOutDisliked\(/g)).toHaveLength(2);
    expect(read("components/screens/Today.tsx").match(/<DislikedMealNote/g)).toHaveLength(2);
    expect(read("components/meals/ThirtyDayPlan.tsx")).toContain("<DislikedMealNote");
    const note = read("components/meals/DislikeNotes.tsx");
    for (const text of ["(in your foods to avoid)", "Swap it out", "{NEEDS_LIKES}", "Edit my foods"]) expect(note).toContain(text);
  });
});

describe("own recipes with a disliked food", () => {
  const recipe = { id: "cr-11111111-1111-4111-8111-111111111111", title: "Creamy pasta", servings: 2, prepMinutes: 20, calories: 420, proteinG: 38, carbs: 30, fat: 12, fiber: 4, slot: "dinner", ingredients: [{ name: "Mushrooms", qty: 6, unit: "oz", aisle: "produce" }], steps: ["Cook."], source: "manual", createdAt: "2027-01-01T00:00:00Z" } as unknown as CustomRecipe;

  it("are kept out of the plan and name the food, until that dislike is gone", () => {
    const [meal] = customRecipesToMeals([recipe]);
    expect(mealIsPlannable(meal, ["Mushrooms", "eggs"])).toBe(false);
    expect(dislikesIn(meal, ["Mushrooms", "eggs"])).toEqual(["Mushrooms"]);
    expect(mealIsPlannable(meal, ["eggs"])).toBe(true);
  });

  it("read like a sentence", () => {
    expect(nameDislikes(["Mushrooms"])).toBe("mushrooms");
    expect(nameDislikes(["fish_seafood", "Dairy"])).toBe("fish & seafood and dairy");
    expect(nameDislikes(["eggs", "dairy", "nuts"])).toBe("eggs, dairy, and nuts");
  });

  it("show the note with one tap to remove the dislike", () => {
    expect(read("components/meals/MyRecipes.tsx")).toContain("<RecipeDislikeNote recipe={recipe} state={state} />");
    const note = read("components/meals/DislikeNotes.tsx");
    expect(note).toContain("Not planned, contains {nameDislikes(found)} (in your foods to avoid)");
    expect(note).toMatch(/saveFoodPrefs\(\(state\.foodDislikes \?\? \[\]\)\.filter\(\(d\) => !found\.includes\(d\)\)/);
    expect(getMeal("m01")).toBeTruthy();
  });
});
