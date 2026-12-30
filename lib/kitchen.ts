import { CALORIE_FLOOR } from "./calc";
import { markBatches } from "./batch";
import { targetsOn } from "./checkin";
import { addDays, daysBetween } from "./dates";
import { getFastFood } from "./data/library";
import { FREEZE_AFTER_DAYS, shelfLife } from "./freshness";
import { buildGroceryList, checkKey, foodsAhead, isMoreKey, weekIndexFor } from "./groceries";
import { addStock, bestBy, freezeFood, mealFoods, missingFoods, onHand, returnFoods, takeBack, tidyStock, takeFoods, type Stock } from "./logic/inventory";
import { cookedFor, dislikesAt, householdSize, isCookedForMe, isSharedSlot } from "./household";
import { isCustomRecipeId } from "./logic/customRecipes";
import { isStapleName, type FoodAmount } from "./logic/storeFoods";
import { getMeal, listSwapOptions, mealsForPlan, recentMealIds, targetSlot } from "./plan";
import { dayPortions, portionFor, slotBudget } from "./portions";
import { rebalanceDay, settleDay, type RebalanceContext } from "./rebalance";
import { dayBefore, forgetOffPlan, offPlanDay, rememberOffPlan } from "./undoOffPlan";
import { MIX_DAYS, recipePlanMode, recipesForPlan } from "./logic/recipePlan";
import type { AppState, DailyPlan, GroceryItem, Meal, MealSlot, OffPlanEat, PlannedMeal, Targets, UserProfile } from "./types";

/**
 * What happens to food at home when somebody shops, eats, swaps or eats out. Every function takes the app's state and
 * gives back the next one, so the screens never have to think about it.
 */

type Ready = AppState & { profile: UserProfile; targets: Targets };
const ready = (s: AppState): s is Ready => !!s.profile && !!s.targets;
const stockOf = (s: AppState): Stock => s.stock ?? {};
const dayOn = (s: AppState, date: string) => s.plan.find((d) => d.date === date);
/** Every change to a day goes through here, so a dinner cooked for two and its lunch are never left half marked. */
const withDay = (s: AppState, day: DailyPlan): AppState => ({ ...s, plan: markBatches(s.plan.map((d) => (d.date === day.date ? day : d))) });
const extraKcal = (s: AppState, date: string) => (s.logs[date]?.extraFoods ?? []).reduce((sum, food) => sum + food.calories, 0);
/** What a date asks for: this person's targets, and who else is at the table. */
const kcalOn = (s: Ready) => (date: string) => ({ ...targetsOn(s, date), others: cookedFor(s), skip: (on: string, planned: PlannedMeal) => isCookedForMe(s, on, planned) });

/** All the food one meal takes from this kitchen, everybody's plates together. */
function foodsOf(s: Ready, day: DailyPlan, slot: MealSlot): FoodAmount[] {
  const planned = day.meals.find((m) => m.slot === slot)!;
  if (planned.fastFoodOrderId || isCookedForMe(s, day.date, planned)) return [];
  const { calorieTarget, proteinFloorG } = targetsOn(s, day.date);
  const foods = new Map<string, FoodAmount>();
  const plates = [{ mealId: planned.mealId, portion: dayPortions(day, calorieTarget, proteinFloorG)[slot].portion }, ...cookedFor(s)(day, slot)];
  for (const { mealId, portion } of plates) {
    for (const food of mealFoods(getMeal(mealId), portion)) foods.set(food.key, { ...food, qty: food.qty + (foods.get(food.key)?.qty ?? 0) });
  }
  return [...foods.values()];
}

