import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { CALORIE_FLOOR } from "@/lib/calc";
import { FAST_FOOD } from "@/lib/data/library";
import { rebuildUpcomingPlan } from "@/lib/demoPlan";
import { buildGroceryList, splitPantryStaples } from "@/lib/groceries";
import { ateSomethingElse, groceryItems, planNewRecipe, setEaten, undoOffPlan } from "@/lib/kitchen";
import { normalizeCustomRecipes, parseRecipeText } from "@/lib/logic/customRecipes";
import { splitIngredientList } from "@/lib/logic/ingredientLine";
import { isQuick, mealsForSlot } from "@/lib/mealPool";
import { ESTIMATES } from "@/lib/offPlan";
import { getMeal, setCustomMeals } from "@/lib/plan";
import { dayPortions, swapDayNote } from "@/lib/portions";
import { swapOutSlow } from "@/lib/quickPlan";
import { dayKcal } from "@/lib/rebalance";
import { emptyState } from "@/lib/state";
import { isAppState } from "@/lib/storage/validate";
import { fromEntries, toEntries } from "@/lib/sync";
import type { AppState, DailyPlan, Ingredient, MealSlot } from "@/lib/types";
import { person, START, type DietPreference } from "./foodState";

const read = (path: string) => readFileSync(path, "utf8");
const STYLES: DietPreference[] = ["everything", "beef_lover", "chicken_lover", "vegetarian"];

/** The other meals that got another size or another dish. */
function changed(before: AppState, after: AppState, date: string, slot: MealSlot) {
  const { calorieTarget, proteinFloorG } = before.targets!;
  const [a, b] = [before, after].map((s) => s.plan.find((d) => d.date === date)!);
  const [pa, pb] = [a, b].map((d) => dayPortions(d, calorieTarget, proteinFloorG));
  return a.meals.filter((m) => m.slot !== slot).filter((m) => b.meals.find((x) => x.slot === m.slot)!.mealId !== m.mealId || Math.abs(pa[m.slot].portion - pb[m.slot].portion) > 1e-6).map((m) => m.slot);
}

describe("the protein note", () => {
  const day = person().plan[0];
  const { calorieTarget } = person().targets!;
  const swapped: DailyPlan = { ...day, meals: day.meals.map((m) => (m.slot === "snack" ? { ...m, originalMealId: person().plan[1].meals.find((x) => x.slot === "snack")!.mealId } : m)) };
  const portions = dayPortions(swapped, calorieTarget, 0);
  const proteinG = swapped.meals.reduce((sum, m) => sum + getMeal(m.mealId).proteinG * portions[m.slot].portion, 0);
  it("says nothing on target or less than half a gram short, and speaks from 1 g", () => {
    for (let short = -1; short <= 6; short += 0.1) {
      const note = swapDayNote(swapped, calorieTarget, proteinG + short) ?? "";
      expect(note, String(short)).not.toMatch(/about (?:-?0|-\d+) g/);
      if (short < 0.45) expect(note).not.toContain("protein");
    }
  });
});

