import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyCycleAdaptation, previewCycleAdaptation } from "@/lib/adaptation";
import { keepAllergensOut } from "@/lib/allergyGuard";
import { calcTargets, CALORIE_FLOOR, expectedLbPerWeek, maxDeficit, paceDeficit } from "@/lib/calc";
import { targetsOn } from "@/lib/checkin";
import { MEALS } from "@/lib/data/meals";
import { allergenFacts, INGREDIENT_ALLERGENS } from "@/lib/data/recipeFacts";
import { addDays } from "@/lib/dates";
import { applyLocalQuiz, rebuildUpcomingPlan, refreshLaterWeeks } from "@/lib/demoPlan";
import { buildGroceryList, WEEK_COUNT } from "@/lib/groceries";
import { ALLERGEN_LABEL, ALLERGENS, allergensInText, allergyReasons, isSafeMeal, normalizeCustomAllergens, type Allergen } from "@/lib/logic/allergens";
import type { CustomRecipe } from "@/lib/logic/customRecipes";
import { explainNumbers } from "@/lib/logic/numbers";
import { emptyPersonal, fitOf, personalEntries, personalFromEntries, readPlanFit, type Personal } from "@/lib/logic/personal";
import { DEFAULT_STEP_BAND } from "@/lib/logic/personal";
import { rampedSteps, rampEnds, STEP_BANDS } from "@/lib/logic/stepRamp";
import { fadedScore, MAX_WEIGHT, MIN_WEIGHT, recordTap, weightOf } from "@/lib/logic/taste";
import { thinSlots } from "@/lib/mealFit";
import { generatePlan, getMeal, listSwapOptions, mealsForPlan, passesDietFilter, setCustomMeals, slotsFor } from "@/lib/plan";
import { mergeQuizOnSignIn } from "@/lib/quizMerge";
import { emptyState } from "@/lib/state";
import { isAppState, isEntry } from "@/lib/storage/validate";
import { fromEntries, toEntries } from "@/lib/sync";
import type { AppState, DailyPlan, DietPreference, UserProfile } from "@/lib/types";
import { kgToLb, lbToKg } from "@/lib/units";
import { applyWeeklyCheck, planCheckIn, weeklyCheck, weeklyNote, weeklyNoteText } from "@/lib/weekly";

const START = "2027-01-04";
const ANSWERS = {
  units: "imperial" as const, sex: "female" as const, age: 35, heightCm: 170, startWeightKg: lbToKg(200), goalWeightKg: lbToKg(160),
  activityLevel: "light" as const, dietPreference: "standard" as const, mealsPerDay: 3 as const,
};
type Ready = AppState & { profile: UserProfile; targets: NonNullable<AppState["targets"]> };
function planned(answers: Partial<typeof ANSWERS> | Record<string, unknown> = {}, personal: Partial<Personal> = {}, start = START): Ready {
  const made = applyLocalQuiz(emptyState(), { ...ANSWERS, ...answers } as typeof ANSWERS, start, false, "p", { personal: { ...emptyPersonal(), ...personal } });
  if (typeof made === "string") throw new Error(made);
  return { ...made, access: "paid" } as Ready;
}
/** Two weeks of weigh-ins losing `perWeek` pounds, with everything followed (or a share of it). */
function lived(state: Ready, perWeek: number, { days = 14, followed = 1, weighEvery = 1 } = {}): Ready {
  const from = kgToLb(state.profile.startWeightKg);
  const logs: AppState["logs"] = {};
  for (let i = 0; i <= days; i++) {
    const date = addDays(START, i);
    logs[date] = { date, stepsDone: i / days < followed, ...(i % weighEvery === 0 ? { weightKg: lbToKg(from - (perWeek * i) / 7) } : {}) } as AppState["logs"][string];
  }
  let n = 0;
  const plan = state.plan.map((d) => (d.date < addDays(START, days) ? { ...d, meals: d.meals.map((m) => ({ ...m, eaten: (n++ % 10) / 10 < followed })) } : d));
  return { ...state, logs, plan };
}
const DAY14 = addDays(START, 14);
const kcal = (s: Ready, date: string) => targetsOn(s, date).calorieTarget;

