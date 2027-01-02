import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { isBatchable } from "@/lib/batch";
import { calcTargets, CALORIE_FLOOR } from "@/lib/calc";
import { targetsOn } from "@/lib/checkin";
import { libraryMeal, MEALS } from "@/lib/data/library";
import { addDays } from "@/lib/dates";
import { applyLocalQuiz, type DemoQuizAnswers } from "@/lib/demoPlan";
import { shelfLife } from "@/lib/freshness";
import { mealIsPlannable } from "@/lib/logic/foodPrefs";
import { computeDayMacros } from "@/lib/logic/macros";
import { foodAmount, storeAmount } from "@/lib/logic/storeFoods";
import { isMeatless, mealsForSlot } from "@/lib/mealPool";
import { getMeal } from "@/lib/plan";
import { formatScaleFreeQty } from "@/lib/portionCues";
import { emptyState } from "@/lib/state";
import type { Meal } from "@/lib/types";
import { lbToKg } from "@/lib/units";
import { buildLibrary, buildVegetarianSql } from "../scripts/build-library.mjs";

const read = (file: string) => readFileSync(path.resolve(import.meta.dirname, "..", file), "utf8");
const KEYS = ["kcal", "protein", "carbs", "fat", "fiber"] as const;
type Macros = Record<(typeof KEYS)[number], number>;
type Item = Macros & { name: string; amount: number; unit: string; grams: number; fdc_id: number; aisle: string };
interface Recipe { id: string; name: string; slot: string; main_protein: string; servings: number; prep_minutes: number; ingredients: Item[]; per_serving: Macros; steps: string[] }
interface Food { name: string; fdc_id: number; per_100g: Macros; unit_grams: Record<string, number>; source: string; checked: string }
const { meals: recipes, foods } = JSON.parse(read("docs/food/vegetarian-additions.json")) as { meals: Recipe[]; foods: Food[] };
const first = (JSON.parse(read("docs/food/recipe-library.json")) as { meals: Recipe[] }).meals;
const added = recipes.map((r) => libraryMeal(r.id)!);

const dish = (name: string, food = name): Meal => ({ ...getMeal("el154"), name, tags: ["vegetarian"], steps: ["Cook."], ingredients: [{ name: food, qty: 1, unit: "oz", aisle: "produce" }] });
const allows = (food: string, avoid: string) => mealIsPlannable(dish("Dish", food), [avoid]);