describe("eating something else changes as little as it can", () => {
  const big = [...ESTIMATES, ...FAST_FOOD].filter((o) => o.calories >= 900);
  it("touches one later meal when one is enough, for every size of order and eating style", () => {
    let one = 0, all = 0;
    for (const style of STYLES) {
      const s = person({ style });
      for (const order of [...ESTIMATES, ...FAST_FOOD]) {
        for (let d = 0; d < 6; d += 3) {
          const date = s.plan[d].date;
          const next = ateSomethingElse(s, date, "lunch", { orderId: order.id });
          const n = changed(s, next, date, "lunch").length;
          const kcal = dayKcal(next.plan[d], s.targets!.calorieTarget);
          expect(kcal).toBeLessThanOrEqual(s.targets!.calorieTarget + 75.001);
          expect(kcal).toBeGreaterThanOrEqual(CALORIE_FLOOR.female - 0.001);
          all++;
          if (n <= 1) one++;
        }
      }
    }
    expect(one / all).toBeGreaterThan(0.6);
  });
  it("leaves breakfast already eaten alone and never swaps every meal for a large lunch", () => {
    for (const style of STYLES) {
      const s = setEaten(person({ style }), START, "breakfast", true);
      for (const order of big) {
        const next = ateSomethingElse(s, START, "lunch", { orderId: order.id });
        const swaps = next.plan[0].meals.filter((m, i) => m.mealId !== s.plan[0].meals[i].mealId);
        expect(changed(s, next, START, "lunch")).not.toContain("breakfast");
        // Down to half servings the day is so full that a second lighter dish is what makes it fit.
        const lastResort = next.plan[0].meals.some((m) => m.portion! < 0.75);
        if (!lastResort && dayKcal(next.plan[0], s.targets!.calorieTarget) <= s.targets!.calorieTarget + 75) expect(swaps.length, `${style} ${order.id}`).toBeLessThanOrEqual(1);
      }
    }
  });
  it("changes nothing when the order has the calories of the planned meal", () => {
    const s = person();
    const { calorieTarget, proteinFloorG } = s.targets!;
    const portions = dayPortions(s.plan[0], calorieTarget, proteinFloorG);
    const kcal = getMeal(s.plan[0].meals.find((m) => m.slot === "lunch")!.mealId).calories * portions.lunch.portion;
    const lunch = getMeal(s.plan[0].meals.find((m) => m.slot === "lunch")!.mealId);
    const same = FAST_FOOD.find((o) => Math.abs(o.calories - kcal) < 20 && o.proteinG >= lunch.proteinG * portions.lunch.portion);
    expect(same).toBeDefined();
    if (same) expect(changed(s, ateSomethingElse(s, START, "lunch", { orderId: same.id }), START, "lunch")).toEqual([]);
  });
  it("never puts a meatless dish or a disliked food on a meat eater's plate", () => {
    const s = person({ dislikes: ["salmon"] });
    for (const order of big) for (const m of ateSomethingElse(s, START, "lunch", { orderId: order.id }).plan[0].meals.filter((x) => x.slot === "dinner")) {
      expect(mealsForSlot("dinner", s.profile!, s.foodDislikes).some((meal) => meal.id === m.mealId)).toBe(true);
    }
  });
});

describe("undoing it later", () => {
  const large = ESTIMATES[2].id;
  it("puts the whole day back, also after a reload and a sync", () => {
    const s = { ...person(), stock: {} };
    const ate = ateSomethingElse(s, START, "lunch", { orderId: large });
    const reloaded = JSON.parse(JSON.stringify(ate)) as AppState;
    expect(isAppState(reloaded)).toBe(true);
    const synced = fromEntries(toEntries(reloaded), reloaded);
    const back = undoOffPlan(synced, START, "lunch");
    expect(back.plan[0]).toEqual(s.plan[0]);
    expect(back.offPlan?.[START]).toBeUndefined();
  });
  it("keeps what was eaten since, and the other meal eaten off plan", () => {
    const s = person();
    let next = ateSomethingElse(s, START, "breakfast", { orderId: ESTIMATES[0].id });
    next = ateSomethingElse(next, START, "lunch", { orderId: large });
    next = setEaten(next, START, "snack", true);
    const back = undoOffPlan(next, START, "breakfast");
    const at = (slot: MealSlot) => back.plan[0].meals.find((m) => m.slot === slot)!;
    expect(at("breakfast")).toMatchObject({ eaten: false, mealId: s.plan[0].meals[0].mealId });
    expect(at("breakfast").fastFoodOrderId).toBeUndefined();
    expect(at("lunch")).toMatchObject({ eaten: true, fastFoodOrderId: large });
    expect(at("snack").eaten).toBe(true);
    const both = undoOffPlan(back, START, "lunch");
    // The snack is the one they really ate, also when it was traded in after the lunch.
    const ate = next.plan[0].meals.find((m) => m.slot === "snack")!.mealId;
    expect(both.plan[0].meals.map((m) => m.mealId)).toEqual(s.plan[0].meals.map((m) => (m.slot === "snack" ? ate : m.mealId)));
    expect(both.plan[0].meals.filter((m) => m.eaten).map((m) => m.slot)).toEqual(["snack"]);
  });
  it("gives food back to the kitchen", () => {
    const s = { ...person(), stock: {} };
    const eaten = setEaten(s, START, "lunch", true);
    const back = undoOffPlan(ateSomethingElse(eaten, START, "lunch", { orderId: large }), START, "lunch");
    expect(back.plan[0]).toEqual(eaten.plan[0]);
    expect(back.stock).toEqual(eaten.stock);
  });
  it("still puts the meal back on another device", () => {
    const s = person();
    const ate = ateSomethingElse(s, START, "lunch", { orderId: large });
    const elsewhere = fromEntries(toEntries(ate), { ...emptyState(), access: "paid" });
    const lunch = undoOffPlan(elsewhere, START, "lunch").plan[0].meals.find((m) => m.slot === "lunch")!;
    expect(lunch).toMatchObject({ eaten: false, mealId: s.plan[0].meals.find((m) => m.slot === "lunch")!.mealId });
    expect(lunch.fastFoodOrderId).toBeUndefined();
  });
});