/** Marks a meal eaten or not. Eating it uses its food up, taking that back returns it. */
export function setEaten(s: AppState, date: string, slot: MealSlot, eaten: boolean): AppState {
  const day = dayOn(s, date);
  const planned = day?.meals.find((m) => m.slot === slot);
  if (!day || !planned || planned.eaten === eaten) return s;
  const next = withDay(s, { ...day, meals: day.meals.map((m) => (m === planned ? { ...m, eaten } : m)) });
  if (!ready(s) || !s.stock) return next;
  const id = `eat:${date}:${slot}`;
  const foods = foodsOf(s, day, slot);
  return { ...next, stock: eaten ? takeFoods(s.stock, foods, id) : returnFoods(s.stock, foods, id) };
}

/** Counts the foods of a meal that aren't at home. Before the first shop, the ones that aren't on this week's list. */
function toBuy(s: Ready, date: string): (meal: Meal) => number {
  const day = dayOn(s, date);
  if (!day) return () => 0;
  const counted = new Map<string, number>();
  const once = (count: (meal: Meal) => number) => (meal: Meal) => {
    if (!counted.has(meal.id)) counted.set(meal.id, count(meal));
    return counted.get(meal.id)!;
  };
  const week = weekIndexFor(day.dayNumber);
  const stock = stockOf(s);
  // This day's own food is free to use. What the other days need is spoken for.
  const others = s.plan.filter((d) => d !== day);
  if (Object.values(stock).some((item) => item.qty > 0)) {
    const reserved = foodsAhead(others, date, week, kcalOn(s), Math.max(0, week - 1));
    return once((meal) => missingFoods(meal, 1, stock, date, reserved).length);
  }
  const listed = new Set(foodsAhead(s.plan, date, week, kcalOn(s), week).keys());
  return once((meal) => mealFoods(meal, 1).filter((food) => !listed.has(food.key)).length);
}

export const rebalanceContext = (s: Ready, date: string): RebalanceContext => {
  const { calorieTarget, proteinFloorG } = targetsOn(s, date);
  return { calorieTarget, proteinFloorG, extraKcal: extraKcal(s, date), profile: s.profile, foodDislikes: s.foodDislikes, foodLikes: s.foodLikes, calorieFloor: CALORIE_FLOOR[s.profile.sex] };
};

/** After meals changed on days that were resized: from `today` on, each one lands on its calories again. */
export function settlePlan(s: AppState, today: string): AppState {
  if (!ready(s)) return s;
  const plan = s.plan.map((day) => (day.date < today ? day : settleDay(day, rebalanceContext(s, day.date))));
  return plan.some((day, i) => day !== s.plan[i]) ? { ...s, plan } : s;
}

/** One tap for eating off plan: an order, a quick estimate or one of their recipes, in place of a planned meal. */
export function ateSomethingElse(s: AppState, date: string, slot: MealSlot, what: OffPlanEat["what"], { keep, today = date }: { keep?: MealSlot; today?: string } = {}): AppState {
  const planned = dayOn(s, date);
  const saved = planned && offPlanDay(s, planned);
  const clean = setEaten(s, date, slot, false);
  const day = dayOn(clean, date);
  if (!day || !ready(clean)) return s;
  const count = (day.meals.find((m) => m.slot === slot)?.swapCount ?? 0) + 1;
  const patch: Partial<PlannedMeal> = "orderId" in what
    ? { fastFoodOrderId: what.orderId, eaten: true }
    : { mealId: what.mealId, swapCount: count, fastFoodOrderId: undefined, eaten: false };
  const next = withDay(clean, rebalanceDay(day, slot, patch, { ...rebalanceContext(clean, date), keep, past: date < today, toBuy: toBuy(clean, date) }));
  const eaten = "orderId" in what ? next : setEaten(next, date, slot, true);
  return rememberOffPlan(eaten, {
    before: saved ? dayBefore(saved, planned) : planned!,
    after: dayOn(eaten, date)!,
    eats: [...(saved?.eats ?? []).filter((eat) => eat.slot !== slot), { slot, what }],
  });
}

