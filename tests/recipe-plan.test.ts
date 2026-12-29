import { describe, expect, it } from "vitest";
import { calcTargets } from "@/lib/calc";
import { replaceMeal } from "@/lib/composePlan";
import { addDays } from "@/lib/dates";
import { applyLocalQuiz, buildPersonalizedPlan, rebuildUpcomingPlan, recipePlanOf } from "@/lib/demoPlan";
import { isCustomRecipeId, normalizeCustomRecipes, SLOT_SHARE, type CustomRecipe } from "@/lib/logic/customRecipes";
import { fitRecipes, livedRecipes, placeRecipes, readRecipePlan, recipeGapText, recipePlanMode, recipesForPlan, type RecipePlanMode } from "@/lib/logic/recipePlan";
import { getMeal, setCustomMeals } from "@/lib/plan";
import { dayPortions } from "@/lib/portions";
import { emptyState } from "@/lib/state";
import { hydrateState } from "@/lib/stateHydrate";
import { isAppState } from "@/lib/storage/validate";
import type { AppState, DailyPlan, MealSlot, UserProfile } from "@/lib/types";

const TODAY = "2026-12-28";
const PROFILE: UserProfile = {
  id: "u", sex: "female", age: 45, heightCm: 165, startWeightKg: 84, goalWeightKg: 72, activityLevel: "light", pace: "steady",
  mealsPerDay: 3, dietPreference: "everything", dailyStepTarget: 7000, startDate: TODAY, createdAt: `${TODAY}T00:00:00Z`, units: "imperial",
} as UserProfile;
const TARGETS = calcTargets(PROFILE);

let made = 0;
function recipe(slot: MealSlot, extra: Partial<CustomRecipe> = {}): CustomRecipe {
  const n = String(++made).padStart(8, "0");
  return normalizeCustomRecipes([{
    id: `cr-${n}`, title: `Recipe ${made}`, slot, servings: 4, prepMinutes: 20, calories: 480, proteinG: 36, carbs: 40, fat: 15, fiber: 6,
    ingredients: [{ name: "rice", qty: 2, unit: "cup", aisle: "pantry_frozen" }], steps: ["Cook it."], source: "website", portionMultiplier: 1,
    createdAt: `2026-12-01T00:00:0${made % 10}.${n.slice(-3)}Z`, updatedAt: "2026-12-01T00:00:00Z", ...extra,
  }])[0];
}
const some = (slot: MealSlot, count: number, extra: Partial<CustomRecipe> = {}) => Array.from({ length: count }, () => recipe(slot, extra));
const build = (customRecipes: CustomRecipe[], mode: RecipePlanMode, extra: object = {}, profile = PROFILE) =>
  buildPersonalizedPlan(profile, { customRecipes, recipePlan: { mode, ...extra } }).plan;
const inWeek = (plan: DailyPlan[], week: number, slot?: MealSlot) =>
  plan.filter((d) => Math.floor((d.dayNumber - 1) / 7) === week).flatMap((d) => d.meals.filter((m) => !slot || m.slot === slot).map((m) => m.mealId));
const own = (ids: string[]) => ids.filter(isCustomRecipeId);
const times = (ids: string[], id: string) => ids.filter((x) => x === id).length;