describe("pace", () => {
  it("aims for about 0.5, 1 and 1.5 lb a week", () => {
    const big = { ...ANSWERS, sex: "male" as const, startWeightKg: lbToKg(260) };
    expect(paceDeficit({ ...big, pace: "gentle" })).toBe(250);
    expect(paceDeficit({ ...big, pace: "faster" })).toBe(750);
    expect(paceDeficit(big)).toBe(paceDeficit({ ...big, pace: "steady" }));
    expect([450, 500]).toContain(paceDeficit(big));
    expect((["gentle", "steady", "faster"] as const).map((p) => expectedLbPerWeek(p, lbToKg(260)))).toEqual([0.5, 1, 1.5]);
  });

  it("never aims past 1% of body weight a week, and never below the floors", () => {
    for (const sex of ["female", "male"] as const) for (const lb of [95, 110, 130, 150, 200, 300, 400]) for (const pace of ["gentle", "steady", "faster"] as const) for (const activityLevel of ["sedentary", "very"] as const) {
      const kg = lbToKg(lb);
      const t = calcTargets({ ...ANSWERS, sex, startWeightKg: kg, goalWeightKg: kg * 0.8, pace, activityLevel });
      expect(t.calorieTarget).toBeGreaterThanOrEqual(CALORIE_FLOOR[sex]);
      expect(expectedLbPerWeek(pace, kg)).toBeLessThanOrEqual(lb * 0.01 + 1e-9);
      if (!t.floorApplied) expect(t.tdee - t.calorieTarget).toBeLessThanOrEqual(maxDeficit(kg) + 6);
    }
    expect(CALORIE_FLOOR).toEqual({ female: 1350, male: 1600 });
  });
});