/** Takes "I ate something else" back: the planned meal returns, and so do the meals that were changed to make it fit. */
export function undoOffPlan(s: AppState, date: string, slot: MealSlot, today = date): AppState {
  const day = dayOn(s, date);
  if (!day) return s;
  const saved = offPlanDay(s, day);
  if (!saved?.eats.some((eat) => eat.slot === slot)) {
    // Eaten on another device: only this meal is known.
    return day.meals.some((m) => m.slot === slot && m.fastFoodOrderId) ? planEatingOut(setEaten(s, date, slot, false), date, slot, undefined) : s;
  }
  const before = dayBefore(saved, day);
  // Food goes back to the kitchen at the sizes it was eaten in, and comes out again at the planned ones.
  let next = day.meals.reduce((state, m) => setEaten(state, date, m.slot, false), s);
  next = forgetOffPlan(withDay(next, { ...before, meals: before.meals.map((m) => ({ ...m, eaten: false })) }), date);
  next = before.meals.filter((m) => m.eaten).reduce((state, m) => setEaten(state, date, m.slot, true), next);
  const others = saved.eats.filter((eat) => eat.slot !== slot);
  if (others.length) return others.reduce((state, eat) => ateSomethingElse(state, date, eat.slot, eat.what, { keep: slot, today }), next);
  const out = before.meals.find((m) => m.fastFoodOrderId && !m.eaten);
  return out && saved.after.meals.find((m) => m.slot === out.slot)?.fastFoodOrderId !== out.fastFoodOrderId ? planEatingOut(next, date, out.slot, out.fastFoodOrderId) : next;
}

/** Eating out for a meal that is still to come, or back to the planned one. The rest of that day is resized either way. */
export function planEatingOut(s: AppState, date: string, slot: MealSlot, orderId: string | undefined): AppState {
  const day = dayOn(s, date);
  if (!day || !ready(s)) return s;
  if (orderId) return withDay(s, rebalanceDay(day, slot, { fastFoodOrderId: orderId }, { ...rebalanceContext(s, date), toBuy: toBuy(s, date) }));
  const back: DailyPlan = {
    ...day,
    meals: day.meals.map((m) => {
      const meal = m.slot === slot ? { ...m, fastFoodOrderId: undefined, eaten: false } : { ...m };
      if (!meal.eaten) delete meal.portion;
      return meal;
    }),
  };
  const other = back.meals.find((m) => m.fastFoodOrderId);
  return withDay(s, other ? rebalanceDay(back, other.slot, {}, { ...rebalanceContext(s, date), toBuy: toBuy(s, date) }) : back);
}

/** Puts a meal on a slot. A day that was resized keeps its portions, and the new meal gets one that fits. */
export function putMeal(s: AppState, date: string, slot: MealSlot, mealId: string): AppState {
  const day = dayOn(s, date);
  const planned = day?.meals.find((m) => m.slot === slot);
  if (!day || !planned) return s;
  const clean = planned.eaten ? setEaten(s, date, slot, false) : s;
  const base = dayOn(clean, date)!;
  const put: DailyPlan = {
    ...base,
    meals: base.meals.map((m) => m.slot !== slot ? m : {
      ...m, mealId, swapCount: m.swapCount + 1, fastFoodOrderId: undefined, eaten: false,
      ...(m.portion !== undefined ? { portion: portionFor(getMeal(mealId), slotBudget(base, slot, 0)) } : {}),
    }),
  };
  return withDay(clean, ready(clean) ? settleDay(put, rebalanceContext(clean, date)) : put);
}