describe("planning from My Recipes", () => {
  it("starts to mix at five recipes, and otherwise does what was chosen", () => {
    expect([recipePlanMode(null, 4), recipePlanMode(undefined, 5), recipePlanMode("off", 20), recipePlanMode("only", 1)]).toEqual(["off", "mix", "off", "only"]);
  });
  it("Off uses none, and gives the same plan as having no recipes", () => {
    expect(build(some("dinner", 8), "off")).toEqual(build([], "off"));
  });
  it("Only with 20 recipes fills every breakfast, lunch, dinner, and snack it can", () => {
    const recipes = [...some("breakfast", 4), ...some("lunch", 4), ...some("dinner", 8), ...some("snack", 4, { calories: 180, proteinG: 15 })];
    const plan = build(recipes, "only");
    expect(plan.every((d) => d.meals.every((m) => isCustomRecipeId(m.mealId) && m.originalMealId === m.mealId))).toBe(true);
    for (let week = 0; week < 5; week++) for (const r of recipes) expect(times(inWeek(plan, week), r.id)).toBeLessThanOrEqual(2);
    for (const day of plan) for (const m of day.meals) expect(recipes.find((r) => r.id === m.mealId)!.slot).toBe(m.slot);
    // Eight dinners: no repeat within a week, and all eight are used.
    expect(new Set(inWeek(plan, 0, "dinner")).size).toBe(7);
    expect(new Set(plan.flatMap((d) => d.meals.map((m) => m.mealId))).size).toBe(20);
  });
  it("never serves the same recipe two days in a row", () => {
    for (const count of [2, 4, 5, 7, 9]) {
      const plan = build(some("dinner", count), "only");
      for (let i = 1; i < plan.length; i++) {
        const [a, b] = [plan[i - 1], plan[i]].map((d) => d.meals.find((m) => m.slot === "dinner")!.mealId);
        if (isCustomRecipeId(a)) expect(b, `${count} dinners, day ${i + 1}`).not.toBe(a);
      }
    }
  });
  it("Only with too few keeps two a week each and fills the rest from EasyLean", () => {
    const recipes = some("dinner", 2);
    const dinners = inWeek(build(recipes, "only"), 1, "dinner");
    expect(dinners).toHaveLength(7);
    expect(recipes.map((r) => times(dinners, r.id))).toEqual([2, 2]);
    expect(recipeGapText(recipes, ["dinner"])).toBe("Add 2 more dinners to plan fully from your recipes.");
    expect(recipeGapText([...some("dinner", 1), ...some("lunch", 3), ...some("breakfast", 4)], ["breakfast", "lunch", "dinner"])).toBe("Add 3 more dinners and 1 lunch to plan fully from your recipes.");
    expect(recipeGapText(some("dinner", 4), ["dinner"])).toBeNull();
    expect(recipeGapText([], ["dinner"], 40)).toBeNull();
  });
  it("Mix uses about half the dinners, each once a week, and moves through them all", () => {
    const recipes = some("dinner", 9);
    const plan = build(recipes, "mix");
    for (let week = 0; week < 4; week++) {
      const mine = own(inWeek(plan, week, "dinner"));
      expect(mine).toHaveLength(4);
      expect(new Set(mine).size).toBe(4);
    }
    expect(new Set(own(plan.flatMap((d) => d.meals.map((m) => m.mealId)))).size).toBe(9);
    expect(plan.every((d) => d.meals.filter((m) => m.slot !== "dinner").every((m) => !isCustomRecipeId(m.mealId)))).toBe(true);
  });
  it("puts pinned recipes in every full week, in both modes", () => {
    const pinned = some("dinner", 3, { pinned: true });
    for (const mode of ["mix", "only"] as const) {
      const plan = build([...some("dinner", 12), ...pinned], mode);
      for (let week = 0; week < 4; week++) for (const r of pinned) expect(times(inWeek(plan, week), r.id), `${mode} week ${week}`).toBeGreaterThanOrEqual(1);
    }
  });
  it("leaves out what the person avoids or doesn't eat", () => {
    const beef = recipe("dinner", { title: "Beef stew", ingredients: [{ name: "beef chuck", qty: 2, unit: "lb", aisle: "meat_deli" }] });
    const shrooms = recipe("dinner", { ingredients: [{ name: "mushrooms", qty: 2, unit: "cup", aisle: "produce" }] });
    const rice = recipe("dinner");
    expect(recipesForPlan([beef, shrooms, rice], "vegetarian", ["mushrooms"]).map((r) => r.id)).toEqual([rice.id]);
    const ids = build([beef, rice], "only", {}, { ...PROFILE, dietPreference: "vegetarian" }).flatMap((d) => d.meals.map((m) => m.mealId));
    expect(ids).toContain(rice.id);
    expect(ids).not.toContain(beef.id);
  });
  it("sizes each recipe for its meal and still reaches the day's calories", () => {
    const small = recipe("dinner", { calories: 330, proteinG: 25 });
    const big = recipe("dinner", { calories: 900, proteinG: 50 });
    const [fitSmall, fitBig] = fitRecipes([small, big], TARGETS);
    expect(fitSmall.portionMultiplier).toBeGreaterThan(1);
    expect(fitBig.portionMultiplier).toBe(0.75);
    const gap = (r: CustomRecipe) => Math.abs(r.calories * r.portionMultiplier - TARGETS.calorieTarget * SLOT_SHARE.dinner);
    expect(gap(fitSmall)).toBeLessThan(gap(small));
    const plan = build([small, big, ...some("lunch", 4), ...some("breakfast", 4)], "only");
    for (const day of plan) {
      const portions = dayPortions(day, TARGETS.calorieTarget);
      const kcal = day.meals.reduce((sum, m) => sum + getMeal(m.mealId).calories * portions[m.slot].portion, 0);
      expect(kcal).toBeGreaterThanOrEqual(TARGETS.calorieTarget);
      expect(kcal).toBeLessThan(TARGETS.calorieTarget + 250);
    }
  });
  it("still raises protein with the EasyLean meals around a low-protein recipe", () => {
    const pasta = some("dinner", 4, { proteinG: 12 });
    const plan = build(pasta, "only");
    expect(own(plan.map((d) => d.meals.find((m) => m.slot === "dinner")!.mealId))).toHaveLength(30);
    const protein = (days: DailyPlan[]) => days.reduce((sum, d) => sum + d.meals.reduce((t, m) => t + getMeal(m.mealId).proteinG * dayPortions(d, TARGETS.calorieTarget)[m.slot].portion, 0), 0);
    const untouched = placeRecipes(build([], "off"), pasta, { mode: "only" });
    setCustomMeals(fitRecipes(pasta, TARGETS));
    expect(protein(plan)).toBeGreaterThanOrEqual(protein(untouched));
  });
});