describe("the added vegetarian meals", () => {
  it("add up from USDA values, food by food", () => {
    expect(recipes).toHaveLength(14);
    expect(new Set([...first, ...recipes].map((r) => r.name)).size).toBe(238);
    for (const f of foods) expect([f.source, f.checked], f.name).toEqual([`https://fdc.nal.usda.gov/food-details/${f.fdc_id}/nutrients`, "2026-12-29"]);
    const known = first.flatMap((r) => r.ingredients);
    for (const r of recipes) {
      for (const i of r.ingredients) {
        const fresh = foods.find((f) => f.name === i.name);
        const same = known.filter((k) => k.name === i.name).sort((a, b) => b.grams - a.grams)[0];
        // A food first catalogued for these meals may now also appear in the original library.
        expect(!!fresh || !!same, i.name).toBe(true);
        if (fresh && same) expect(fresh.fdc_id, i.name).toBe(same.fdc_id);
        expect(i.fdc_id, i.name).toBe((fresh ?? same).fdc_id);
        if (fresh) expect(i.grams, i.name).toBeCloseTo(i.amount * fresh.unit_grams[i.unit], 0);
        for (const k of KEYS) {
          const perGram = fresh ? fresh.per_100g[k] / 100 : same[k] / same.grams;
          expect(Math.abs(i[k] - perGram * i.grams), `${r.name}: ${i.name} ${k}`).toBeLessThanOrEqual(0.5);
        }
      }
      for (const k of KEYS) expect(Math.abs(r.ingredients.reduce((sum, i) => sum + i[k], 0) / r.servings - r.per_serving[k]), `${r.name} ${k}`).toBeLessThanOrEqual(0.0502);
      const { kcal, protein, carbs, fat } = r.per_serving;
      const atwater = 4 * protein + 4 * carbs + 9 * fat;
      expect(Math.abs(kcal - atwater), r.name).toBeLessThanOrEqual(Math.max(0.15 * atwater, 25));
    }
  });
  it("are a filling plate with real protein, in the time they say", () => {
    for (const m of added) {
      expect(m.protein, m.name).toBe("vegetarian");
      expect(isMeatless(m) && ["lunch", "dinner"].includes(m.slot), m.name).toBe(true);
      expect(m.calories, m.name).toBeGreaterThanOrEqual(350);
      expect(m.calories, m.name).toBeLessThanOrEqual(550);
      expect(m.proteinG, m.name).toBeGreaterThanOrEqual(28);
      expect(m.proteinG, m.name).toBeLessThanOrEqual(45);
      // What cooks beside another step doesn't add to the clock.
      const minutes = m.steps.flatMap((s) => (/^(Meanwhile|Start the rice)/.test(s) ? [] : [...s.matchAll(/(?:\d+ to )?(\d+) minutes?/g)].map((x) => Number(x[1]))));
      expect(minutes.reduce((a, b) => a + b, 0), m.name).toBeLessThanOrEqual(m.prepMinutes);
    }
  });
  it("leave something for people who avoid gluten, dairy, eggs or soy", () => {
    const left = Object.fromEntries(["gluten", "dairy", "eggs", "tofu_soy"].map((avoid) => [avoid, added.filter((m) => mealIsPlannable(m, [avoid])).length]));
    for (const [avoid, count] of Object.entries(left)) expect(count, avoid).toBeGreaterThanOrEqual(6);
  });
  it("arrive in a migration of their own that matches the files", () => {
    const sql = read("supabase/migrations/114_vegetarian_meals.sql").replace(/\r/g, "");
    expect(sql).toBe(buildVegetarianSql(buildLibrary()));
    expect(sql).toContain("sort, recipe_servings)");
    expect(sql).toContain("on conflict (id) do nothing;");
    expect(sql).not.toMatch(/\bNaN\b|\bundefined\b|\bnull\b|\bInfinity\b|\b(?:delete|drop|update|alter)\b/i);
  });
  it("are never lunch or dinner for somebody who eats meat", () => {
    const ids = new Set(added.map((m) => m.id));
    for (const dietPreference of ["everything", "beef_lover", "chicken_lover"] as const) for (const slot of ["lunch", "dinner"] as const) {
      expect(mealsForSlot(slot, { dietPreference }, []).filter((m) => ids.has(m.id)), `${dietPreference} ${slot}`).toEqual([]);
    }
    expect(mealsForSlot("dinner", { dietPreference: "vegetarian" }, []).filter((m) => ids.has(m.id))).toHaveLength(14);
  });
});