/** Calories and protein there is room for at a meal, leaving a small plate for each of the others still to come. */
export function roomFor(s: AppState, date: string, slot: MealSlot): { remainingCalories: number; remainingProteinG: number } {
  const day = dayOn(s, date);
  if (!day || !ready(s)) return { remainingCalories: 0, remainingProteinG: 0 };
  const { calorieTarget, proteinFloorG } = targetsOn(s, date);
  const portions = dayPortions(day, calorieTarget, proteinFloorG);
  let kcal = calorieTarget - extraKcal(s, date);
  let protein = proteinFloorG;
  for (const m of day.meals) {
    if (m.slot === slot) continue;
    const order = m.fastFoodOrderId ? getFastFood(m.fastFoodOrderId) : undefined;
    const plate = order ?? { calories: getMeal(m.mealId).calories * portions[m.slot].portion, proteinG: getMeal(m.mealId).proteinG * portions[m.slot].portion };
    const share = m.eaten || order ? 1 : 0.7;
    kcal -= plate.calories * share;
    protein -= plate.proteinG * share;
  }
  return { remainingCalories: Math.max(0, Math.round(kcal / 10) * 10), remainingProteinG: Math.max(0, Math.round(protein)) };
}

/** Puts a recipe on the first free day of the coming week, tomorrow first so there is time to shop. */
export function addToThisWeek(s: AppState, mealId: string, today: string): { state: AppState; date: string; slot: MealSlot } | { already: string } | null {
  const days = s.plan.filter((d) => daysBetween(today, d.date) >= 0 && daysBetween(today, d.date) < 7);
  const planned = days.find((d) => d.meals.some((m) => m.mealId === mealId && !m.fastFoodOrderId && !m.eaten));
  if (planned) return { already: planned.date };
  const open = (day: DailyPlan) => {
    const slot = targetSlot(day, getMeal(mealId));
    const m = day.meals.find((x) => x.slot === slot)!;
    return !m.eaten && !m.fastFoodOrderId ? { slot, own: isCustomRecipeId(m.mealId) } : null;
  };
  const inOrder = [...days.filter((d) => d.date > today), ...days.filter((d) => d.date === today)];
  const day = inOrder.find((d) => open(d)?.own === false) ?? inOrder.find((d) => open(d));
  if (!day) return null;
  const { slot } = open(day)!;
  return { state: putMeal(s, day.date, slot, mealId), date: day.date, slot };
}

/**
 * A recipe that was just saved goes on the plan at once when plans use My Recipes: this week, and one day of each week
 * after it. The rest of the plan and everything checked on the grocery list stay as they are.
 */
export function planNewRecipe(s: AppState, id: string, today: string): { state: AppState; date: string } | null {
  const recipes = s.customRecipes ?? [];
  const recipe = recipes.find((r) => r.id === id);
  const mode = recipePlanMode(s.recipePlanMode, recipes.length);
  if (!recipe || !s.profile || mode === "off" || !recipesForPlan([recipe], s.profile.dietPreference, s.foodDislikes).length) return null;
  const mealOn = (day: DailyPlan) => day.meals.find((m) => m.slot === recipe.slot);
  const isOwn = (day: DailyPlan) => isCustomRecipeId(mealOn(day)?.mealId);
  if (!s.plan.some(mealOn)) return null;
  // A mixed week has room for some recipes, with EasyLean meals around them.
  const room = (days: DailyPlan[]) => mode === "only" || days.filter(isOwn).length < MIX_DAYS;
  if (!room(s.plan.filter((d) => daysBetween(today, d.date) >= 0 && daysBetween(today, d.date) < 7))) return null;
  const added = addToThisWeek(s, id, today);
  if (!added || "already" in added) return null;
  const plan = [...added.state.plan];
  const first = plan.findIndex((d) => d.date === added.date);
  for (let start = first + 7; start < plan.length; start += 7) {
    const week = plan.slice(start, start + 7);
    if (!room(week) || week.some((d) => d.meals.some((m) => m.mealId === id))) continue;
    const open = week.find((d) => !isOwn(d) && !mealOn(d)!.eaten && !mealOn(d)!.fastFoodOrderId && !mealOn(d)!.swapCount);
    if (open) plan[plan.indexOf(open)] = { ...open, meals: open.meals.map((m) => (m.slot === recipe.slot ? { ...m, mealId: id, originalMealId: id } : m)) };
  }
  return { state: { ...added.state, plan }, date: added.date };
}