describe("cook once, eat twice", () => {
  const pairs = (s: AppState) => s.plan.flatMap((d) => d.meals.filter((m) => m.batchRole).map((m) => `${d.dayNumber}${m.batchRole}`));
  const whole = (s: AppState) => {
    for (const [i, d] of s.plan.entries()) for (const m of d.meals) {
      if (m.batchRole === "cook") expect(s.plan[i + 1].meals.find((x) => x.slot === "lunch")).toMatchObject({ mealId: m.mealId, batchRole: "leftover", batchFromDay: d.dayNumber });
      if (m.batchRole === "leftover") expect(s.plan[i - 1].meals.find((x) => x.slot === "dinner")).toMatchObject({ mealId: m.mealId, batchRole: "cook" });
    }
  };
  it("never leaves half a pair behind when eating off plan, and undo brings the pair back", () => {
    const s = person();
    const cook = s.plan.find((d) => d.meals.some((m) => m.batchRole === "cook"))!;
    const next = s.plan[cook.dayNumber];
    for (const [date, slot] of [[cook.date, "dinner"], [cook.date, "lunch"], [next.date, "lunch"], [next.date, "breakfast"]] as const) {
      const ate = ateSomethingElse(s, date, slot, { orderId: ESTIMATES[2].id });
      whole(ate);
      if (slot !== "breakfast" && !(slot === "lunch" && date === cook.date)) expect(pairs(ate).length).toBe(pairs(s).length - 2);
      const back = undoOffPlan(ate, date, slot);
      expect(back.plan).toEqual(s.plan);
    }
  });
  it("keeps pairs whole when quick meals are turned on", () => {
    const s = person();
    const made = rebuildUpcomingPlan(s, START, { ...s.profile!, quickMeals: true });
    if (typeof made !== "string") whole(swapOutSlow(made, START));
  });
});