describe("weekly adjustment", () => {
  const big = { sex: "male", startWeightKg: lbToKg(260), goalWeightKg: lbToKg(200), heightCm: 183 };

  it("moves up by at most 100 when losing too fast, logs it and says so", () => {
    const s = lived(planned(big), 3);
    const after = applyWeeklyCheck(s, DAY14) as Ready;
    const [change] = after.personal.weekly!.changes;
    expect(change).toMatchObject({ date: DAY14, from: kcal(s, DAY14), to: kcal(s, DAY14) + 100, reason: "too_fast" });
    expect(kcal(after, addDays(DAY14, 1))).toBe(change.to);
    expect(weeklyNoteText(weeklyNote(after, DAY14)!)).toContain("We nudged your calories up 100 because you're losing faster than planned.");
    expect(isAppState(after)).toBe(true);
    // Nothing logged was touched.
    expect(after.logs).toEqual(s.logs);
    expect(after.plan).toEqual(s.plan);
  });

  it("moves down by at most 100 when losing too slowly", () => {
    const s = lived(planned(big), 0);
    const after = applyWeeklyCheck(s, DAY14) as Ready;
    expect(kcal(after, addDays(DAY14, 1))).toBe(kcal(s, DAY14) - 100);
    expect(weeklyNoteText(weeklyNote(after, DAY14)!)).toContain("down 100");
  });

  it("never changes twice within a week, and closes the note for good", () => {
    let s = applyWeeklyCheck(lived(planned(big), 0), DAY14) as Ready;
    for (let i = 0; i < 7; i++) expect((s = applyWeeklyCheck(s, addDays(DAY14, i)) as Ready).personal.weekly!.changes).toHaveLength(1);
    const closed = { ...s, personal: { ...s.personal, weekly: { ...s.personal.weekly!, noteClosed: DAY14 } } };
    expect(weeklyNote(closed, DAY14)).toBeNull();
    expect(weeklyNote(s, addDays(DAY14, 7))).toBeNull();
  });

  it("holds steady with fewer than 3 weigh-ins, under 60% followed, or on track", () => {
    const why = (s: Ready) => { const r = weeklyCheck(s, DAY14); return r.kind === "hold" ? r.why : r.kind; };
    expect(why(lived(planned(big), 0, { weighEvery: 5 }))).toBe("few_weigh_ins");
    expect(why({ ...lived(planned(big), 0), logs: {} })).toBe("few_weigh_ins");
    expect(why(lived(planned(big), 0, { followed: 0.4 }))).toBe("not_followed");
    expect(why(lived(planned(big), 0, { followed: 0.7 }))).toBe("change");
    expect(why(lived(planned(big), 1))).toBe("on_track");
    // Two weigh-ins is one too few, three is enough.
    const s = lived(planned(big), 0);
    const only = (n: number) => ({ ...s, logs: Object.fromEntries(Object.entries(s.logs).map(([d, l]) => [d, d > addDays(DAY14, -7) && d <= addDays(DAY14, -n) ? { ...l, weightKg: undefined } : l])) }) as Ready;
    expect(why(only(2))).toBe("few_weigh_ins");
    expect(why(only(3))).toBe("change");
    // Too little to judge by does not use up the week.
    const few = only(2);
    expect(applyWeeklyCheck(few, DAY14)).toBe(few);
  });

  it("stays above the floor and the 1% limit however long somebody stalls", () => {
    for (const sex of ["female", "male"] as const) for (const pace of ["gentle", "steady", "faster"] as const) for (const lb of [150, 200, 320]) {
      let s = planned({ sex, pace, heightCm: 165, startWeightKg: lbToKg(lb), goalWeightKg: lbToKg(lb - 25) });
      s = lived(s, 0, { days: 28 });
      for (let i = 0; i < 29; i++) {
        const today = addDays(START, i);
        const before = kcal(s, addDays(today, 1));
        s = applyWeeklyCheck(s, today) as Ready;
        const now = kcal(s, addDays(today, 1));
        expect(Math.abs(now - before)).toBeLessThanOrEqual(100);
        if (now === before) continue;
        expect(now).toBeGreaterThanOrEqual(CALORIE_FLOOR[sex]);
        expect(calcTargets(s.profile).tdee - now).toBeLessThanOrEqual(maxDeficit(s.profile.startWeightKg) + 1);
      }
      const { changes } = s.personal.weekly ?? { changes: [] };
      changes.slice(1).forEach((c, i) => expect(c.date >= addDays(changes[i].date, 7)).toBe(true));
    }
  });

  it("leaves people who are at goal or maintaining alone", () => {
    const s = lived(planned({ ...big, goalWeightKg: lbToKg(260) }), 0);
    expect(weeklyCheck(s, DAY14)).toEqual({ kind: "hold", why: "not_losing" });
  });

  it("no longer also asks about calories in the old check-in or moves twice at month end", () => {
    const s = lived(planned(big), 0, { days: 28 });
    expect(["lower_calories", "raise_calories"]).not.toContain(planCheckIn(s, DAY14)?.kind);
    const end = addDays(START, 28);
    const weekly = applyWeeklyCheck(s, end) as Ready;
    expect(weekly.personal.weekly!.changes).toHaveLength(1);
    const next = previewCycleAdaptation(weekly, addDays(end, 1));
    expect(Math.abs(next!.after.calorieTarget - kcal(weekly, addDays(end, 1)))).toBe(0);
    const applied = applyCycleAdaptation(weekly, addDays(end, 1))!;
    expect(applied.logs).toEqual(weekly.logs);
  });
});

describe("step ramp", () => {
  it("starts 1,000 above today's level and climbs 750 a week to the goal", () => {
    const usual = { band: "under_3k" as const, since: START };
    const at = (week: number) => rampedSteps(usual, 8000, addDays(START, week * 7));
    expect([0, 1, 2, 3].map(at)).toEqual([3000, 3750, 4500, 5250]);
    expect(at(60)).toBe(8000);
    expect(rampedSteps(usual, 8000, addDays(rampEnds(usual, 8000), -1))).toBeLessThan(8000);
    expect(rampedSteps(usual, 8000, rampEnds(usual, 8000))).toBe(8000);
    expect(rampedSteps(null, 8000, START)).toBe(8000);
  });

  it("never asks for fewer steps than they walk, and a custom goal wins", () => {
    for (const band of STEP_BANDS) for (const activityLevel of ["sedentary", "light", "moderate", "very"] as const) {
      const s = planned({ activityLevel }, { usualSteps: { band, since: START } });
      let last = 0;
      for (let i = 0; i < 30; i++) {
        const now = targetsOn(s, addDays(START, i)).stepTarget;
        expect(now).toBeGreaterThanOrEqual(last);
        if (last) expect(now - last).toBeLessThanOrEqual(1000);
        last = now;
      }
      const custom = planned({ activityLevel, dailyStepTarget: 6200 }, { usualSteps: { band, since: START } });
      expect(targetsOn(custom, START).stepTarget).toBe(6200);
    }
    expect(Object.keys(DEFAULT_STEP_BAND)).toHaveLength(4);
  });
});