/** Puts a day back exactly as it was, with the food that belonged to it. */
export function restoreDay(s: AppState, day: DailyPlan, stock: AppState["stock"], offPlan = s.offPlan): AppState {
  return { ...withDay(s, day), stock, offPlan };
}

/* Groceries */

export function groceryItems(s: AppState, week: number, today: string): GroceryItem[] {
  return ready(s) ? buildGroceryList(s.plan, week, s.groceryChecks, kcalOn(s), { stock: stockOf(s), today }) : [];
}

const buyId = (week: number, key: string) => `buy:${week}:${key}`;

/** Checks an item off, which puts it in the kitchen, or takes the check back. */
export function toggleGroceryItem(s: AppState, week: number, itemKey: string, today: string): AppState {
  const item = groceryItems(s, week, today).find((i) => i.key === itemKey);
  const key = checkKey(week, itemKey);
  const checks = { ...s.groceryChecks, [key]: !s.groceryChecks[key] };
  if (!item) return { ...s, groceryChecks: checks };
  const id = buyId(week, itemKey);
  // The rest of something already bought: once it is home the food's own line covers it.
  if (isMoreKey(itemKey)) return { ...s, stock: addStock(stockOf(s), [item.food], today, id) };
  return { ...s, groceryChecks: checks, stock: item.checked ? takeBack(stockOf(s), [item.food], id) : addStock(stockOf(s), [item.food], today, id) };
}

const isTracked = (item: GroceryItem) => item.checked && item.food.qty > 0 && !isStapleName(item.food.name);

/** "Done shopping": everything checked is at home. What was already put away stays as it is. */
export function doneShopping(s: AppState, week: number, today: string): { state: AppState; count: number } {
  const checked = groceryItems(s, week, today).filter((item) => item.checked);
  const missing = checked.filter((item) => isTracked(item) && !stockOf(s)[item.food.key]);
  const stock = missing.reduce((all, item) => addStock(all, [item.food], today, buyId(week, item.key)), stockOf(s));
  return { state: missing.length ? { ...s, stock: { ...stock } } : s, count: checked.length };
}

/** Unchecks a week. The food goes back to the store with it. */
export function clearGroceries(s: AppState, week: number, today: string): AppState {
  const stock = groceryItems(s, week, today).filter(isTracked).reduce((all, item) => takeBack(all, [item.food], buyId(week, item.key)), stockOf(s));
  return { ...s, stock: { ...stock }, groceryChecks: Object.fromEntries(Object.entries(s.groceryChecks).filter(([key]) => !key.startsWith(`${week}:`))) };
}

/* Swaps */

export interface SwapChoice {
  meal: Meal;
  portion: number;
  /** What would go on the grocery list. */
  missing: string[];
}
export interface SwapGroups {
  have: SwapChoice[];
  one: SwapChoice[];
  rest: SwapChoice[];
}
const SHOWN = 12;