describe("turning on quick meals", () => {
  it("replaces every slow meal still to come, swapped ones included", () => {
    for (const style of STYLES) {
      const s = person({ style });
      const slowIds = (["lunch", "dinner"] as const).map((slot) => mealsForSlot(slot, s.profile!, []).filter((m) => m.prepMinutes >= 40)[0]);
      const start: AppState = { ...s, plan: s.plan.map((d, i) => (i ? d : { ...d, meals: d.meals.map((m) => {
        const slow = slowIds[["lunch", "dinner"].indexOf(m.slot)];
        return slow ? { ...m, mealId: slow.id, swapCount: 1 } : m;
      }) })) };
      const profile = { ...s.profile!, quickMeals: true };
      const made = rebuildUpcomingPlan(start, START, profile);
      if (typeof made === "string") throw new Error(made);
      const next = swapOutSlow(made, START);
      for (const [i, day] of next.plan.entries()) {
        for (const m of day.meals) expect(mealsForSlot(m.slot, profile, []).map((x) => x.id), `${style} ${day.date} ${m.slot}`).toContain(m.mealId);
        if (day.meals.some((m, n) => m.mealId !== made.plan[i].meals[n].mealId)) expect(Math.abs(swappedKcal(day, s.targets!) - s.targets!.calorieTarget), `${style} ${day.date}`).toBeLessThanOrEqual(75);
        expect(new Set(day.meals.map((m) => m.mealId)).size).toBe(day.meals.length);
      }
      expect(next.plan[0].meals.filter((m) => m.slot === "dinner" || m.slot === "lunch").every((m) => isQuick(getMeal(m.mealId)) || getMeal(m.mealId).prepMinutes < 40)).toBe(true);
    }
  });
  it("keeps a slow meal that was already eaten, and does nothing without the filter", () => {
    const s = person();
    const slow = mealsForSlot("lunch", s.profile!, []).filter((m) => m.prepMinutes >= 40)[0];
    const ate: AppState = { ...s, profile: { ...s.profile!, quickMeals: true }, plan: s.plan.map((d, i) => (i ? d : { ...d, meals: d.meals.map((m) => (m.slot === "lunch" ? { ...m, mealId: slow.id, eaten: true } : m)) })) };
    expect(swapOutSlow(ate, START).plan[0].meals.find((m) => m.slot === "lunch")!.mealId).toBe(slow.id);
    expect(swapOutSlow(s, START)).toBe(s);
  });
});

/** As the screen shows the day: portions that also mind the protein. */
function swappedKcal(day: DailyPlan, { calorieTarget, proteinFloorG }: { calorieTarget: number; proteinFloorG: number }) {
  const portions = dayPortions(day, calorieTarget, proteinFloorG);
  return day.meals.reduce((sum, m) => sum + getMeal(m.mealId).calories * portions[m.slot].portion, 0);
}

const saved = (text: string) => normalizeCustomRecipes([{ id: "cr-00000001-abc", ...parseRecipeText(text), slot: "dinner", source: "paste", portionMultiplier: 1, createdAt: "2027-01-01T00:00:00.000Z", updatedAt: "2027-01-01T00:00:00.000Z" }])[0];

describe("a pasted recipe on the grocery list", () => {
  const FOODS = ["onion", "carrots", "cumin", "broth"];
  it("lists every ingredient, however the recipe is laid out", () => {
    for (const text of [
      "Carrot soup\nServes 4\nIngredients\n1 onion\n2 carrots\n1 tsp cumin\n4 cups chicken broth\nSteps\nSimmer.",
      "Carrot soup\n1 onion, diced, 2 carrots, 1 tsp cumin, 4 cups chicken broth\nSimmer for 30 minutes.",
      "Carrot soup: 1 onion, 2 carrots, 1 tsp cumin, 4 cups chicken broth. Simmer for 30 minutes.",
      "Carrot soup\nIngredients: 1 onion, 2 carrots, cumin, 4 cups chicken broth\nDirections: Simmer.",
    ]) {
      const recipe = saved(text);
      const state = { ...person(), customRecipes: [recipe], recipePlanMode: "mix" as const };
      setCustomMeals([recipe], []);
      const planned = planNewRecipe(state, recipe.id, START)!;
      const items = [0, 1].flatMap((week) => groceryItems(planned.state, week, START)).filter((i) => i.mealIds.includes(recipe.id));
      const { mains, staples } = splitPantryStaples(items);
      for (const food of FOODS) expect([...mains, ...staples].some((i) => i.name.toLowerCase().includes(food)), `${food} in ${text}`).toBe(true);
      expect(staples.map((i) => i.name)).toContain("Cumin");
      setCustomMeals([], []);
    }
    // Grouped, but on the screen without a tap.
    expect(read("components/groceries/PantryStaples.tsx")).toContain("startOpen");
  });
  it("splits lists and leaves single ingredients alone", () => {
    expect(splitIngredientList("1 tsp each cumin and coriander")).toEqual(["1 tsp cumin", "1 tsp coriander"]);
    expect(splitIngredientList("1 tsp cumin, chili powder and oregano")).toHaveLength(3);
    for (const line of ["1 onion, finely diced", "1,500 g potatoes", "1 (15 oz) can beans, drained, rinsed", "2 cups half and half", "1 tsp salt and pepper", "1. Chop 1 onion, 2 carrots", "Add 1 onion, 2 carrots", "8 oz mac and cheese"]) expect(splitIngredientList(line), line).toEqual([line]);
  });
  it("keeps long names and foods that open with a cooking word", () => {
    const d = parseRecipeText("Rice bowl\n1 can low sodium fire roasted diced tomatoes with green chiles\n2 tbsp brown rice vinegar\n8 oz top round steak\nCook the rice for 20 minutes.");
    expect(d.ingredients.map((i) => i.name)).toEqual(["low sodium fire roasted diced tomatoes with green chiles", "brown rice vinegar", "top round steak"]);
    expect(d.steps).toEqual(["Cook the rice for 20 minutes."]);
  });
});