const DIETS: DietPreference[] = ["standard", "no_pork", "vegetarian", "microwave_only"];
const pairs = ALLERGENS.flatMap((a, i) => [[a], ...ALLERGENS.slice(i + 1).map((b) => [a, b])]) as Allergen[][];
const custom = (id: string, title: string, ingredients: string[], slot: CustomRecipe["slot"] = "dinner"): CustomRecipe => ({
  id, title, slot, servings: 1, prepMinutes: 10, calories: 500, proteinG: 40, carbs: 40, fat: 15, fiber: 5, source: "manual", portionMultiplier: 1,
  ingredients: ingredients.map((name) => ({ name, quantity: 1, unit: "cup", aisle: "pantry" })), steps: ["Cook"], createdAt: "2027-01-01T00:00:00.000Z", updatedAt: "2027-01-01T00:00:00.000Z",
}) as unknown as CustomRecipe;

/** Checked against the ingredient facts, not against the filter being tested. */
function carries(mealId: string, allergens: readonly Allergen[]): string[] {
  const names = getMeal(mealId).ingredients.map((i) => i.name);
  if (mealId.startsWith("cr-")) return allergensInText([getMeal(mealId).name, ...names].join(" | ")).filter((a) => allergens.includes(a));
  const { contains, may, unlisted } = allergenFacts(names);
  return [...allergens.filter((a) => contains.includes(a) || may.includes(a)), ...unlisted];
}
const noneIn = (plan: DailyPlan[], allergens: readonly Allergen[]) => {
  for (const d of plan) for (const m of d.meals) expect(carries(m.mealId, allergens), `${m.mealId} for ${allergens}`).toEqual([]);
};

