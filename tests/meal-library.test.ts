import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { FAST_FOOD, getFastFood, libraryMeal, MEALS } from "@/lib/data/library";
import { LEGACY_MEALS, LEGACY_ORDERS } from "@/lib/data/legacyMeals";
import { MAX_PER_WEEK } from "@/lib/planner";
import { PROTEIN_MIX } from "@/lib/eatingStyle";
import { upgradeEntry, upgradeSavedState } from "@/lib/legacyState";
import { isMeatless, isTreat, proteinOf } from "@/lib/mealPool";
import { mealIsPlannable } from "@/lib/logic/foodPrefs";
import { generatePlan, getMeal } from "@/lib/plan";
import type { DietPreference } from "@/lib/types";
import { mealFromRecipe, orderFromRow } from "../scripts/build-library.mjs";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
type Food = { name: string; kcal: number; protein: number; carbs: number; fat: number; fiber: number };
type Recipe = { id: string; name: string; slot: string; servings: number; main_protein: string; ingredients: Food[]; per_serving: Omit<Food, "name">; evidence: { metric: string; url: string }[] };
const recipes = (JSON.parse(read("docs/food/recipe-library.json")) as { meals: Recipe[] }).meals;
const added = ["vegetarian-additions", "dairy-free-additions"].flatMap((file) => (JSON.parse(read(`docs/food/${file}.json`)) as { meals: Recipe[] }).meals);
const KEYS = ["kcal", "protein", "carbs", "fat", "fiber"] as const;

describe("the researched numbers (compute_macros.py --check)", () => {
  it("adds every recipe up from its ingredients", () => {
    expect(recipes).toHaveLength(224);
    expect(new Set(recipes.map((r) => r.name)).size).toBe(224);
    for (const r of recipes) {
      for (const k of KEYS) {
        const sum = r.ingredients.reduce((total, i) => total + i[k], 0);
        expect(Math.abs(sum / r.servings - r.per_serving[k]), `${r.name} ${k}`).toBeLessThanOrEqual(0.0502);
      }
      const { kcal, protein, carbs, fat, fiber } = r.per_serving;
      const atwater = 4 * protein + 4 * carbs + 9 * fat;
      expect(Math.abs(kcal - atwater), `${r.name} calories`).toBeLessThanOrEqual(Math.max(0.15 * atwater, 25));
      expect(fiber, r.name).toBeLessThanOrEqual(carbs + 0.01);
      expect(r.evidence.length, r.name).toBeGreaterThan(0);
      expect(r.evidence.every((e) => e.metric !== "NOT FOUND"), r.name).toBe(true);
    }
  });
  it("says the same in the readable file", () => {
    const blocks = read("docs/food/recipe-library.md").replace(/\r/g, "").split("```yaml\n").slice(1).map((b) => b.split("\n```")[0]);
    expect(blocks).toHaveLength(224);
    blocks.forEach((block, i) => {
      expect(block).toContain(`name: "${recipes[i].name}"`);
      const totals = block.slice(block.indexOf("per_serving:"));
      for (const k of KEYS) expect(Number(new RegExp(`\\b${k}: ([\\d.]+)`).exec(totals)?.[1]), `${recipes[i].name} ${k}`).toBeCloseTo(recipes[i].per_serving[k], 5);
    });
  });
});

