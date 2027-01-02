import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ReadyState } from "@/components/layout/AppScreen";
import { BatchPill } from "@/components/meals/BatchPill";
import { MealDetails } from "@/components/meals/MealDetails";
import { RecipeReview } from "@/components/meals/RecipeImportReview";
import { isBatchable, markBatches, pairSplit, withoutBatch } from "@/lib/batch";
import { calcTargets, CALORIE_FLOOR } from "@/lib/calc";
import { targetsOn } from "@/lib/checkin";
import { composePlan, replaceMeal } from "@/lib/composePlan";
import { MEALS } from "@/lib/data/library";
import { addDays, daysBetween } from "@/lib/dates";
import { swapOutDisliked } from "@/lib/dislikedPlan";
import { swapOutSlow } from "@/lib/quickPlan";
import { buildGroceryList } from "@/lib/groceries";
import { ateSomethingElse, planEatingOut, putMeal, setEaten, undoChange } from "@/lib/kitchen";
import { keepLivedDays } from "@/lib/livedPlan";
import { customRecipeToMeal, emptyRecipeDraft, normalizeCustomRecipes, parseRecipeText, servingsUnclear, SLOT_SHARE, withServings, type RecipeDraft } from "@/lib/logic/customRecipes";
import { foodAmount } from "@/lib/logic/storeFoods";
import { getMeal } from "@/lib/plan";
import { bestSplitCount, dishKind, formatScaleFreeQty, portionStepText, splitSummary, type Eater } from "@/lib/portionCues";
import { dayPortions } from "@/lib/portions";
import { mealFromRow } from "@/lib/server/library";
import { isEntry, isAppState } from "@/lib/storage/validate";
import { fromEntries, toEntries } from "@/lib/sync";
import type { AppState, DailyPlan, DietPreference } from "@/lib/types";
import { person, START } from "./foodState";

const text = (node: Parameters<typeof renderToStaticMarkup>[0]) =>
  renderToStaticMarkup(node).replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");
const cue = (name: string, qty: number, unit = "oz") => formatScaleFreeQty({ name, unit }, qty);
const cooks = (plan: DailyPlan[]) => plan.filter((d) => d.meals.some((m) => m.slot === "dinner" && m.batchRole === "cook"));
const at = (plan: DailyPlan[], dayNumber: number, slot: string) => plan[dayNumber - 1].meals.find((m) => m.slot === slot)!;
const roles = (plan: DailyPlan[], dayNumber: number) => [at(plan, dayNumber, "dinner").batchRole, at(plan, dayNumber + 1, "lunch").batchRole];

describe("amounts without a scale", () => {
  it("never shows a bare or decimal weight, for all 255 meals at every size", () => {
    expect(MEALS).toHaveLength(255);
    for (const meal of MEALS) for (const i of meal.ingredients) for (const times of [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3.25, meal.recipeServings!]) {
      const said = cue(i.name, i.qty * times, i.unit);
      const label = `${meal.name}: ${i.name} ${i.qty * times} ${i.unit} → ${said}`;
      expect(said, label).not.toMatch(/\d\.\d|NaN|undefined|Infinity/);
      expect(said, label).not.toMatch(/^(about )?[\d¼⅓½⅔¾⅛]+ ?(oz|g|lb)\b/);
      expect(said.trim(), label).not.toBe("");
    }
  });
  it("uses packs, palms, cups and counts", () => {
    expect([4, 5, 8, 11, 16].map((oz) => cue("93/7 lean ground beef", oz))).toEqual([
      "¼ of a 1 lb pack (about 4 oz)", "⅓ of a 1 lb pack (about 5 oz)", "½ of a 1 lb pack (about 8 oz)", "⅔ of a 1 lb pack (about 11 oz)", "1 whole 1 lb pack",
    ]);
    expect(cue("93/7 lean ground beef", 6.5)).toMatch(/^a little (over|under) .+ of a 1 lb pack \(about 7 oz\)$/);
    expect([5, 10].map((oz) => cue("Boneless skinless chicken breast", oz))).toEqual(["1 palm-sized piece (about 5 oz)", "2 palm-sized pieces (about 10 oz)"]);
    expect(cue("Cooked chicken breast", 3.75)).toBe("¾ cup diced or shredded");
    expect(cue("Boneless skinless chicken thigh", 7)).toBe("2 boneless thighs (about 7 oz)");
    expect(cue("Atlantic salmon fillet", 6)).toBe("1 palm-sized fillet (about 6 oz)");
    expect(cue("Raw peeled shrimp", 5)).toBe("about 12–15 large shrimp");
    expect([5, 11].map((oz) => cue("Potatoes", oz))).toEqual(["1 small-medium potato (fist-sized)", "2 small-medium potatoes"]);
    expect([1, 1.5, 2].map((oz) => cue("Dry pasta", oz))).toEqual(["⅓ cup dry", "⅓ cup dry", "½ cup dry"]);
    expect(cue("Shredded cheddar cheese", 1)).toBe("¼ cup shredded");
    expect(cue("Deli ham", 2)).toBe("2 slices");
    expect(cue("Baked tortilla chips", 0.5)).toBe("a small handful");
  });
  it("knows the same foods in grams and pounds, and has an answer for foods it doesn't know", () => {
    expect(cue("Ground turkey", 1, "lb")).toBe("1 whole 1 lb pack");
    expect(cue("Lean ground beef", 113, "g")).toBe("¼ of a 1 lb pack (about 4 oz)");
    expect(cue("Baby spinach", 60, "g")).toBe("2 loose handfuls");
    for (const [name, qty, unit] of [["Dragon stew mix", 5.33, "oz"], ["Fresh parsley", 10, "g"], ["Mystery", 0.4, "g"], ["Jackfruit", 1.2, "lb"], ["Seitan", 200, "g"]] as const) {
      expect(cue(name, qty, unit), name).not.toMatch(/\d\.\d|^\d+ (oz|g|lb)/);
    }
  });
  it("leaves cups, spoons and counts in the units a recipe uses", () => {
    expect([cue("Rice", 0.75, "cup"), cue("Oil", 2, "tbsp"), cue("Garlic", 3, "clove"), cue("Eggs", 2, "count"), cue("Bread", 2, "slice"), cue("Beans", 0.5, "can"), cue("Salt", 1, "to taste")])
      .toEqual(["¾ cup", "2 tbsp", "3 cloves", "2", "2 slices", "½ can", "to taste"]);
    expect([cue("Rice", 0.667, "cup"), cue("Rice", 1.667, "cup"), cue("Rice", 0.42, "cup")]).toEqual(["⅔ cup", "1⅔ cups", "½ cup"]);
  });
});