describe("their foods", () => {
  it("are caught by the avoid list, buttons and typed words", () => {
    const caught: Record<string, string[]> = {
      tofu_soy: ["Extra-firm tofu", "Tempeh", "Frozen shelled edamame", "Soy sauce", "Dry high-protein pasta"],
      soy: ["Extra-firm tofu", "Tempeh", "Edamame"],
      gluten: ["Seitan", "Tempeh", "Soy sauce", "Dry high-protein pasta", "Pita bread"],
      dairy: ["Paneer", "Low-fat cottage cheese", "Halloumi", "Kefir"],
      eggs: ["Dry high-protein pasta", "Liquid egg whites"],
    };
    for (const [avoid, names] of Object.entries(caught)) for (const name of names) expect(allows(name, avoid), `${avoid}: ${name}`).toBe(false);
    for (const [avoid, name] of [["dairy", "Extra-firm tofu"], ["gluten", "Extra-firm tofu"], ["gluten", "Frozen shelled edamame"], ["tofu_soy", "Paneer"], ["eggs", "Tempeh"], ["eggs", "Dry pasta"]]) {
      expect(allows(name, avoid), `${avoid}: ${name}`).toBe(true);
    }
  });
  it("are bought the way a store sells them, and add up with a person's own recipes", () => {
    const buy = (name: string, qty: number, unit: string) => {
      const food = foodAmount({ name, qty, unit, aisle: "produce" });
      const { qty: n, unit: sold } = storeAmount(food);
      return `${food.key}: ${n} ${sold}`;
    };
    expect(buy("Extra-firm tofu", 7, "oz")).toBe("tofu: 1 block (14 oz)");
    expect(buy("extra firm tofu, pressed and cubed", 20, "oz")).toBe("tofu: 2 block (14 oz)");
    expect(buy("Tofu", 1, "block")).toBe("tofu: 1 block (14 oz)");
    expect(buy("Tempeh", 9, "oz")).toBe("tempeh: 2 block (8 oz)");
    expect(buy("Tempeh", 1, "package")).toBe("tempeh: 1 block (8 oz)");
    expect(buy("Frozen shelled edamame", 1, "cup")).toBe("edamame: 1 bag (12 oz)");
    expect(buy("shelled edamame", 3, "cup")).toBe("edamame: 2 bag (12 oz)");
    expect(buy("Dry high-protein pasta", 6, "oz")).toBe("high-protein pasta: 1 box (14.5 oz)");
    expect(buy("Fresh ginger, grated", 1, "tbsp")).toBe("ginger: 1 piece");
    expect(foodAmount({ name: "Ground ginger", qty: 1, unit: "tsp", aisle: "pantry_frozen" }).key).not.toBe("ginger");
    // Each food of the new meals is one line on the list, in one part of the store.
    for (const i of added.flatMap((m) => m.ingredients)) expect(storeAmount(foodAmount(i)).qty, i.name).toBeGreaterThan(0);
  });
  it("keep about a week in the fridge, and for months in the freezer or cupboard", () => {
    expect(["Extra-firm tofu", "Tempeh", "Low-fat cottage cheese", "Paneer"].map((name) => shelfLife(name, name === "Paneer" ? "dairy_eggs" : "produce"))).toEqual(Array(4).fill({ days: 7, meat: false }));
    expect(shelfLife("Frozen shelled edamame", "pantry_frozen")).toBeNull();
    expect(shelfLife("Dry high-protein pasta", "pantry_frozen")).toBeNull();
  });
  it("read well without a scale", () => {
    expect(formatScaleFreeQty({ name: "Extra-firm tofu", unit: "oz" }, 7)).toBe("½ block");
    expect(formatScaleFreeQty({ name: "Tempeh", unit: "oz" }, 4)).toBe("½ block");
    expect(formatScaleFreeQty({ name: "Edamame", unit: "oz" }, 7)).toBe("1 cup");
  });
});

it("cooks for two days only what reheats well", () => {
  const cold = added.filter((m) => !isBatchable(m)).map((m) => m.name);
  expect(cold).toEqual(["Smoky Tofu Tacos with Avocado", "Shakshuka with White Beans", "Edamame and Chickpea Quinoa Salad", "Cheesy Lentil Sloppy Joes", "Greek Chickpea and Cottage Cheese Pitas"]);
});

describe("a vegetarian month", () => {
  const woman: DemoQuizAnswers = { sex: "female", age: 45, heightCm: 165.1, startWeightKg: lbToKg(180), goalWeightKg: lbToKg(155), activityLevel: "light", dietPreference: "vegetarian", mealsPerDay: 3, units: "imperial" };
  const man: DemoQuizAnswers = { ...woman, sex: "male", age: 40, heightCm: 178, startWeightKg: lbToKg(210), goalWeightKg: lbToKg(180) };
  it.each([["woman", woman], ["man", man]] as const)("%s: more dishes, protein near the goal, calories where they belong", (_, answers) => {
    for (const n of [0, 2, 9, 17]) {
      const s = applyLocalQuiz(emptyState(), answers, addDays("2027-01-01", n), false, "user-1", { foodDislikes: [] });
      if (typeof s === "string") throw new Error(s);
      const mains = s.plan.flatMap((d) => d.meals.filter((m) => m.slot === "lunch" || m.slot === "dinner")).map((m) => m.mealId);
      expect(new Set(mains).size).toBeGreaterThanOrEqual(14);
      let protein = 0;
      for (const day of s.plan) {
        const { calorieTarget, proteinFloorG } = targetsOn({ ...s, targets: s.targets! }, day.date);
        const eaten = computeDayMacros(day, calorieTarget, proteinFloorG);
        protein += eaten.proteinG / s.plan.length;
        expect(Math.abs(eaten.calories - calorieTarget), day.date).toBeLessThanOrEqual(75);
        expect(eaten.calories, day.date).toBeGreaterThanOrEqual(CALORIE_FLOOR[answers.sex]);
      }
      expect(protein).toBeGreaterThanOrEqual(0.95 * calcTargets(answers).proteinFloorG);
    }
  });
});

it("keeps every library name and id once", () => {
  expect(new Set(MEALS.map((m) => m.id)).size).toBe(255);
});