describe("the library the app serves", () => {
  it("is built from the research files, in the migration too", () => {
    const seed = JSON.parse(read("lib/server/librarySeed.json")) as { meals: { id: string }[]; fastFood: { id: string; fiber: number }[] };
    const sql = read("supabase/migrations/110_meal_library.sql");
    expect(seed.meals.map((m) => m.id)).toEqual([...recipes, ...added].map((r) => r.id));
    // 110 and 113 are live, so meals added later never go in them.
    for (const { id } of added) for (const live of ["110_meal_library.sql", "113_meal_servings.sql"]) expect(read(`supabase/migrations/${live}`), id).not.toContain(id);
    for (const row of [...seed.meals.slice(0, 224), ...seed.fastFood]) expect(sql, row.id).toContain(`'${row.id}'`);
    expect(sql).not.toMatch(/\bNaN\b|\bundefined\b|\bInfinity\b/);
    expect(typeof mealFromRecipe).toBe("function");
    // The live table was made before servings were kept, so they arrive in a migration of their own.
    expect(sql).not.toContain("recipe_servings");
    const servings = read("supabase/migrations/113_meal_servings.sql");
    expect(servings).not.toMatch(/\bNaN\b|\bundefined\b|\bnull;|\bInfinity\b/);
    expect(servings).toContain("add column if not exists recipe_servings integer not null default 1 check (recipe_servings between 1 and 24);");
    expect(servings.match(/^update /gm)).toHaveLength(224);
    for (const [i, r] of recipes.entries()) {
      expect((seed.meals[i] as { recipeServings?: number }).recipeServings, r.id).toBe((r as unknown as { servings: number }).servings);
      expect(servings).toContain(`update public.meals set recipe_servings = ${(r as unknown as { servings: number }).servings} where id = '${r.id}';`);
    }
    const rows = (JSON.parse(read("docs/food/fast-food.json")) as { rows?: object[]; orders?: object[] });
    const source = rows.orders ?? rows.rows ?? (Object.values(rows).find((v) => Array.isArray(v) && v.length === 90) as object[]);
    expect(source.map((row) => orderFromRow(row))).toEqual(seed.fastFood);
  });
  it("has whole numbers, four kinds of protein, and no turkey tag", () => {
    for (const m of MEALS) {
      for (const n of [m.calories, m.proteinG, m.carbs, m.fat, m.fiber]) expect(Number.isInteger(n) && n >= 0, m.name).toBe(true);
      expect(["beef", "chicken", "seafood", "vegetarian", "pork"], m.name).toContain(proteinOf(m));
    }
    for (const r of recipes.filter((x) => x.main_protein === "turkey")) expect(proteinOf(libraryMeal(r.id)!), r.name).toBe("chicken");
    for (const o of FAST_FOOD) for (const n of [o.calories, o.proteinG, o.carbs, o.fat, o.fiber]) expect(Number.isFinite(n), o.id).toBe(true);
  });
  it("makes light lunches and dinners a full plate", () => {
    const light = recipes.filter((r) => ["lunch", "dinner"].includes(r.slot) && r.per_serving.kcal < 300);
    expect(light.length).toBeGreaterThan(0);
    for (const r of light) expect(libraryMeal(r.id)!.calories, r.name).toBeGreaterThanOrEqual(Math.round(r.per_serving.kcal * 1.5));
  });
  it("needs no list of meal ids in the code", () => {
    for (const file of ["lib/planner.ts", "lib/mealPool.ts", "lib/data/meals.ts", "lib/data/fastFood.ts"]) expect(read(file), file).not.toMatch(/["']el\d{3}["']/);
  });
});

describe("people who already had a plan", () => {
  it("maps all 68 old meals to the same slot, similar calories and protein", () => {
    const ids = Array.from({ length: 68 }, (_, i) => `m${String(i + 1).padStart(2, "0")}`);
    expect(Object.keys(LEGACY_MEALS).filter((id) => /^m\d\d$/.test(id)).sort()).toEqual(ids);
    for (const [id, old] of Object.entries(LEGACY_MEALS)) {
      const now = libraryMeal(old.to)!;
      expect(now, id).toBeDefined();
      expect(getMeal(id), id).toBe(now);
      expect(now.slot === old.slot || now.alsoFits?.includes(old.slot), id).toBe(true);
      // A few old plates were bigger than anything like them today. Then it is the nearest there is.
      const near = Math.min(...MEALS.filter((m) => (m.slot === old.slot || m.alsoFits?.includes(old.slot)) && (!old.vegetarian || isMeatless(m))).map((m) => Math.abs(m.calories - old.kcal)));
      expect(Math.abs(now.calories - old.kcal), `${id} calories`).toBeLessThanOrEqual(Math.max(130, near + 60));
      expect(Math.abs(now.proteinG - old.proteinG), `${id} protein`).toBeLessThanOrEqual(old.vegetarian ? 22 : 20);
      if (old.vegetarian) expect(isMeatless(now), id).toBe(true);
    }
    for (const id of Object.keys(LEGACY_ORDERS)) expect(getFastFood(id), id).toBeDefined();
  });
  it("carries plans, favorites, swaps, history and settings over", () => {
    const meal = { slot: "lunch", mealId: "m07", originalMealId: "m08", eaten: true, swapCount: 1, fastFoodOrderId: "f03" };
    const saved = { plan: [{ dayNumber: 1, date: "2026-12-01", meals: [meal] }], favoriteMealIds: ["m01", "m07"], foodDislikes: ["nuts"], profile: { dietPreference: "no_pork" }, logs: {}, settings: {} };
    const next = upgradeSavedState(saved) as { plan: { meals: (typeof meal)[] }[]; favoriteMealIds: string[]; foodDislikes: string[]; profile: { dietPreference: string } };
    expect(next.plan[0].meals[0]).toMatchObject({ mealId: LEGACY_MEALS.m07.to, originalMealId: LEGACY_MEALS.m08.to, fastFoodOrderId: LEGACY_ORDERS.f03, eaten: true, swapCount: 1 });
    expect(next.favoriteMealIds).toEqual([LEGACY_MEALS.m01.to, LEGACY_MEALS.m07.to]);
    expect(next.profile.dietPreference).toBe("everything");
    expect(next.foodDislikes).toEqual(["nuts", "pork"]);
    const quick = upgradeSavedState({ ...saved, profile: { dietPreference: "microwave_only" } }) as { profile: { dietPreference: string; quickMeals?: boolean } };
    expect(quick.profile).toMatchObject({ dietPreference: "everything", quickMeals: true });
    expect(upgradeEntry("meal:p:1:lunch", meal)).toMatchObject({ mealId: LEGACY_MEALS.m07.to });
  });
});

describe("a month in each eating style", () => {
  const styles: DietPreference[] = ["everything", "beef_lover", "chicken_lover", "vegetarian"];
  for (const style of styles) {
    for (const mealsPerDay of [2, 3] as const) {
      it(`${style}, ${mealsPerDay} meals: full weeks without boring repeats, in the right mix`, () => {
        const plan = generatePlan({ dietPreference: style, mealsPerDay, startDate: "2027-01-01" });
        expect(plan).toHaveLength(30);
        for (let week = 0; week < 4; week++) {
          const days = plan.slice(week * 7, week * 7 + 7);
          const mains = days.flatMap((d) => d.meals.filter((m) => m.slot === "lunch" || m.slot === "dinner"));
          expect(mains).toHaveLength(14);
          const uses = new Map<string, number>();
          for (const m of mains) uses.set(m.mealId, (uses.get(m.mealId) ?? 0) + 1);
          expect(Math.max(...uses.values()), `week ${week + 1}`).toBeLessThanOrEqual(MAX_PER_WEEK);
          expect(uses.size, `week ${week + 1}`).toBeGreaterThanOrEqual(7);
        }
        for (const d of plan) expect(new Set(d.meals.map((m) => m.mealId)).size).toBe(d.meals.length);
        const mains = plan.flatMap((d) => d.meals.filter((m) => m.slot === "lunch" || m.slot === "dinner")).map((m) => getMeal(m.mealId));
        if (style === "vegetarian") expect(plan.flatMap((d) => d.meals).every((m) => isMeatless(getMeal(m.mealId)))).toBe(true);
        else expect(mains.some(isMeatless)).toBe(false);
        for (const [protein, share] of Object.entries(PROTEIN_MIX[style])) {
          expect(Math.abs(mains.filter((m) => proteinOf(m) === protein).length / mains.length - share), protein).toBeLessThanOrEqual(0.07);
        }
      });
    }
  }
  it("fits the goal: treats are limited, and most often on a maintenance plan", () => {
    const treats = (start: number, goal: number) => {
      const plan = generatePlan({ dietPreference: "everything", mealsPerDay: 3, startDate: "2027-01-01", startWeightKg: start, goalWeightKg: goal });
      return [0, 1, 2, 3].map((w) => plan.slice(w * 7, w * 7 + 7).flatMap((d) => d.meals).filter((m) => isTreat(getMeal(m.mealId))).length);
    };
    expect(Math.max(...treats(90, 75))).toBeLessThanOrEqual(1);
    expect(Math.max(...treats(75, 75))).toBeLessThanOrEqual(3);
    expect(Math.max(...treats(75, 82))).toBeLessThanOrEqual(2);
    expect(treats(75, 75).reduce((a, b) => a + b, 0)).toBeGreaterThan(treats(90, 75).reduce((a, b) => a + b, 0));
  });
  it("cooks fish, ground beef and chicken before what keeps", async () => {
    const { cookWithin } = await import("@/lib/freshness");
    for (const style of styles.slice(0, 3)) {
      const plan = generatePlan({ dietPreference: style, mealsPerDay: 3, startDate: "2027-01-01" });
      let early = 0;
      let late = 0;
      for (let week = 0; week < 4; week++) {
        const mean = (days: typeof plan) => {
          const all = days.flatMap((d) => d.meals.filter((m) => m.slot === "dinner" || m.slot === "lunch")).map((m) => cookWithin(getMeal(m.mealId)));
          return all.reduce((a, b) => a + b, 0) / all.length;
        };
        early += mean(plan.slice(week * 7, week * 7 + 3));
        late += mean(plan.slice(week * 7 + 4, week * 7 + 7));
      }
      expect(early, style).toBeLessThan(late);
    }
  });
});

describe("the avoid list", () => {
  /** Whole foods first, then the sauces and mixes they hide in. */
  const HIDES: Record<string, string[]> = {
    gluten: ["Hamburger buns", "Flour tortillas", "Cooked couscous", "Cooked egg noodles", "Cooked pearl barley", "Plain bagels", "Pita bread", "Plain dry breadcrumbs", "All-purpose flour", "Soy sauce", "Teriyaki sauce", "Worcestershire sauce", "Old-fashioned rolled oats", "Dry pasta"],
    dairy: ["Part-skim ricotta", "Light sour cream", "Half-and-half", "Butter", "Vanilla whey protein powder", "Ranch dressing", "2% milk"],
    eggs: ["Large eggs", "Hard-boiled eggs", "Light mayonnaise", "Cooked egg noodles"],
    fish_seafood: ["Cod fillet", "Cooked shrimp", "Worcestershire sauce", "Canned light tuna in water, drained"],
    beef: ["Boneless chuck roast, trimmed", "Corned beef brisket, cooked", "Beef broth", "Top round steak, trimmed"],
    nuts: ["Peanut butter", "Granola"], tofu_soy: ["Soy sauce", "Teriyaki sauce"], pork: ["Cooked bacon", "Deli ham", "Canadian bacon"],
    spicy: ["Sriracha", "Canned diced green chiles", "Buffalo sauce (hot pepper sauce)"],
  };
  it("reaches every food in the library, and typed words work like the buttons", () => {
    for (const [avoid, foods] of Object.entries(HIDES)) {
      for (const food of foods) {
        const using = MEALS.filter((m) => m.ingredients.some((i) => i.name === food));
        expect(using.length, food).toBeGreaterThan(0);
        for (const m of using) expect(mealIsPlannable(m, [avoid]), `${avoid}: ${m.name}`).toBe(false);
      }
    }
    for (const [typed, food] of [["Gluten", "Cooked couscous"], ["wheat", "Hamburger buns"], ["Eggs", "Light mayonnaise"], ["shellfish", "Cooked shrimp"], ["lactose", "Part-skim ricotta"]]) {
      for (const m of MEALS.filter((x) => x.ingredients.some((i) => i.name === food))) expect(mealIsPlannable(m, [typed]), `${typed}: ${m.name}`).toBe(false);
    }
  });
  it("still leaves a month to plan, and keeps turkey bacon for people who avoid pork", () => {
    for (const avoid of Object.keys(HIDES)) {
      const plan = generatePlan({ dietPreference: "everything", mealsPerDay: 3, startDate: "2027-01-01" }, MEALS, [], { foodDislikes: [avoid] });
      expect(plan, avoid).toHaveLength(30);
      expect(plan.flatMap((d) => d.meals).every((m) => mealIsPlannable(getMeal(m.mealId), [avoid])), avoid).toBe(true);
    }
    const base = getMeal("el001");
    const withFood = (name: string) => ({ ...base, name: "Dish", tags: [], ingredients: [{ name, qty: 1, unit: "oz", aisle: "meat_deli" as const }] });
    expect(["Turkey bacon", "Chicken sausage", "Bacon", "Pork and beef sausage"].map((food) => mealIsPlannable(withFood(food), ["pork"]))).toEqual([true, true, false, false]);
  });
});