describe("one line for one food", () => {
  const listOf = (ingredients: Pick<Ingredient, "name" | "qty" | "unit">[]) => {
    const text = `Shake\nServes 1\nIngredients\n${ingredients.map((i) => `${i.qty} ${i.unit} ${i.name}`).join("\n")}\nSteps\nBlend.`;
    const recipe = saved(text);
    setCustomMeals([recipe], []);
    const day: DailyPlan = { dayNumber: 1, date: START, meals: [{ slot: "dinner", mealId: recipe.id, originalMealId: recipe.id, swapCount: 0, eaten: false }] };
    const items = buildGroceryList([day], 0, {}, () => 1500);
    setCustomMeals([], []);
    return items;
  };
  it("adds protein powder up in tubs, whatever it is called", () => {
    for (const name of ["protein powder", "whey protein", "vanilla protein powder", "chocolate whey protein powder", "whey protein isolate"]) {
      const items = listOf([{ name, qty: 1, unit: "scoop" }, { name: "vanilla whey protein powder", qty: 1, unit: "scoop" }]);
      expect(items.map((i) => [i.name, i.unit]), name).toEqual([["Vanilla whey protein powder", "tub (2 lb)"]]);
    }
  });
  it("adds up the other near doubles", () => {
    const pairs: [string, string, string, string][] = [["ground cumin", "tsp", "cumin", "tsp"], ["mayo", "tbsp", "light mayonnaise", "tbsp"], ["chicken stock", "cup", "chicken broth", "cup"], ["black beans", "can", "canned black beans", "cup"], ["low-fat Greek yogurt", "cup", "Greek yogurt", "cup"]];
    for (const [a, ua, b, ub] of pairs) expect(listOf([{ name: a, qty: 1, unit: ua }, { name: b, qty: 1, unit: ub }]), `${a} + ${b}`).toHaveLength(1);
  });
});

describe("waiting for consent", () => {
  it("sends nothing to the account until consent is recorded", () => {
    const store = read("lib/store.tsx");
    const sync = store.slice(store.indexOf("const syncNow = useCallback"), store.indexOf("const run = async"));
    expect(sync).toMatch(/if \(awaitingConsent\.current\) \{\s+lastSyncBlock\.current = "consent";\s+return false;/);
    expect(store).toContain("awaitingConsent.current = !!user && access.consented === false;");
    expect(store.slice(store.indexOf("markConsented: ()"), store.indexOf("markConsented: ()") + 120)).toContain("awaitingConsent.current = false");
  });
});