describe("allergies", () => {
  it("knows every ingredient of every recipe", () => {
    const names = new Set(MEALS.flatMap((m) => m.ingredients.map((i) => i.name)));
    expect([...names].filter((n) => !INGREDIENT_ALLERGENS[n])).toEqual([]);
    for (const m of MEALS) {
      expect(m.allergenTags, m.id).toBeDefined();
      expect([1, 2, 3]).toContain(m.costTier);
      // Words in the ingredient list never name an allergen the tags miss.
      expect(allergensInText(m.ingredients.map((i) => i.name).join(" | ")).filter((a) => !m.allergenTags!.includes(a)), `${m.id} ${m.name}`).toEqual([]);
    }
  });

  const recipes = [custom("cr-shrimp", "Shrimp tacos", ["Shrimp", "Corn tortillas"]), custom("cr-peanut", "Satay bowl", ["Rice", "Peanut butter"], "lunch"), custom("cr-plain", "Chicken and rice", ["Chicken breast", "Rice"])];

  it("never appear in meals, swaps, favorites, own recipes or groceries, for any one or two allergens", () => {
    for (const diet of DIETS) for (const allergies of pairs) {
      const personal = { ...emptyPersonal(), allergies };
      const fit = fitOf(personal, START);
      setCustomMeals(recipes);
      const input = { ...ANSWERS, dietPreference: diet, startDate: START };
      const favorites = MEALS.map((m) => m.id);
      const plan = generatePlan(input, mealsForPlan(recipes), favorites, { favoriteMealIds: favorites, foodDislikes: [], foodLikes: ["peanut", "shrimp"], fit });
      noneIn(plan, allergies);
      for (const day of plan.slice(0, 7)) for (const m of day.meals) {
        const options = { favoriteMealIds: favorites, foodDislikes: [], foodLikes: [], fit };
        const swaps = listSwapOptions(day, m.slot, input, mealsForPlan(recipes), options);
        for (const s of swaps) expect(carries(s.id, allergies)).toEqual([]);
      }
      const bad = new Set(Object.entries(INGREDIENT_ALLERGENS).filter(([, f]) => allergies.some((a) => f.contains?.includes(a) || f.may?.includes(a))).map(([n]) => n.toLowerCase()));
      for (let week = 0; week < WEEK_COUNT; week++) for (const item of buildGroceryList(plan, week, {}, () => 1800, personal)) expect(bad.has(item.name.toLowerCase()), item.name).toBe(false);
    }
  });

  it("hold through the quiz, protein top-ups, rebuilds, refreshes and every allergen at once", () => {
    for (const allergies of [["dairy", "eggs"], ["wheat", "soy"], ["peanuts", "tree_nuts", "sesame"], [...ALLERGENS]] as Allergen[][]) for (const dietPreference of ["standard", "no_pork"]) {
      const made = applyLocalQuiz(emptyState(), { ...ANSWERS, dietPreference } as typeof ANSWERS, START, false, "p", { personal: { ...emptyPersonal(), allergies } });
      // Refusing is allowed. Serving an allergen is not.
      if (typeof made === "string") { expect(made).toBe("no_meals"); continue; }
      noneIn(made.plan, allergies);
      const rebuilt = rebuildUpcomingPlan(made, addDays(START, 2), { ...made.profile!, mealsPerDay: 2 });
      if (typeof rebuilt !== "string") noneIn(rebuilt.plan, allergies);
      noneIn(refreshLaterWeeks(made, START).plan, allergies);
    }
  });

  it("takes unsafe meals out of a plan that already has them, but keeps history", () => {
    const s = planned();
    const today = addDays(START, 3);
    const eaten = { ...s, plan: s.plan.map((d) => (d.date <= today ? { ...d, meals: d.meals.map((m, i) => ({ ...m, eaten: i === 0 })) } : d)) };
    for (const allergies of pairs) {
      const safe = keepAllergensOut({ ...eaten, personal: { ...emptyPersonal(), allergies } }, today);
      noneIn(safe.plan.filter((d) => d.date > today), allergies);
      expect(safe.plan.filter((d) => d.date < today)).toEqual(eaten.plan.filter((d) => d.date < today));
      expect(safe.plan[3].meals.filter((m) => m.eaten)).toEqual(eaten.plan[3].meals.filter((m) => m.eaten));
      expect(isAppState(safe)).toBe(true);
    }
    expect(keepAllergensOut(eaten, today)).toBe(eaten);
    const order = { ...s, personal: { ...emptyPersonal(), allergies: ["dairy" as const] }, plan: s.plan.map((d) => ({ ...d, meals: d.meals.map((m) => ({ ...m, fastFoodOrderId: "x" })) })) };
    expect(keepAllergensOut(order, START).plan.flatMap((d) => d.meals).some((m) => m.fastFoodOrderId)).toBe(false);
  });

  it("block typed-in allergies, by name and by group", () => {
    const rice = MEALS.find((m) => m.ingredients.some((i) => /rice/i.test(i.name)))!;
    expect(isSafeMeal(rice, { allergies: [], customAllergens: ["rice"] })).toBe(false);
    for (const [term, group] of [["milk", "dairy"], ["cashews", "tree_nuts"], ["shrimp", "shellfish"], ["gluten", "wheat"]] as const) {
      for (const m of MEALS.filter((x) => x.allergenTags!.includes(group))) expect(isSafeMeal(m, { allergies: [], customAllergens: [term] }), `${term} ${m.name}`).toBe(false);
    }
    expect(normalizeCustomAllergens(["Kiwi, mango", " kiwi "])).toEqual(["Kiwi", "mango"]);
    expect(allergyReasons({ ...rice, id: "cr-x", ingredients: [], allergenTags: undefined }, { allergies: ["fish"], customAllergens: [] })).not.toEqual([]);
  });

  it("read the person's own recipes without crying wolf on lookalikes", () => {
    const found = (t: string) => allergensInText(t);
    expect(found("Eggplant with nutmeg and coconut milk")).toEqual([]);
    expect(found("Peanut butter")).toEqual(["peanuts"]);
    expect(found("Almond milk")).toEqual(["tree_nuts"]);
    expect(found("Greek yogurt | Tahini")).toEqual(["dairy", "sesame"]);
    expect(found("Soy sauce")).toEqual(["wheat", "soy"]);
    expect(found("Worcestershire sauce")).toContain("fish");
  });

  it("say when a slot has little left", () => {
    expect(thinSlots(MEALS, slotsFor(3), emptyPersonal())).toEqual([]);
    const thin = thinSlots(MEALS.filter((m) => passesDietFilter(m, "vegetarian")), slotsFor(3), { allergies: [...ALLERGENS], customAllergens: [] });
    expect(thin.length).toBeGreaterThan(0);
  });

  it("lists every recipe's tags for review", () => {
    const label = (list: readonly Allergen[]) => list.map((a) => ALLERGEN_LABEL[a]).join(", ") || "None";
    const rows = MEALS.map((m) => {
      const { contains, may } = allergenFacts(m.ingredients.map((i) => i.name));
      return { m, contains, may: may.filter((a) => !contains.includes(a)) };
    });
    const depends = Object.entries(INGREDIENT_ALLERGENS).filter(([, f]) => f.may?.length);
    const text = [
      "# Allergen tags to review", "",
      "Made by `UPDATE_ALLERGENS=1 npx vitest run tests/personalization.test.ts` from `lib/data/recipeFacts.ts`. A test fails when this list is out of date.", "",
      `${MEALS.length} recipes, all tagged. "Depends on brand" means the ingredient is often made with or near the allergen, so we block the meal too.`, "",
      `## Not certain: ${rows.filter((r) => r.may.length).length} recipes`, "", "| Recipe | Depends on brand |", "| --- | --- |",
      ...rows.filter((r) => r.may.length).map((r) => `| ${r.m.name} (${r.m.id}) | ${label(r.may)} |`), "",
      "## Ingredients behind that", "", "| Ingredient | Depends on brand |", "| --- | --- |", ...depends.map(([n, f]) => `| ${n} | ${label(f.may!)} |`), "",
      "## All recipes", "", "| Recipe | Contains | Minutes | Cost tier |", "| --- | --- | --- | --- |",
      ...rows.map((r) => `| ${r.m.name} (${r.m.id}) | ${label(r.contains)} | ${r.m.prepMinutes} | ${r.m.costTier} |`), "",
    ].join("\n");
    const file = "docs/allergen-review.md";
    if (process.env.UPDATE_ALLERGENS) writeFileSync(file, text);
    expect(existsSync(file) && readFileSync(file, "utf8").replace(/\r\n/g, "\n")).toBe(text);
  });
});