/** Every meal that fits the slot's calories, style and dislikes, the ones already in the kitchen first. `using`: only meals with this food. */
export function swapGroups(s: AppState, date: string, slot: MealSlot, today: string, using?: string): SwapGroups {
  const none: SwapGroups = { have: [], one: [], rest: [] };
  const day = dayOn(s, date);
  if (!day || !ready(s)) return none;
  const budget = slotBudget(day, slot, targetsOn(s, date).calorieTarget);
  const optionsFor = (foodDislikes: string[]) => listSwapOptions(day, slot, s.profile, mealsForPlan(s.customRecipes), {
    recentMealIds: recentMealIds(s.plan, day.dayNumber), favoriteMealIds: s.favoriteMealIds, foodDislikes, foodLikes: s.foodLikes, taste: s.taste, budgetKcal: budget,
  });
  const forAll = optionsFor(dislikesAt(s, slot));
  const options = forAll.length ? forAll : optionsFor(s.foodDislikes);
  const stock = stockOf(s);
  const stocked = Object.values(stock).some((item) => item.qty > 0);
  // Food for the week's other meals is spoken for. The food of the meal being replaced is free.
  const others = s.plan.map((d) => (d !== day ? d : { ...d, meals: d.meals.map((m) => (m.slot === slot ? { ...m, eaten: true } : m)) }));
  const week = weekIndexFor(day.dayNumber);
  const reserved = stocked ? foodsAhead(others, today, week, kcalOn(s), Math.max(0, week - 1)) : new Map<string, number>();
  const groups: SwapGroups = { have: [], one: [], rest: [] };
  for (const meal of options) {
    if (using && !mealFoods(meal).some((food) => food.key === using)) continue;
    const portion = portionFor(meal, budget);
    const missing = stocked ? missingFoods(meal, portion * (isSharedSlot(s.household, slot) ? householdSize(s) : 1), stock, today, reserved).map((food) => food.name) : [];
    const group = !stocked ? groups.rest : missing.length === 0 ? groups.have : missing.length === 1 ? groups.one : groups.rest;
    if (group.length < SHOWN) group.push({ meal, portion, missing });
  }
  return groups;
}

/* Freshness */

/** For meat bought more than two days before its meal. `some`: part of it is needed sooner. */
export function freezeTip(s: AppState, item: GroceryItem, today: string): { key: string; some: boolean } | null {
  if (!item.neededOn || !shelfLife(item.food.name, item.food.aisle)?.meat || stockOf(s)[item.food.key]?.frozenOn) return null;
  if (daysBetween(today, item.neededOn) <= FREEZE_AFTER_DAYS) return null;
  return { key: item.food.key, some: daysBetween(today, item.neededFrom ?? item.neededOn) <= FREEZE_AFTER_DAYS };
}

export const froze = (s: AppState, key: string, today: string): AppState => ({ ...s, stock: freezeFood(stockOf(s), key, today) });

/** Foods a planned meal uses that are best used by tomorrow. Empty nearly always. */
export function bestSoon(s: AppState, date: string, slot: MealSlot, today: string): string[] {
  const day = dayOn(s, date);
  const planned = day?.meals.find((m) => m.slot === slot);
  if (!day || !planned || planned.eaten || planned.fastFoodOrderId || !ready(s) || daysBetween(today, date) < 0 || daysBetween(today, date) > 1) return [];
  const stock = stockOf(s);
  return foodsOf(s, day, slot).filter(({ key }) => {
    const item = stock[key];
    if (!item || item.frozenOn || onHand(stock, key, today) <= 0) return false;
    const until = bestBy(item);
    return until !== null && until <= addDays(today, 1);
  }).map((food) => food.name);
}

/** What to take out of the freezer today for tomorrow's meals. */
export function toThaw(s: AppState, today: string): { foods: string[]; meal: string } | null {
  const tomorrow = dayOn(s, addDays(today, 1));
  if (!tomorrow || !ready(s)) return null;
  const stock = stockOf(s);
  for (const planned of tomorrow.meals) {
    if (planned.eaten || planned.fastFoodOrderId) continue;
    const foods = foodsOf(s, tomorrow, planned.slot).filter(({ key }) => {
      const item = stock[key];
      return !!item?.frozenOn && item.qty > 0 && daysBetween(item.frozenOn, tomorrow.date) > FREEZE_AFTER_DAYS;
    }).map((food) => food.name);
    if (foods.length) return { foods, meal: getMeal(planned.mealId).name };
  }
  return null;
}

/** Forgets food that is long gone. Called when the app opens. */
export function tidyKitchen(s: AppState, today: string): AppState {
  if (!s.stock) return s;
  const stock = tidyStock(s.stock, today);
  return stock === s.stock ? s : { ...s, stock: { ...stock } };
}
