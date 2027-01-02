import { afterEach, describe, expect, it } from "vitest";
import { calcTargets, lowestCalories } from "@/lib/calc";
import { targetsOn } from "@/lib/checkin";
import { addDays } from "@/lib/dates";
import { applyLocalQuiz, rebuildUpcomingPlan } from "@/lib/demoPlan";
import { buildGroceryList, recipesToCheck } from "@/lib/groceries";
import { groceryItems, planNewRecipe } from "@/lib/kitchen";
import { normalizeCustomRecipes, normalizeRecipeDraft, parseRecipeText, type CustomRecipe } from "@/lib/logic/customRecipes";
import { isVagueFood } from "@/lib/logic/ingredientLine";
import { recipesForPlan } from "@/lib/logic/recipePlan";
import { foodAmount, storeAmount } from "@/lib/logic/storeFoods";
import { setCustomMeals } from "@/lib/plan";
import { recheckTargets, whyNewTargets } from "@/lib/recheck";
import { emptyState } from "@/lib/state";
import type { AppState, DailyLog, MealSlot, Targets } from "@/lib/types";
import { formatGroceryQty, lbToKg } from "@/lib/units";

const START = "2026-12-28";
const at = (day: number) => addDays(START, day - 1);
const ANSWERS = {
  units: "imperial" as const, sex: "female" as const, age: 35, heightCm: 165, startWeightKg: lbToKg(180), goalWeightKg: lbToKg(155),
  activityLevel: "light" as const, dietPreference: "everything" as const, mealsPerDay: 3 as const,
};
function person(extra: Partial<AppState> = {}, answers: Partial<typeof ANSWERS> = {}): AppState {
  const made = applyLocalQuiz(emptyState(), { ...ANSWERS, ...answers }, START);
  if (typeof made === "string") throw new Error(made);
  return { ...made, access: "paid", ...extra };
}
function recipe(n: number, slot: MealSlot = "dinner", foods = ["Halibut fillet"]): CustomRecipe {
  return normalizeCustomRecipes([{
    id: `cr-after-${String(n).padStart(4, "0")}`, title: `Mine ${n}`, slot, servings: 2, prepMinutes: 20, calories: 500, proteinG: 35, carbs: 40, fat: 18, fiber: 5, source: "manual", portionMultiplier: 1,
    ingredients: foods.map((name) => ({ name, qty: 2, unit: "count", aisle: "pantry_frozen" })), steps: ["Cook."], createdAt: `2026-12-0${n}T00:00:00Z`, updatedAt: `2026-12-0${n}T00:00:00Z`,
  }])[0];
}
const daysWith = (s: AppState, id: string) => s.plan.filter((d) => d.meals.some((m) => m.mealId === id)).map((d) => d.dayNumber);
afterEach(() => setCustomMeals([]));