describe("cooking time, budget and meals per day", () => {
  it("changes what is picked without ever leaving a slot empty", () => {
    const meals = (p: Partial<Personal>, answers = {}) => planned(answers, p).plan.flatMap((d) => d.meals);
    const minutes = (p: Partial<Personal>) => { const all = meals(p); return all.reduce((n, m) => n + getMeal(m.mealId).prepMinutes, 0) / all.length; };
    const cost = (p: Partial<Personal>) => { const all = meals(p); return all.reduce((n, m) => n + getMeal(m.mealId).costTier!, 0) / all.length; };
    expect(minutes({ cookTime: 5 })).toBeLessThan(minutes({ cookTime: 15 }));
    expect(minutes({ cookTime: 15 })).toBeLessThan(minutes({ cookTime: 30 }));
    expect(cost({ budget: "tight" })).toBeLessThan(cost({ budget: "normal" }));
    expect(cost({ budget: "normal" })).toBeLessThan(cost({ budget: "flexible" }));
    for (const cookTime of [5, 15, 30] as const) for (const budget of ["tight", "normal", "flexible"] as const) for (const dietPreference of DIETS) for (const snack of [true, false]) for (const mealsPerDay of [2, 3]) {
      const s = planned({ dietPreference, mealsPerDay }, { cookTime, budget, snack });
      for (const d of s.plan) expect(d.meals).toHaveLength(mealsPerDay + Number(snack));
    }
  });

  it("keeps older plans on their snack until they say otherwise", () => {
    expect(planned().plan[0].meals.map((m) => m.slot)).toContain("snack");
    expect(planned({}, { snack: false }).plan[0].meals.map((m) => m.slot)).toEqual(["breakfast", "lunch", "dinner"]);
  });
});

