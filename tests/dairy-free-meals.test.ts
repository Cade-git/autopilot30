import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { calcTargets, PROTEIN_BAND_MIN } from "@/lib/calc";
import { libraryMeal, MEALS } from "@/lib/data/library";
import { addDays } from "@/lib/dates";
import { applyLocalQuiz, type DemoQuizAnswers } from "@/lib/demoPlan";
import { ateSomethingElse } from "@/lib/kitchen";
import { mealIsPlannable } from "@/lib/logic/foodPrefs";
import { computeDayMacros } from "@/lib/logic/macros";
import { foodAmount, storeAmount } from "@/lib/logic/storeFoods";
import { isMeatless, mealsForSlot } from "@/lib/mealPool";
import { ESTIMATES } from "@/lib/offPlan";
import { getMeal } from "@/lib/plan";
import { MAX_PER_WEEK } from "@/lib/planner";
import { emptyState } from "@/lib/state";
import type { AppState } from "@/lib/types";
import { kgToLb, lbToKg } from "@/lib/units";
import { buildDairyFreeSql, buildLibrary } from "../scripts/build-library.mjs";

const read = (file: string) => readFileSync(path.resolve(import.meta.dirname, "..", file), "utf8");
const KEYS = ["kcal", "protein", "carbs", "fat", "fiber"] as const;
type Macros = Record<(typeof KEYS)[number], number>;
type Item = Macros & { name: string; amount: number; unit: string; grams: number; fdc_id: number };
interface Recipe { id: string; name: string; servings: number; ingredients: Item[]; per_serving: Macros }
interface Food { name: string; fdc_id: number; per_100g: Macros; source: string }
const { meals: recipes, foods } = JSON.parse(read("docs/food/dairy-free-additions.json")) as { meals: Recipe[]; foods: Food[] };
const earlier = ["recipe-library", "vegetarian-additions"].map((f) => JSON.parse(read(`docs/food/${f}.json`)) as { meals: Recipe[]; foods?: Food[] });
const known = earlier.flatMap((f) => f.meals.flatMap((r) => r.ingredients));
const added = recipes.map((r) => libraryMeal(r.id)!);

describe("the dairy-free vegetarian meals", () => {
  it("add up from USDA values, food by food", () => {
    expect(recipes).toHaveLength(17);
    expect(new Set(MEALS.map((m) => m.name)).size).toBe(MEALS.length);
    for (const f of foods) expect(f.source).toBe(`https://fdc.nal.usda.gov/food-details/${f.fdc_id}/nutrients`);
    const table = [...foods, ...earlier.flatMap((f) => f.foods ?? [])];
    for (const r of recipes) {
      for (const i of r.ingredients) {
        const fresh = table.find((f) => f.name === i.name);
        const same = known.filter((k) => k.name === i.name).sort((a, b) => b.grams - a.grams)[0];
        expect(!!fresh || !!same, i.name).toBe(true);
        expect(i.fdc_id, i.name).toBe((fresh ?? same).fdc_id);
        for (const k of KEYS) expect(Math.abs(i[k] - (fresh ? fresh.per_100g[k] / 100 : same[k] / same.grams) * i.grams), `${r.name}: ${i.name} ${k}`).toBeLessThanOrEqual(0.5);
      }
      for (const k of KEYS) expect(Math.abs(r.ingredients.reduce((sum, i) => sum + i[k], 0) / r.servings - r.per_serving[k]), `${r.name} ${k}`).toBeLessThanOrEqual(0.0502);
      const { kcal, protein, carbs, fat } = r.per_serving;
      const atwater = 4 * protein + 4 * carbs + 9 * fat;
      expect(Math.abs(kcal - atwater), r.name).toBeLessThanOrEqual(Math.max(0.15 * atwater, 25));
    }
  });
  it("suit a vegetarian who avoids dairy, and bring protein", () => {
    for (const m of added) {
      expect(isMeatless(m) && mealIsPlannable(m, ["dairy"]), m.name).toBe(true);
      expect((m.proteinG / m.calories) * 100, m.name).toBeGreaterThanOrEqual(6.5);
      for (const i of m.ingredients) expect(storeAmount(foodAmount(i)).qty, i.name).toBeGreaterThan(0);
      const minutes = m.steps.flatMap((s) => (/^Meanwhile/.test(s) ? [] : [...s.matchAll(/(?:\d+ to )?(\d+) minutes?/g)].map((x) => Number(x[1]))));
      expect(minutes.reduce((a, b) => a + b, 0), m.name).toBeLessThanOrEqual(m.prepMinutes);
      expect(JSON.stringify(m)).not.toMatch(/vegan|parmesan|safe to eat|—/i);
    }
    const breakfasts = (dislikes: string[]) => mealsForSlot("breakfast", { dietPreference: "vegetarian" }, dislikes).length;
    expect(breakfasts(["dairy"])).toBeGreaterThanOrEqual(6);
    expect(breakfasts(["dairy", "eggs"])).toBeGreaterThanOrEqual(2);
    expect(breakfasts(["dairy", "tofu_soy"])).toBeGreaterThanOrEqual(3);
  });
  it("keep tofu and soy off a meat eater's plan", () => {
    for (const slot of ["breakfast", "snack"] as const) {
      const names = mealsForSlot(slot, { dietPreference: "everything" }, ["dairy"]).map((m) => m.name);
      expect(names.length).toBeGreaterThan(3);
      expect(names.filter((name) => /tofu|soy/i.test(name))).toEqual([]);
    }
  });
  it("come from the research file, in the migration too", () => {
    expect(read("supabase/migrations/117_dairy_free_meals.sql").replace(/\r/g, "")).toBe(buildDairyFreeSql(buildLibrary()));
  });
});