describe("My Recipes in a mixed plan", () => {
  it.each([1, 2, 4, 6, 7])("one recipe is in this week when the plan is rebuilt on day %i", (day) => {
    const mine = recipe(1);
    setCustomMeals([mine]);
    const before = person({ customRecipes: [mine], recipePlanMode: "mix" });
    before.plan = person().plan;
    const after = rebuildUpcomingPlan(before, at(day), before.profile!) as AppState;
    const planned = daysWith(after, mine.id);
    expect(planned.filter((d) => d <= 7)).toHaveLength(1);
    expect(planned[0]).toBeGreaterThanOrEqual(day);
    for (const week of [1, 2, 3]) expect(planned.some((d) => d > week * 7 && d <= week * 7 + 7)).toBe(true);
    // Rebuilding again neither loses it nor doubles it.
    const again = rebuildUpcomingPlan(after, at(day), after.profile!) as AppState;
    expect(daysWith(again, mine.id).filter((d) => d <= 7)).toHaveLength(1);
  });
  it("plans a new recipe and shops for it as soon as it is saved, and leaves everything else alone", () => {
    const mine = recipe(1);
    const before = person({ customRecipes: [mine], recipePlanMode: "mix", groceryChecks: { "0:onion": true } });
    setCustomMeals([mine]);
    const { state: after, date } = planNewRecipe(before, mine.id, at(3))!;
    expect(date).toBe(at(4));
    expect(daysWith(after, mine.id)).toEqual([4, 11, 18, 25]);
    expect(after.groceryChecks).toEqual(before.groceryChecks);
    expect(groceryItems(after, 0, at(3)).some((i) => /halibut/i.test(i.name))).toBe(true);
    expect(after.plan.filter((d) => ![4, 11, 18, 25].includes(d.dayNumber))).toEqual(before.plan.filter((d) => ![4, 11, 18, 25].includes(d.dayNumber)));
  });
  it("stays out when plans don't use recipes, when a food is disliked, and when the week has its share", () => {
    const mine = [1, 2, 3, 4, 5].map((n) => recipe(n));
    setCustomMeals(mine);
    expect(planNewRecipe(person({ customRecipes: [mine[0]], recipePlanMode: "off" }), mine[0].id, START)).toBeNull();
    expect(planNewRecipe(person({ customRecipes: [mine[0]], recipePlanMode: "mix", foodDislikes: ["halibut"] }), mine[0].id, START)).toBeNull();
    let s = person({ customRecipes: mine, recipePlanMode: "mix" });
    for (const r of mine.slice(0, 4)) s = planNewRecipe(s, r.id, START)!.state;
    expect(planNewRecipe(s, mine[4].id, START)).toBeNull();
  });
});

describe("why a recipe is not planned", () => {
  it("a disliked food is not also an eating style problem", () => {
    const shrooms = recipe(1, "dinner", ["Mushrooms", "Rice"]);
    expect(recipesForPlan([shrooms], "everything", ["mushrooms"])).toEqual([]);
    expect(recipesForPlan([shrooms], "everything", [])).toHaveLength(1);
    expect(recipesForPlan([recipe(2, "dinner", ["Ground beef"])], "vegetarian", [])).toEqual([]);
  });
});

describe("grocery wording", () => {
  const sold = (name: string, qty: number, unit = "count") => {
    const food = foodAmount({ name, qty, unit, aisle: "pantry_frozen" });
    const amount = storeAmount(food);
    return formatGroceryQty(amount.qty, amount.unit, food.name);
  };
  it.each([
    ["Cheese", 1, "1 block"], ["Bread", 2, "1 loaf"], ["Bread", 30, "2 loaves"], ["Vanilla yogurt", 2, "2 cups"], ["Greek yogurt", 2, "1 tub (32 oz)"],
    ["Goat cheese", 1, "1 block"], ["Shredded cheese", 1, "1 bag"], ["Tofu", 2, "2 blocks (14 oz each)"], ["Basil", 1, "1 bunch"], ["Naan", 3, "1 pack"], ["Mango", 2, "2 mangos"],
  ] as const)("%s × %s is %s", (name, qty, expected) => expect(sold(name, qty)).toBe(expected));
  it("never leaves a number on its own", () => {
    for (const name of ["Greek yogurt (plain)", "Yogurt (5.3 oz)", "Milk", "Rice", "Flour", "Spinach", "Butter", "Pasta", "Crackers (whole grain)"]) expect(sold(name, 2), name).toMatch(/\d\S* \S+/);
  });
});