describe("learning from taps", () => {
  it("weighs taps, fades them and never reaches zero", () => {
    let t = recordTap({}, "m01", "swapped_away", START);
    expect(weightOf(t.m01.s)).toBeLessThan(1);
    expect(recordTap(t, "m01", "swap_undone", START)).toEqual({});
    expect(fadedScore(t.m01, addDays(START, 30))).toBeCloseTo(-0.5);
    expect(weightOf(fadedScore(t.m01, addDays(START, 365)))).toBeCloseTo(1, 1);
    for (let i = 0; i < 50; i++) t = recordTap(t, "m01", "swapped_away", START);
    expect(weightOf(t.m01.s)).toBeGreaterThanOrEqual(MIN_WEIGHT);
    let up = {} as ReturnType<typeof recordTap>;
    for (let i = 0; i < 50; i++) up = recordTap(up, "m02", i % 2 ? "eaten" : "favorite", START);
    expect(weightOf(up.m02.s)).toBeGreaterThan(2);
    expect(weightOf(up.m02.s)).toBeLessThanOrEqual(MAX_WEIGHT);
  });

  it("shows swapped-away meals less and eaten ones more, over a year of plans", () => {
    const count = (taste: Personal["taste"], id: string) => {
      let n = 0;
      // Budget is set so that both sides use the weighted draw.
      for (let i = 0; i < 12; i++) n += planned({}, { taste, budget: "flexible" }, addDays(START, i * 7)).plan.flatMap((d) => d.meals).filter((m) => m.mealId === id).length;
      return n;
    };
    const dinners = MEALS.filter((m) => m.slot === "dinner" && passesDietFilter(m, "standard")).slice(0, 5);
    let less = 0, same = 0, more = 0;
    for (const { id } of dinners) {
      same += count({}, id);
      less += count({ [id]: { s: -3, on: addDays(START, 77) } }, id);
      more += count({ [id]: { s: 3, on: addDays(START, 77) } }, id);
    }
    expect(less).toBeLessThan(same);
    expect(less).toBeGreaterThan(0);
    expect(more).toBeGreaterThan(same);
  });

  it("re-picks only weeks that aren't shopped for, and keeps swaps", () => {
    const s = planned();
    const id = s.plan[20].meals[2].mealId;
    const learned = { ...s, personal: { ...s.personal, taste: recordTap({}, id, "swapped_away", START) } };
    const next = refreshLaterWeeks(learned, START);
    expect(next.plan.slice(0, 7)).toEqual(s.plan.slice(0, 7));
    const shopped = refreshLaterWeeks({ ...learned, groceryChecks: { "2:eggs": true } }, START);
    expect(shopped.plan.slice(14, 21)).toEqual(s.plan.slice(14, 21));
    expect(isAppState(next)).toBe(true);
  });
});