/** What an add-on says it adds, from what the foods in it hold. */
const ANYTHING: Eater = { dislikes: [], diet: "everything" };
/** The tip for a dish of two portions that is this many calories short. */
const tip = (gap: number, eater: Eater | undefined = ANYTHING) => bestSplitCount(2, 1, 500, 500 + gap, eater).addOnHint;

const addOnKcal = (hint: string | null): number[] => {
  if (!hint) return [0];
  const number = (s: string) => [...s].reduce((sum, c) => sum + (({ "½": 0.5 } as Record<string, number>)[c] ?? Number(c)), 0);
  return hint.replace(/^Add |,? to get closer to today's target\.$/g, "").split(/, or |, /).map((option) => option.replace(/^or /, "").split(" and ").reduce((sum, food) => {
    const n = number(food.split(" ")[0]);
    return sum + n * (/rice|cups?$/.test(food) ? 205 : /tortilla/.test(food) ? 130 : 95);
  }, 0));
};

describe("how many equal portions", () => {
  it("lands on the meal's calories for every target and size, or says what to add", () => {
    let hints = 0;
    for (let target = 1350; target <= 2600; target += 50) for (const share of [0.25, 0.3, 0.42]) for (const size of [2, 4, 6, 8]) for (const kcal of [280, 350, 420, 510, 640, 780]) {
      const budget = target * share;
      const { splits, kcalPerPortion, addOnHint } = bestSplitCount(size, budget / kcal, kcal, budget, ANYTHING);
      const label = `${target} × ${share}, ${size} × ${kcal}: ${splits} of ${kcalPerPortion}`;
      expect(Number.isInteger(splits) && splits >= 2, label).toBe(true);
      // More than 12 only when 12 would still go over the calories, which are the hard limit.
      if (splits > 12) expect((size * kcal) / 12, label).toBeGreaterThan(budget + 75);
      expect(kcalPerPortion, label).toBeLessThanOrEqual(budget + 75.5);
      expect(!!addOnHint, label).toBe(budget - (size * kcal) / splits > 75);
      // One portion fewer would be further off, or over the limit.
      if (splits > 2) {
        const bigger = (size * kcal) / (splits - 1);
        expect(bigger > budget + 75 || Math.abs(bigger - budget) >= Math.abs((size * kcal) / splits - budget) - 1e-6, label).toBe(true);
      }
      for (const extra of addOnKcal(addOnHint)) expect(Math.abs((size * kcal) / splits + extra - budget), `${label} + ${addOnHint}`).toBeLessThanOrEqual(76);
      if (addOnHint) hints++;
    }
    expect(hints).toBeGreaterThan(0);
  });
  it("adds one more portion when the closest one is too big, also for a tray of 24", () => {
    expect(bestSplitCount(4, 1.5, 500, 600)).toMatchObject({ splits: 3, kcalPerPortion: 667, addOnHint: null });
    expect(bestSplitCount(4, 1.5, 530, 600)).toMatchObject({ splits: 4, kcalPerPortion: 530 });
    expect(bestSplitCount(24, 1, 200, 200)).toMatchObject({ splits: 18, kcalPerPortion: 267 });
    expect(tip(100)).toBe("Add ½ cup cooked rice, 1 whole-wheat tortilla, or 1 piece of fruit to get closer to today's target.");
    expect(tip(200)).toBe("Add 1 cup cooked rice, or 1 whole-wheat tortilla and 1 piece of fruit, to get closer to today's target.");
  });
  it("only tops up with food this person eats", () => {
    const without = (...dislikes: string[]): Eater => ({ dislikes, diet: "everything" });
    for (const word of ["gluten", "Gluten", "gluten-free", "wheat", "Celiac", "tortillas", "Whole wheat", "bread"]) {
      expect(tip(100, without(word)), word).toBe("Add ½ cup cooked rice or 1 piece of fruit to get closer to today's target.");
      expect(tip(200, without(word)), word).toBe("Add 1 cup cooked rice to get closer to today's target.");
    }
    expect(tip(100, without("Rice"))).toBe("Add 1 whole-wheat tortilla or 1 piece of fruit to get closer to today's target.");
    expect(tip(200, without("Rice"))).toBe("Add 1 whole-wheat tortilla and 1 piece of fruit to get closer to today's target.");
    expect(tip(100, without("fruits"))).toBe("Add ½ cup cooked rice or 1 whole-wheat tortilla to get closer to today's target.");
    expect(tip(100, without("rice", "gluten"))).toBe("Add 1 piece of fruit to get closer to today's target.");
    // Nothing left to name means no tip at all.
    for (const gap of [200, 400]) expect(tip(gap, without("rice", "gluten"))).toBeNull();
    for (const gap of [100, 200, 400]) expect(tip(gap, without("rice", "gluten", "fruit"))).toBeNull();
    expect(tip(400, without("fruit"))).toMatch(/^Add \S+ cups cooked rice to get closer/);
    // A dislike that has nothing to do with the tip leaves it whole.
    expect(tip(100, without("mushrooms", "fish_seafood", "dairy", "Cilantro", ""))).toBe(tip(100));
    // Not knowing whose plate it is, it says nothing.
    expect(bestSplitCount(2, 1, 500, 600).addOnHint).toBeNull();
    expect(splitSummary({ servings: 1, calories: 400, proteinG: 30, slot: "dinner" }, 500, without("gluten", "fruit")).addOnHint).toBe("Add ½ cup cooked rice to get closer to today's target.");
  });
  it("names nothing from an animal to a vegetarian", () => {
    for (let gap = 80; gap < 800; gap += 20) {
      const said = tip(gap, { dislikes: [], diet: "vegetarian" })!;
      expect(said).toMatch(/^Add .* to get closer to today's target\.$/);
      expect(said).not.toMatch(/chicken|beef|turkey|pork|ham|bacon|fish|tuna|salmon|shrimp|egg|milk|cheese|yogurt|butter|honey|whey/i);
    }
  });
  it("says that hand and cup sizes are estimates", () => {
    expect(text(createElement(MealDetails, { meal: MEALS[0] }))).toContain("Hand and cup sizes are estimates. Use a scale or measuring cups if you want exact amounts.");
  });
  it("never writes a fraction of a portion", () => {
    for (const meal of MEALS) for (const mode of ["one", "two", "batch"] as const) for (const n of [2, 3, 4, 5, 6, 8, 12]) {
      expect(portionStepText(meal, mode, n), meal.name).not.toMatch(/[¼⅓½⅔¾]|\d\.\d|undefined/);
    }
  });
});

describe("how to portion a dish", () => {
  const say = (name: string, mode: "one" | "two" | "batch", splits = 4, label?: string) => portionStepText({ name, steps: ["Cook."] }, mode, splits, label);
  it("fits the dish", () => {
    expect(say("Anything", "one")).toBe("Plate everything you made. This whole dish is your 1 meal.");
    expect(say("Ground Beef and Broccoli Skillet", "two", 2, "tomorrow's lunch")).toBe("Split the finished skillet evenly into 2 bowls. Eat 1 now and save 1 in the fridge for tomorrow's lunch.");
    expect(say("Classic Beef Lasagna", "batch", 6)).toBe("Cut the pan into 6 equal pieces (e.g. 2×3 for 6). Your meal is 1 piece.");
    expect(say("Classic Beef Chili", "batch", 5)).toBe("Ladle evenly into 5 bowls or containers. Your meal is 1 bowl.");
    expect(say("Sheet Pan Chicken and Vegetables", "batch", 4)).toBe("Divide the sheet pan into 4 equal sections. Your meal is 1 section.");
    expect(say("Beef Fried Rice", "batch", 3)).toBe("Divide evenly into 3 bowls. Your meal is 1 bowl.");
    expect(say("Chicken Tacos", "batch", 4)).toBe("Divide evenly into 4 equal portions. Your meal is 1 portion.");
    expect(portionStepText({ name: "Beef Chili", steps: [] }, "two", 2, "tomorrow's lunch", [4, 3])).toBe("Divide the finished pot into 7 equal scoops. Eat 4 now and save 3 in the fridge for tomorrow's lunch.");
  });
  it("only scoops what can be scooped", () => {
    const uneven = (name: string) => portionStepText({ name, steps: [] }, "two", 2, "tomorrow", [2, 3]);
    expect(uneven("Salisbury Steak with Mushroom Gravy")).toBe("Divide the finished dish into 5 equal parts. Eat 2 now and save 3 in the fridge for tomorrow.");
    expect(uneven("Sheet Pan Sausage")).toContain("5 equal sections");
    expect(uneven("Beef Lasagna")).toContain("5 equal pieces");
  });
  it("tells soups, pans and bowls apart by name first", () => {
    expect(["Lasagna Soup", "Stuffed Pepper Casserole", "Beef Stuffed Peppers", "Chicken Curry", "Homemade Hamburger Helper", "Baked Salmon with Potatoes", "Shepherd's Pie", "Steak Burrito Bowls"].map((name) => dishKind({ name, steps: [] })))
      .toEqual(["soup", "pan", "countable", "soup", "bowl", "plain", "pan", "bowl"]);
  });
});

describe("cook once, eat twice", () => {
  const styles: DietPreference[] = ["everything", "beef_lover", "chicken_lover", "vegetarian"];
  it("pairs about three dinners a week with the next day's lunch, and only dishes that reheat", () => {
    for (const style of styles) for (const goalLb of [140, 180]) {
      const s = person({ style, goalLb });
      const pairs = cooks(s.plan);
      for (let week = 0; week < 4; week++) {
        const count = pairs.filter((d) => Math.floor((d.dayNumber - 1) / 7) === week).length;
        expect(count >= 2 && count <= 3, `${style} week ${week + 1}: ${count}`).toBe(true);
      }
      expect(pairs.length, style).toBeGreaterThanOrEqual(10);
      for (const d of pairs) {
        const [dinner, lunch] = [at(s.plan, d.dayNumber, "dinner"), at(s.plan, d.dayNumber + 1, "lunch")];
        expect(dinner).toMatchObject({ batchRole: "cook", batchCount: 2 });
        expect(lunch).toMatchObject({ mealId: dinner.mealId, batchRole: "leftover", batchFromDay: d.dayNumber });
        const meal = getMeal(dinner.mealId);
        expect(meal.tags).not.toContain("no_cook");
        if (!/soup|chili|casserole|helper|hamburger steak/i.test(meal.name)) expect(meal.name).not.toMatch(/salad|sandwich|wrap|burger|quesadilla|taco/i);
      }
      const leftovers = s.plan.flatMap((d) => d.meals.filter((m) => m.batchRole === "leftover"));
      expect(leftovers).toHaveLength(pairs.length);
    }
    expect(MEALS.filter((m) => m.tags.includes("no_cook") || m.slot === "breakfast" || m.slot === "snack").some(isBatchable)).toBe(false);
  });
  it("buys exactly two plates for a pair", () => {
    const s = person();
    const target = () => s.targets!.calorieTarget;
    const cook = cooks(s.plan)[0];
    const next = s.plan[cook.dayNumber];
    const meal = getMeal(at(s.plan, cook.dayNumber, "dinner").mealId);
    // A list for only this pair: everything else is eaten out.
    const only = s.plan.map((d) => ({ ...d, meals: d.meals.map((m) => (m.mealId === meal.id && (d === cook || d === next) ? m : { ...m, fastFoodOrderId: "est_small" })) }));
    const plates = dayPortions(cook, target()).dinner.portion + dayPortions(next, target()).lunch.portion;
    const list = buildGroceryList(only, 0, {}, target);
    const bare = buildGroceryList(only.map((d) => ({ ...d, meals: d.meals.map(withoutBatch) })), 0, {}, target);
    expect(list).toEqual(bare);
    for (const i of meal.ingredients) {
      const need = foodAmount(i);
      const row = list.find((item) => item.food.key === need.key);
      const total = meal.ingredients.map(foodAmount).filter((x) => x.key === need.key).reduce((sum, x) => sum + x.qty, 0) * plates;
      if (row) expect(row.food.qty, i.name).toBeGreaterThanOrEqual(total * 0.9);
    }
    expect(list.length).toBeGreaterThan(0);
  });
  it("shares the two plates so both days keep their calories", () => {
    for (const style of styles) for (const startLb of [130, 180, 260]) {
      const s = person({ style, startLb, goalLb: startLb - 15 });
      const floor = CALORIE_FLOOR[s.profile!.sex];
      const on = (date: string) => targetsOn(s as ReadyState, date);
      for (const d of cooks(s.plan)) {
        const next = s.plan[d.dayNumber];
        const { savedPortion, shares } = pairSplit(s.plan, d, "dinner", on, floor)!;
        const kcalOf = (day: DailyPlan) => { const p = dayPortions(day, on(day.date).calorieTarget, on(day.date).proteinFloorG); return { p, kcal: day.meals.reduce((sum, m) => sum + getMeal(m.mealId).calories * p[m.slot].portion, 0) }; };
        const [a, b] = [kcalOf(d), kcalOf(next)];
        const each = getMeal(at(s.plan, d.dayNumber, "dinner").mealId).calories;
        const both = a.p.dinner.portion + savedPortion;
        const move = (both * shares[0]) / (shares[0] + shares[1]) - a.p.dinner.portion;
        for (const [day, kcal] of [[d, a.kcal + move * each], [next, b.kcal - move * each]] as const) {
          expect(Math.abs(kcal - on(day.date).calorieTarget)).toBeLessThanOrEqual(75.01);
          expect(kcal).toBeGreaterThanOrEqual(floor - 0.01);
        }
        expect(shares.every((n) => Number.isInteger(n) && n > 0)).toBe(true);
      }
      expect(pairSplit(s.plan, s.plan[0], "breakfast", on, floor)).toBeUndefined();
    }
  });

  const s = person();
  const day = cooks(s.plan)[0].dayNumber;
  const [tonight, tomorrow] = [addDays(START, day - 1), addDays(START, day)];
  const another = (slot: "lunch" | "dinner") => MEALS.find((m) => m.slot === slot && !s.plan.slice(0, 7).some((d) => d.meals.some((x) => x.mealId === m.id)))!.id;
  const cleared = (state: AppState) => {
    expect(roles(state.plan, day)).toEqual([undefined, undefined]);
    for (const m of [at(state.plan, day, "dinner"), at(state.plan, day + 1, "lunch")]) expect(Object.keys(m).filter((k) => k.startsWith("batch"))).toEqual([]);
  };
  it("clears both halves whichever one changes", () => {
    expect(roles(s.plan, day)).toEqual(["cook", "leftover"]);
    cleared(putMeal(s, tonight, "dinner", another("dinner")));
    cleared(putMeal(s, tomorrow, "lunch", another("lunch")));
    cleared(planEatingOut(s, tomorrow, "lunch", "est_medium"));
    cleared(ateSomethingElse(s, tonight, "dinner", { orderId: "est_medium" }));
    cleared(ateSomethingElse(s, tomorrow, "lunch", { mealId: another("lunch") }));
    // Swapping back to the same dish doesn't bring an old badge back.
    cleared(putMeal(putMeal(s, tonight, "dinner", another("dinner")), tonight, "dinner", at(s.plan, day, "dinner").mealId));
    const food = getMeal(at(s.plan, day, "dinner").mealId).ingredients[0].name;
    const disliked = swapOutDisliked({ ...s, foodDislikes: [food.toLowerCase()] }, START);
    if (at(disliked.plan, day, "dinner").mealId !== at(s.plan, day, "dinner").mealId) cleared(disliked);
    cleared(replaceMeal(s, at(s.plan, day, "dinner").mealId, START));
  });
  it("keeps other pairs, survives eating, and comes back with Undo", () => {
    const swapped = putMeal(s, tonight, "dinner", another("dinner"));
    expect(cooks(swapped.plan)).toHaveLength(cooks(s.plan).length - 1);
    expect(roles(setEaten(s, tonight, "dinner", true).plan, day)).toEqual(["cook", "leftover"]);
    expect(roles(undoChange(swapped, s, swapped, tonight).plan, day)).toEqual(["cook", "leftover"]);
  });
  it("never plans a leftover more than 3 days after it was cooked, whatever is changed", () => {
    const fresh = (plan: DailyPlan[], label: string) => {
      for (const [i, d] of plan.entries()) for (const m of d.meals) if (m.batchRole === "leftover") {
        const from = plan.find((x) => x.dayNumber === m.batchFromDay)!;
        const days = daysBetween(from.date, d.date);
        expect(days, `${label}, day ${i + 1}`).toBeGreaterThanOrEqual(1);
        expect(days, `${label}, day ${i + 1}`).toBeLessThanOrEqual(3);
        // "Last night" has to be true as well.
        expect(days, `${label}, day ${i + 1}`).toBe(1);
        expect(at(plan, from.dayNumber, "dinner"), label).toMatchObject({ mealId: m.mealId, batchRole: "cook" });
      }
    };
    fresh(s.plan, "new plan");
    const styles: DietPreference[] = ["everything", "chicken_lover", "vegetarian"];
    for (const style of styles) {
      const other = person({ style }).plan;
      for (let n = 0; n < 29; n++) fresh(keepLivedDays(s.plan, other, addDays(START, n), { diet: style }), `${style} rebuilt on day ${n + 1}`);
    }
    for (const d of s.plan.slice(0, 14)) for (const slot of ["lunch", "dinner"] as const) {
      const swapped = putMeal(s, d.date, slot, another(slot));
      fresh(swapped.plan, `${slot} swapped on ${d.date}`);
      fresh(ateSomethingElse(s, d.date, slot, { orderId: "est_medium" }).plan, `${slot} eaten out on ${d.date}`);
      fresh(undoChange(swapped, s, swapped, d.date).plan, `${slot} put back on ${d.date}`);
    }
    fresh(swapOutDisliked({ ...s, foodDislikes: ["rice", "beef"] }, START).plan, "dislikes");
    fresh(swapOutSlow({ ...s, profile: { ...s.profile!, quickMeals: true } }, START).plan, "quick meals");
    // Days that were moved apart, or saved with an old badge, lose the pair.
    for (const gap of [2, 4, 10]) {
      const moved = markBatches(s.plan.map((d) => (d.dayNumber > day ? { ...d, date: addDays(d.date, gap - 1) } : d)));
      fresh(moved, `moved ${gap} days`);
      expect(roles(moved, day)).toEqual([undefined, undefined]);
    }
    const stale = markBatches(s.plan.map((d) => (d.dayNumber === day + 1 ? { ...d, meals: d.meals.map((m) => (m.slot === "dinner" ? { ...m, batchRole: "leftover" as const, batchFromDay: 1 } : m)) } : d)));
    fresh(stale, "stale badge");
  });
  it("never calls a lunch a leftover when last night's dinner was already eaten as one plate", () => {
    let seen = 0;
    for (const style of ["everything", "beef_lover", "chicken_lover", "vegetarian"] as const) for (const startLb of [150, 180, 220]) {
      const other = person({ style, startLb, goalLb: startLb - 20 }).plan;
      for (const from of [s.plan, person({ style }).plan]) for (let n = 0; n < 28; n++) {
        const old = from.map((d, i) => (i <= n ? { ...d, meals: d.meals.map((m) => ({ ...m, eaten: true })) } : d));
        const kept = keepLivedDays(old, other, addDays(START, n), { diet: style });
        for (const i of [n, n + 1]) if (at(kept, i + 1, "lunch").batchRole === "leftover" && i > 0 && at(from, i, "dinner").batchRole !== "cook") seen++;
      }
    }
    expect(seen).toBe(0);
  });
  it("never leaves half a pair after a rebuild in the middle of one", () => {
    const fresh = person({ style: "chicken_lover" }).plan;
    for (let n = 0; n < 12; n++) {
      const kept = keepLivedDays(s.plan, fresh, addDays(START, n), { diet: "chicken_lover" });
      const [cook, left] = [cooks(kept).length, kept.flatMap((d) => d.meals).filter((m) => m.batchRole === "leftover").length];
      expect(cook, `day ${n + 1}`).toBe(left);
    }
  });
  it("puts a person's own recipe on a pair without a stale badge", () => {
    const [recipe] = normalizeCustomRecipes([{ id: "cr-00000001", title: "My stew", slot: "lunch", servings: 4, prepMinutes: 30, calories: 500, proteinG: 45, carbs: 30, fat: 20, fiber: 5, source: "manual", portionMultiplier: 1, createdAt: "2027-01-01T00:00:00.000Z", updatedAt: "2027-01-01T00:00:00.000Z", ingredients: [{ name: "Beef", qty: 2, unit: "lb", aisle: "meat_deli" }], steps: ["Cook."] }]);
    const { plan } = composePlan(s.profile!, s.targets!, { customRecipes: [recipe], recipePlan: { mode: "mix" } });
    expect(plan.some((d) => d.meals.some((m) => m.mealId === recipe.id && m.batchRole))).toBe(false);
    expect(cooks(plan)).toHaveLength(plan.flatMap((d) => d.meals).filter((m) => m.batchRole === "leftover").length);
  });
});

describe("plans and databases from before", () => {
  const s = person();
  const old: AppState = { ...s, plan: s.plan.map((d) => ({ ...d, meals: d.meals.map(withoutBatch) })) };
  it("loads a saved plan without pairs, and one with them", () => {
    expect(isAppState(JSON.parse(JSON.stringify(old)))).toBe(true);
    expect(isAppState(JSON.parse(JSON.stringify(s)))).toBe(true);
    const bad = JSON.parse(JSON.stringify(s)) as { plan: { meals: { batchRole?: string }[] }[] };
    bad.plan[0].meals[0].batchRole = "chef";
    expect(isAppState(bad)).toBe(false);
    const meal = getMeal(old.plan[0].meals[1].mealId);
    expect(text(createElement(MealDetails, { meal: { ...meal, recipeServings: undefined }, portion: 1.25 }))).toContain("How to portion");
  });
  it("sends the server only what it knows, and finds the pairs again on another device", () => {
    const entries = toEntries(s);
    for (const [key, value] of Object.entries(entries)) if (key.startsWith("meal:")) {
      expect(isEntry(key, value), key).toBe(true);
      expect(Object.keys(value as object).some((k) => k.startsWith("batch"))).toBe(false);
    }
    const there = fromEntries(JSON.parse(JSON.stringify(entries)) as typeof entries, { ...s, plan: [], profile: null, targets: null });
    expect(there.plan).toEqual(s.plan);
    const swapped = putMeal(s, s.plan[cooks(s.plan)[0].dayNumber - 1].date, "dinner", MEALS.find((m) => m.slot === "dinner" && !s.plan.slice(0, 8).some((d) => d.meals.some((x) => x.mealId === m.id)))!.id);
    expect(fromEntries(toEntries(swapped), { ...s, plan: [] }).plan).toEqual(JSON.parse(JSON.stringify(swapped.plan)));
  });
  it("marks nothing it shouldn't, and leaves an unchanged plan alone", () => {
    expect(markBatches(s.plan)).toBe(s.plan);
    expect(calcTargets(s.profile!).calorieTarget).toBe(s.targets!.calorieTarget);
  });
  it("reads a row without the servings column, and ignores a broken one", () => {
    const m = MEALS.find((x) => x.recipeServings === 6)!;
    const row = { id: m.id, name: m.name, slot: m.slot, protein: m.protein, prep_minutes: m.prepMinutes, calories: m.calories, protein_g: m.proteinG, carbs_g: m.carbs, fat_g: m.fat, fiber_g: m.fiber, tags: [], ingredients: m.ingredients, steps: m.steps };
    expect(mealFromRow(row)!.recipeServings).toBe(6);
    expect(mealFromRow({ ...row, recipe_servings: 8 })!.recipeServings).toBe(8);
    for (const broken of [0, 25, 2.5, "6", null]) expect(mealFromRow({ ...row, recipe_servings: broken })!.recipeServings).toBe(6);
    expect(mealFromRow({ ...row, id: "new-dish" })!.recipeServings).toBe(1);
  });
});

describe("the recipe on screen", () => {
  const chili = MEALS.find((m) => m.name === "Classic Beef Chili")!;
  it("opens a cooked pair on two plates and a plain dinner on one", () => {
    const pair = text(createElement(MealDetails, { meal: chili, portion: 1.25, batchRole: "cook", slotBudgetKcal: 500, pair: { savedPortion: 1.25, shares: [1, 1] } }));
    expect(pair).toContain("Ingredients for 2 plates");
    expect(pair).toContain("save 1 in the fridge for tomorrow's lunch.");
    expect(pair).toContain("Full batch (6)");
    const plain = text(createElement(MealDetails, { meal: chili, portion: 1.25 }));
    expect(plain).toContain("Ingredients for 1 plate");
    expect(plain).toContain("Plate everything you made.");
    expect(plain).toContain("No scale? Visual guide");
    expect(plain).not.toMatch(/\d\.\d+ (oz|cup|tbsp|tsp)/);
  });
  it("offers a full batch from three servings, and no choice for a dish made for one", () => {
    expect(text(createElement(MealDetails, { meal: { ...chili, recipeServings: 2 } }))).not.toContain("Full batch");
    expect(text(createElement(MealDetails, { meal: { ...chili, recipeServings: 1 } }))).not.toContain("2 (save 1)");
  });
  it("gives each choice the room its words need under 360px, where a third is narrower than Full batch", () => {
    const html = renderToStaticMarkup(createElement(MealDetails, { meal: chili }));
    const choices = html.match(/<button[^>]*role="radio"[^>]*>/g)!;
    expect(choices).toHaveLength(3);
    for (const choice of choices) expect(choice).toContain("max-[359px]:!flex-auto");
  });
  it("shows Legal's wording for the saved plate", () => {
    expect(text(createElement(BatchPill, { role: "cook" })).trim()).toBe("Cook 2 · save 1 for tomorrow Refrigerate the extra portion within 2 hours of cooking.");
    expect(text(createElement(BatchPill, { role: "leftover" })).trim()).toBe("Leftover from last night · reheat until steaming hot (165°F)");
  });
  it("shows a leftover with how to reheat it, and the recipe one tap away", () => {
    const html = renderToStaticMarkup(createElement(MealDetails, { meal: chili, batchRole: "leftover" }));
    expect(html).toContain("Leftover from last night (1 saved portion). Reheat until steaming hot (165°F). If it sat out more than 2 hours, throw it out.");
    expect(html).toContain('aria-expanded="false"');
  });
});

describe("an imported recipe", () => {
  const state = person() as ReadyState;
  const draft = (more: Partial<RecipeDraft>): RecipeDraft => ({
    ...emptyRecipeDraft("dinner"), title: "Big Pot of Stew", servings: 1, calories: 1600, proteinG: 120, carbs: 120, fat: 60, fiber: 20,
    ingredients: [{ name: "Ground beef", qty: 2, unit: "lb", aisle: "meat_deli" }], steps: ["Simmer."], tags: [], sourceType: "photo", confidence: 0.9, missingInfo: [], isRecipe: true, ...more,
  });
  const review = (d: Parameters<typeof RecipeReview>[0]["draft"], source: Parameters<typeof RecipeReview>[0]["source"] = "photo") =>
    text(createElement(RecipeReview, { state, draft: d, note: "", source, onClose: () => {}, onSave: async () => {} }));
  const NUDGE = "Servings weren't listed. Enter how many bowls or plates this recipe makes so we can size your portion.";

  it("asks when servings are missing or one serving is far too big, and shows the equal split", () => {
    for (const d of [draft({}), draft({ servings: 4, calories: 400, missingInfo: ["number of servings not stated"] })]) {
      const seen = review(d);
      expect(seen).toContain(NUDGE);
      expect(seen).toMatch(/Split this recipe into \d+ equal portions — eat 1 for dinner/);
      expect(seen).toMatch(/About \d+ kcal and \d+ g protein per portion\. Save the rest for later meals\./);
      expect(seen).not.toMatch(/servings? fits/);
    }
    expect(review(draft({ servings: 4, calories: 420 }))).not.toContain(NUDGE);
    expect(review(draft({ servings: 4, calories: 420, missingInfo: ["nutrition per serving not stated"] }))).not.toContain(NUDGE);
  });
  it("tops up a small recipe with what the person eats", () => {
    const small = draft({ calories: Math.round(state.targets.calorieTarget * SLOT_SHARE.dinner) - 200 });
    const seen = (foodDislikes: string[]) => text(createElement(RecipeReview, { state: { ...state, foodDislikes }, draft: small, note: "", source: "photo", onClose: () => {}, onSave: async () => {} }));
    expect(seen([])).toMatch(/tortilla.* to get closer to today's target\./);
    expect(seen(["gluten"])).toMatch(/cooked rice.* to get closer to today's target\./);
    expect(seen(["gluten"])).not.toContain("tortilla");
    expect(seen(["gluten", "rice", "fruit"])).not.toContain("closer to today's target");
  });
  it("shares the dish again once somebody says how many plates it makes", () => {
    expect(withServings(draft({}), 4)).toMatchObject({ servings: 4, calories: 400, proteinG: 30 });
    // The page said what one serving holds, so that stays.
    expect(withServings(draft({ sourceType: "website", servings: 1, calories: 450, missingInfo: ["number of servings not stated"] }), 4)).toMatchObject({ servings: 4, calories: 450 });
    const pasted = parseRecipeText("Turkey pot\n2 lb ground turkey\n2 cups rice\n1 can beans\nSimmer everything for 20 minutes.");
    expect(servingsUnclear(pasted)).toBe(true);
    const [four, eight] = [withServings(pasted, 4), withServings(pasted, 8)];
    expect(Math.abs(four.calories - 2 * eight.calories)).toBeLessThanOrEqual(2);
  });
  it("says how many equal portions, never a fraction of a serving", () => {
    expect(splitSummary({ servings: 4, calories: 400, proteinG: 30, slot: "dinner" }, 540)).toMatchObject({ title: "Split this recipe into 3 equal portions — eat 1 for dinner", detail: "About 533 kcal and 40 g protein per portion. Save the rest for later meals." });
    expect(splitSummary({ servings: 1, calories: 480, proteinG: 30, slot: "lunch" }, 500)).toMatchObject({ title: "This whole recipe is your lunch", addOnHint: null });
  });
  it("cooks the whole pot from the plan, at the amounts that were typed in", () => {
    const [recipe] = normalizeCustomRecipes([{ id: "cr-00000001", ...draft({ servings: 4, calories: 400 }), source: "photo", portionMultiplier: 1.25, createdAt: "2027-01-01T00:00:00.000Z", updatedAt: "2027-01-01T00:00:00.000Z" }]);
    const meal = customRecipeToMeal(recipe);
    expect(meal.recipeServings).toBe(4);
    expect(meal.ingredients[0].qty * (meal.recipeServings! / meal.servingScale!)).toBeCloseTo(2, 1);
  });
});