describe("ingredients without a real name", () => {
  it("knows them from real foods", () => {
    for (const name of ["Liquid", "liquid of choice", "Toppings", "dry ingredients", "Main ingredient"]) expect(isVagueFood(name), name).toBe(true);
    for (const name of ["Liquid egg whites", "Pie filling mix", "Cocoa powder", "Water", "Vegetables", "Liquid smoke"]) expect(isVagueFood(name), name).toBe(false);
  });
  it("an import keeps real names and turns the rest into a Check recipe note that stays with the recipe", () => {
    const draft = normalizeRecipeDraft({
      isRecipe: true, title: "Smoothie", slot: "breakfast", servings: 1, steps: ["Blend."], missingInfo: [],
      ingredients: [{ name: "Liquid", quantity: 2, unit: "cups", note: "milk or water" }, { name: "Almond milk", quantity: 1, unit: "cup" }],
      macrosPerServing: { calories: 300, protein_g: 20, carbs_g: 30, fat_g: 8 },
    }, { sourceType: "photo" });
    expect(draft.ingredients.map((i) => i.name)).toEqual(["Almond milk"]);
    expect(draft.missingInfo).toEqual(["Check recipe: it doesn't say which liquid (2 cups, milk or water)."]);
    expect(draft.steps).toEqual([draft.missingInfo[0], "Blend."]);
  });
  it("pasted text does the same", () => {
    const draft = parseRecipeText("Smoothie\nServes 1\nIngredients\n2 cups liquid\n1 banana\nSteps\nBlend.");
    expect(draft.ingredients.map((i) => i.name)).toEqual(["banana"]);
    expect(draft.steps[0]).toBe("Check recipe: it doesn't say which liquid (2 cups).");
  });
  it("a recipe saved before this is named on the groceries page instead of listed as Liquid", () => {
    const old = recipe(1, "dinner", ["Liquid", "Halibut fillet"]);
    const s = person({ customRecipes: [old], recipePlanMode: "mix" });
    setCustomMeals([old]);
    const { plan } = planNewRecipe(s, old.id, START)!.state;
    expect(buildGroceryList(plan, 0, {}, () => 1600).some((i) => /liquid$/i.test(i.name))).toBe(false);
    expect(recipesToCheck(plan, 0)).toEqual([{ id: old.id, title: "Mine 1", foods: ["liquid"] }]);
  });
});

describe("an account that still has its old calorie target", () => {
  const OLD = 1900;
  const old = (weighIns: Record<number, number>, answers: Partial<typeof ANSWERS> = {}): AppState => {
    const s = person({}, answers);
    return {
      ...s, targets: { ...s.targets!, calorieTarget: OLD },
      logs: Object.fromEntries(Object.entries(weighIns).map(([day, lb]) => [at(Number(day)), { date: at(Number(day)), weightKg: lbToKg(lb) }])) as Record<string, DailyLog>,
    };
  };
  it("keeps it until the 30 days are over", () => {
    const s = old({});
    for (const day of [2, 14, 15, 30]) expect(recheckTargets(s, at(day))).toBe(s);
    expect(targetsOn(s as AppState & { targets: Targets }, at(30)).calorieTarget).toBe(OLD);
  });
  it.each([
    ["no weigh-in", {}, {}],
    ["a healthy pace", { 1: 180, 10: 177, 20: 175, 29: 173 }, {}],
    ["little change and few check-ins", { 1: 180, 15: 180, 29: 180 }, {}],
    ["maintaining", { 1: 180, 29: 180 }, { goalWeightKg: lbToKg(180) }],
    ["gaining", { 1: 180, 29: 182 }, { goalWeightKg: lbToKg(195) }],
  ] as const)("moves to today's formula at day 31: %s", (_, weighIns, answers) => {
    const next = recheckTargets(old(weighIns, answers), at(31));
    expect(next.cycleNumber).toBe(2);
    expect(next.targets!.calorieTarget).toBe(calcTargets(next.profile!).calorieTarget);
    expect(next.settings.newTargets!.before.calorieTarget).toBe(OLD);
    expect(whyNewTargets(next.settings.newTargets!, "imperial")).not.toMatch(/stay close|a little/);
  });
  it("moves to today's formula on a plateau too, whichever side the old number was on", () => {
    for (const was of [1300, OLD]) {
      const s = old({ 1: 180, 15: 180, 29: 180 });
      s.targets!.calorieTarget = was;
      s.plan = s.plan.map((d) => ({ ...d, meals: d.meals.map((m) => ({ ...m, eaten: true })) }));
      for (const d of s.plan) s.logs[d.date] = { ...s.logs[d.date], date: d.date, stepsDone: true };
      const next = recheckTargets(s, at(31));
      expect(next.targets!.calorieTarget).toBeLessThanOrEqual(calcTargets(next.profile!).calorieTarget);
      expect(next.targets!.calorieTarget).toBeGreaterThanOrEqual(lowestCalories(next.profile!));
      expect(whyNewTargets(next.settings.newTargets!, "imperial")).not.toMatch(/small step/);
    }
  });
});