describe("saving personal answers", () => {
  const full: Personal = {
    allergies: ["dairy", "sesame"], customAllergens: ["kiwi"], usualSteps: { band: "3_6k", since: START }, cookTime: 5, budget: "tight", snack: false,
    weekly: { checkedOn: DAY14, changes: [{ date: DAY14, from: 1800, to: 1700, reason: "too_slow", actualLb: 0.1, expectedLb: 1 }] }, moreClosed: true, taste: { m01: { s: 1.5, on: START } },
  };

  it("round trips through sync entries that the server accepts", () => {
    const entries = personalEntries(full);
    for (const [k, v] of Object.entries(entries)) {
      expect(isEntry(k, v), k).toBe(true);
      expect(k).toMatch(/^(personal|taste):[A-Za-z0-9_-]{1,64}$/);
    }
    expect(personalFromEntries(entries)).toEqual(full);
    expect(personalEntries(emptyPersonal())).toEqual({});
    for (const [k, v] of [["personal:allergies", ["cats"]], ["personal:snack", "yes"], ["personal:other", 1], ["taste:m01", { s: 99, on: START }], ["personal:usualSteps", { band: "x", since: START }]] as const) expect(isEntry(k, v), k).toBe(false);
    const s = { ...planned(), personal: full };
    expect(fromEntries(toEntries(s), emptyState()).personal).toEqual(full);
  });

  it("keeps logs, water, workouts and eaten meals through every kind of rebuild", () => {
    const today = addDays(START, 5);
    const s = lived(planned({}, { snack: true }), 1, { days: 5 });
    s.logs[today] = { ...s.logs[today], waterOz: 40 } as AppState["logs"][string];
    s.plan[5].meals[0].eaten = true;
    s.plan[5].meals.at(-1)!.eaten = true; // the snack, which the new plan has no slot for
    for (const personal of [full, { ...full, allergies: ["eggs" as const], customAllergens: [] }]) {
      const next = rebuildUpcomingPlan(s, today, { ...s.profile, mealsPerDay: 2, pace: "faster" }, { personal });
      if (typeof next === "string") throw new Error(next);
      expect(next.logs).toEqual(s.logs);
      expect(next.workoutLogs).toEqual(s.workoutLogs);
      expect(next.plan.slice(0, 5)).toEqual(s.plan.slice(0, 5));
      for (const m of s.plan[5].meals.filter((x) => x.eaten)) expect(next.plan[5].meals).toContainEqual(m);
      expect(next.planId).not.toBe(s.planId);
      expect(isAppState(next)).toBe(true);
    }
  });

  it("keeps earned calories when only food answers change", () => {
    const s = applyWeeklyCheck(lived(planned({ sex: "male", startWeightKg: lbToKg(260), heightCm: 183 }), 0), DAY14) as Ready;
    const next = rebuildUpcomingPlan(s, addDays(DAY14, 1), s.profile, { personal: { ...s.personal, allergies: ["fish"] } }) as Ready;
    expect(kcal(next, addDays(DAY14, 1))).toBe(kcal(s, addDays(DAY14, 1)));
  });

  it("carries this device's allergies into an existing account", () => {
    const account = planned();
    const device = planned({}, { allergies: ["eggs"], customAllergens: ["kiwi"] });
    const merged = mergeQuizOnSignIn(account, device);
    expect(merged.personal.allergies).toEqual(["eggs"]);
    expect(merged.personal.customAllergens).toEqual(["kiwi"]);
  });

  it("reads what the plan server is sent strictly", () => {
    expect(readPlanFit(undefined)).toBeTruthy();
    expect(readPlanFit(JSON.parse(JSON.stringify({ ...fitOf(full, START), usualSteps: "3_6k" })))).toMatchObject({ allergies: ["dairy", "sesame"], usualSteps: "3_6k" });
    for (const bad of [5, [], { allergies: ["cats"] }, { ...fitOf(full, START), allergies: "dairy" }]) expect(readPlanFit(bad)).toBeNull();
  });
});

describe("why these numbers", () => {
  const value = (s: ReturnType<typeof explainNumbers>, id: string) => Number(s.find((x) => x.id === id)?.value.replace(/[^\d−]/g, "").replace("−", "-") ?? 0);

  it("adds up to the target people see", () => {
    for (const sex of ["female", "male"]) for (const lb of [150, 190, 260]) for (const pace of ["gentle", "steady", "faster"]) {
      const s = planned({ sex, pace, startWeightKg: lbToKg(lb), goalWeightKg: lbToKg(lb - 20), heightCm: 168 }, { usualSteps: { band: "under_3k", since: START } });
      const steps = explainNumbers(s, START);
      const floor = value(steps, "floor");
      const sum = floor || value(steps, "burn") + value(steps, "deficit");
      expect(Math.abs(sum - value(steps, "calories"))).toBeLessThanOrEqual(6);
      expect(value(steps, "calories")).toBe(targetsOn(s, START).calorieTarget);
      expect(value(steps, "steps")).toBe(targetsOn(s, START).stepTarget);
    }
  });

  it("explains weekly changes, custom steps and maintaining", () => {
    const s = applyWeeklyCheck(lived(planned({ sex: "male", startWeightKg: lbToKg(260), heightCm: 183 }), 0), DAY14) as Ready;
    expect(value(explainNumbers(s, addDays(DAY14, 1)), "learned")).toBe(-100);
    expect(explainNumbers(planned({ dailyStepTarget: 7000 }), START).at(-1)!.text).toContain("saved in your settings");
    expect(explainNumbers(planned({ goalWeightKg: ANSWERS.startWeightKg }), START).some((x) => x.title === "Nothing taken off")).toBe(true);
  });
});