describe("keeping the week steady", () => {
  const recipes = [...some("dinner", 6), ...some("lunch", 5)];
  const state = (extra: Partial<AppState> = {}): AppState => {
    const { targets, plan } = buildPersonalizedPlan(PROFILE, { customRecipes: recipes, recipePlan: { mode: "mix" } });
    return { ...emptyState(), access: "paid", planId: "p", profile: PROFILE, targets, plan, customRecipes: recipes, ...extra };
  };
  it("makes the same plan from the same recipes, and a new one on each rebuild", () => {
    expect(build(recipes, "mix")).toEqual(build(recipes, "mix"));
    expect(build(recipes, "mix", { turn: 1 })).not.toEqual(build(recipes, "mix", { turn: 2 }));
  });
  it("keeps lived days and eaten meals, and counts them toward two a week", () => {
    const before = state({ recipePlanMode: "only" });
    const today = addDays(TODAY, 3);
    before.plan = before.plan.map((d) => (d.date <= today ? { ...d, meals: d.meals.map((m) => (m.slot === "dinner" ? { ...m, mealId: recipes[d.dayNumber % 2].id, eaten: true } : m)) } : d));
    expect(livedRecipes(before.plan, today).from).toBe(4);
    const after = rebuildUpcomingPlan(before, today, PROFILE) as AppState;
    expect(after.plan.slice(0, 3)).toEqual(before.plan.slice(0, 3));
    expect(after.plan[3].meals.find((m) => m.slot === "dinner")).toEqual(before.plan[3].meals.find((m) => m.slot === "dinner"));
    const week = inWeek(after.plan, 0, "dinner");
    for (const r of recipes) expect(times(week, r.id)).toBeLessThanOrEqual(2);
    expect(after.recipesChanged).toBe(false);
  });
  it("swaps out a deleted recipe only where it is still to come", () => {
    const before = state({ recipePlanMode: "only" });
    before.plan = build(recipes, "only");
    const id = before.plan[0].meals.find((m) => m.slot === "dinner")!.mealId;
    const today = addDays(TODAY, 1);
    const after = replaceMeal(before, id, today);
    expect(after.plan[0]).toEqual(before.plan[0]);
    expect(after.plan.slice(1).flatMap((d) => d.meals.map((m) => m.mealId))).not.toContain(id);
    expect(after.plan.slice(1).every((d) => new Set(d.meals.map((m) => m.mealId)).size === d.meals.length)).toBe(true);
    setCustomMeals([]);
    expect(getMeal(id).name).toBe("Saved recipe");
    // A meal this device hasn't heard of yet stands in instead of breaking the screen.
    expect(getMeal("el999").name).toBe("New meal");
    expect(replaceMeal(before, "cr-unknown-1", today)).toBe(before);
  });
  it("remembers the choice on the device and through a quiz edit", () => {
    const s = state({ recipePlanMode: "only", recipePlanUnsent: true });
    expect(isAppState(s)).toBe(true);
    expect(hydrateState(s)).toMatchObject({ recipePlanMode: "only", recipePlanUnsent: true });
    expect(hydrateState({ ...s, recipePlanMode: "nonsense" as never }).recipePlanMode).toBeNull();
    const { id: _i, startDate: _s, createdAt: _c, ...answers } = PROFILE;
    const edited = applyLocalQuiz(s, answers, TODAY, true) as AppState;
    expect(edited.recipePlanMode).toBe("only");
    expect(recipePlanOf(edited, TODAY)).toMatchObject({ mode: "only", from: 1, used: [] });
  });
  it("cleans what the app sends", () => {
    expect(readRecipePlan(null)).toEqual({ mode: "off", from: 1, used: [], done: [], turn: 0 });
    expect(readRecipePlan({ mode: "all", from: -1, used: ["m01", "cr-00000001", 5], turn: 1.5, done: ["lunch", "x"] })).toEqual({ mode: "off", from: 1, used: ["cr-00000001"], done: ["lunch"], turn: 0 });
  });
});