const woman = { sex: "female", age: 45, heightCm: 165.1, startWeightKg: lbToKg(180), goalWeightKg: lbToKg(160), activityLevel: "light", dietPreference: "vegetarian", mealsPerDay: 3, units: "imperial" } as const;
const small = { ...woman, age: 60, heightCm: 157, startWeightKg: lbToKg(150), goalWeightKg: lbToKg(135) } as const;
const man = { ...woman, sex: "male", age: 30, heightCm: 189, startWeightKg: lbToKg(235), goalWeightKg: lbToKg(205), activityLevel: "moderate" } as const;
const made = (answers: DemoQuizAnswers, foodDislikes: string[], start: string): AppState => {
  const s = applyLocalQuiz(emptyState(), answers, start, false, "user-1", { foodDislikes });
  if (typeof s === "string") throw new Error(s);
  return { ...s, access: "paid" };
};

describe("protein of at least 0.8 g per lb", () => {
  // [who, answers, avoids, share of days that must reach it]
  it.each([
    ["vegetarian", woman, [], 0.98], ["vegetarian without dairy", woman, ["dairy"], 0.98], ["vegetarian without gluten", woman, ["gluten"], 0.95],
    ["vegetarian without eggs", woman, ["eggs"], 0.9], ["vegetarian without soy", woman, ["tofu_soy"], 0.85],
    ["small vegetarian", small, [], 0.98], ["small vegetarian without dairy", small, ["dairy"], 0.98], ["two meals, without dairy", { ...woman, mealsPerDay: 2 }, ["dairy"], 0.95],
    ["man without dairy", man, ["dairy"], 1], ["meat eater without dairy", { ...woman, dietPreference: "everything" }, ["dairy"], 1],
  ] as [string, DemoQuizAnswers, string[], number][])("%s", (_, answers, avoids, share) => {
    const { calorieTarget, proteinFloorG } = calcTargets(answers);
    const least = PROTEIN_BAND_MIN * Math.min(kgToLb(answers.startWeightKg), kgToLb(answers.goalWeightKg));
    const grams: number[] = [];
    for (let n = 0; n < 8; n++) {
      const s = made(answers, avoids, addDays("2026-12-29", 4 * n));
      for (const day of s.plan) {
        const eaten = computeDayMacros(day, calorieTarget, proteinFloorG);
        grams.push(eaten.proteinG);
        expect(Math.abs(eaten.calories - calorieTarget), day.date).toBeLessThanOrEqual(75);
      }
      for (let week = 0; week < 4; week++) {
        const ids = s.plan.slice(week * 7, week * 7 + 7).flatMap((d) => d.meals.map((m) => m.mealId));
        expect(Math.max(...ids.map((id) => ids.filter((x) => x === id).length))).toBeLessThanOrEqual(MAX_PER_WEEK);
      }
      s.plan.forEach((day, i) => { for (const m of day.meals) if (!m.batchRole && s.plan[i + 1]) expect(s.plan[i + 1].meals.some((x) => x.slot === m.slot && x.mealId === m.mealId), `${day.date} ${m.mealId}`).toBe(false); });
    }
    expect(grams.reduce((a, b) => a + b, 0) / grams.length).toBeGreaterThanOrEqual(least);
    expect(grams.filter((g) => g >= least).length / grams.length).toBeGreaterThanOrEqual(share);
  });
});

describe("the smallest plans after I ate something else", () => {
  const eater = { ...small, dietPreference: "everything" } as const;
  it.each([["1,350", eater, 0], ["1,380", { ...eater, age: 58, heightCm: 160, startWeightKg: lbToKg(155), goalWeightKg: lbToKg(140) }, 0], ["1,350 vegetarian", small, 30]] as [string, DemoQuizAnswers, number][])("%s: the day still fits, on at least half a serving", (_, answers, most) => {
    const s = made(answers, [], "2026-12-29");
    const { calorieTarget, proteinFloorG } = calcTargets(answers);
    let misses = 0;
    for (const { date, meals } of s.plan) for (const { slot } of meals) for (const { id } of ESTIMATES) {
      const day = ateSomethingElse(s, date, slot, { orderId: id }).plan.find((d) => d.date === date)!;
      expect(Math.min(...day.meals.map((m) => m.portion!)), `${date} ${slot} ${id}`).toBeGreaterThanOrEqual(0.5);
      expect(day.meals).toHaveLength(meals.length);
      const off = computeDayMacros(day, calorieTarget, proteinFloorG).calories - calorieTarget;
      if (Math.abs(off) <= 75) continue;
      misses++;
      // What is left: a whole restaurant plate eaten as a snack, on top of three meals.
      expect([slot, id], date).toEqual(["snack", "est_large"]);
      expect(off).toBeGreaterThan(0);
    }
    expect(misses).toBeLessThanOrEqual(most);
    expect(getMeal(s.plan[0].meals[0].mealId).calories).toBeGreaterThan(0);
  });
});
