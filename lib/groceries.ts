import { PLAN_DAYS } from "./config";
import { isCustomRecipeId, looksLikeRecipeInstruction } from "./logic/customRecipes";
import { isVagueFood } from "./logic/ingredientLine";
import { NOT_BOUGHT, TO_TASTE, foodKey } from "./logic/groceryMerge";
import { enough, onHand, type Stock } from "./logic/inventory";
import { foodAmount, isStapleName, storeAmount, type FoodAmount } from "./logic/storeFoods";
import { getMeal } from "./plan";
import { dayPortions } from "./portions";
import type { Aisle, DailyPlan, GroceryItem, MealSlot, PlannedMeal } from "./types";

export const AISLES: { id: Aisle; label: string }[] = [
  { id: "meat_deli", label: "Meat & Deli" },
  { id: "dairy_eggs", label: "Dairy & Eggs" },
  { id: "produce", label: "Produce" },
  { id: "pantry_frozen", label: "Pantry & Frozen" },
];

export const WEEK_COUNT = Math.ceil(PLAN_DAYS / 7);
export const weekIndexFor = (dayNumber: number) => Math.floor((dayNumber - 1) / 7);

export function weekRange(weekIndex: number): { from: number; to: number } {
  return { from: weekIndex * 7 + 1, to: Math.min(weekIndex * 7 + 7, PLAN_DAYS) };
}

export const checkKey = (weekIndex: number, itemKey: string) => `${weekIndex}:${itemKey}`;

/** Salt, oil and spices: always assumed to be at home, and listed apart in case they ran out. */
export const isPantryStaple = (item: Pick<GroceryItem, "name">): boolean => isStapleName(item.name);

/** Drop instruction lines and other non-food rows that leaked into saved recipes. */
export function isShopableGroceryName(name: string): boolean {
  const trimmed = name.trim();
  if (!trimmed) return false;
  if (looksLikeRecipeInstruction(trimmed) || isVagueFood(trimmed)) return false;
  if (/[.!?](?:\s|$)/.test(trimmed) && trimmed.split(/\s+/).length >= 5) return false;
  return true;
}

export function splitPantryStaples(items: GroceryItem[]): { mains: GroceryItem[]; staples: GroceryItem[] } {
  return { mains: items.filter((item) => !isPantryStaple(item)), staples: items.filter(isPantryStaple) };
}

interface Need extends FoodAmount {
  /** For meals from today on that haven't been eaten. */
  ahead: number;
  mealIds: string[];
  /** The last day it is needed, for meals still to come. */
  lastDate?: string;
  firstDate?: string;
  metric: boolean;
  toTaste: boolean;
  own: boolean;
}

const METRIC = new Set(["g", "gram", "grams", "kg", "ml", "l", "liter", "litre"]);

/** The targets on a date, or just its calories. */
export type TargetOn = (date: string) => number | {
  calorieTarget: number;
  proteinFloorG: number;
  /** Other plates cooked along with a meal, see lib/household.ts. */
  others?: (day: DailyPlan, slot: MealSlot) => { mealId: string; portion: number }[];
  /** Bought by somebody else. */
  skip?: (date: string, planned: PlannedMeal) => boolean;
};

/** Every food the week's meals need, the same food on one line whoever wrote the recipe. */
function weekNeeds(plan: DailyPlan[], weekIndex: number, kcalOn: TargetOn, today?: string): Map<string, Need> {
  const { from, to } = weekRange(weekIndex);
  const needs = new Map<string, Need>();
  for (const day of plan) {
    if (day.dayNumber < from || day.dayNumber > to) continue;
    const target = kcalOn(day.date);
    const portions = typeof target === "number" ? dayPortions(day, target) : dayPortions(day, target.calorieTarget, target.proteinFloorG);
    for (const m of day.meals) {
      // Eaten out: nothing to buy.
      if (m.fastFoodOrderId || (typeof target !== "number" && target.skip?.(day.date, m))) continue;
      const ahead = !m.eaten && (today === undefined || day.date >= today);
      const plates = [{ mealId: m.mealId, portion: portions[m.slot].portion }, ...(typeof target === "number" ? [] : target.others?.(day, m.slot) ?? [])];
      for (const { mealId, portion } of plates) for (const ingredient of getMeal(mealId).ingredients) {
        const own = isCustomRecipeId(mealId);
        if (own && !isShopableGroceryName(ingredient.name)) continue;
        const plain = foodKey(ingredient.name);
        if (NOT_BOUGHT.test(plain)) continue;
        const amount = foodAmount(ingredient);
        const toTaste = own && TO_TASTE.test(plain);
        const key = toTaste ? `${plain}|to taste` : amount.key;
        const need = needs.get(key) ?? { ...amount, key, qty: 0, ahead: 0, mealIds: [], metric: true, toTaste, own };
        need.qty += amount.qty * portion;
        if (ahead) {
          need.ahead += amount.qty * portion;
          need.lastDate = !need.lastDate || day.date > need.lastDate ? day.date : need.lastDate;
          need.firstDate = !need.firstDate || day.date < need.firstDate ? day.date : need.firstDate;
        }
        // The shortest way anyone wrote it reads best on a list.
        if (amount.name.length < need.name.length) need.name = amount.name;
        need.metric &&= METRIC.has(ingredient.unit.trim().toLowerCase());
        if (!need.mealIds.includes(mealId)) need.mealIds.push(mealId);
        needs.set(key, need);
      }
    }
  }
  return needs;
}

/** The person's own recipes of a week with something on them nobody could buy, such as "Liquid". */
export function recipesToCheck(plan: DailyPlan[], weekIndex: number): { id: string; title: string; foods: string[] }[] {
  const { from, to } = weekRange(weekIndex);
  const ids = new Set(plan.filter((d) => d.dayNumber >= from && d.dayNumber <= to).flatMap((d) => d.meals.filter((m) => !m.fastFoodOrderId).map((m) => m.mealId)).filter(isCustomRecipeId));
  return [...ids].flatMap((id) => {
    const meal = getMeal(id);
    const foods = [...new Set(meal.ingredients.map((i) => i.name).filter(isVagueFood).map((name) => name.toLowerCase()))];
    return foods.length ? [{ id, title: meal.name, foods }] : [];
  });
}

/** What the uneaten meals from `today` to the end of a week still need, by food. */
export function foodsAhead(plan: DailyPlan[], today: string, lastWeek: number, kcalOn: TargetOn, firstWeek = 0): Map<string, number> {
  const out = new Map<string, number>();
  for (let week = firstWeek; week <= lastWeek; week++) {
    for (const [key, need] of weekNeeds(plan, week, kcalOn, today)) if (need.ahead > 0) out.set(key, (out.get(key) ?? 0) + need.ahead);
  }
  return out;
}

export interface Kitchen {
  stock: Stock;
  today: string;
}

/** Ends the key of a second line for a food already bought, when a swap needs more of it. */
const MORE = "+more";
export const isMoreKey = (key: string) => key.endsWith(MORE);

const upperFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * The week's list, in amounts a store sells. With a kitchen, food that is already at home isn't asked for again, and a
 * swap that needs more of something adds only what is missing.
 */
export function buildGroceryList(
  plan: DailyPlan[],
  weekIndex: number,
  checks: Record<string, boolean>,
  /** The calorie target on a date; meals are listed at the portions planned for that day. */
  kcalOn: TargetOn,
  kitchen?: Kitchen,
): GroceryItem[] {
  const needs = weekNeeds(plan, weekIndex, kcalOn, kitchen?.today);
  const reserved = kitchen && weekIndex > 0 ? foodsAhead(plan, kitchen.today, weekIndex - 1, kcalOn) : new Map<string, number>();
  const items: GroceryItem[] = [];
  for (const need of needs.values()) {
    const row = (key: string, qty: number, checked: boolean): GroceryItem => {
      const amount = need.toTaste ? { qty: 1, unit: "to taste", base: 0 } : storeAmount({ ...need, qty }, need.metric);
      return {
        key, name: upperFirst(need.name), qty: amount.qty, unit: amount.unit, aisle: need.aisle, checked, mealIds: need.mealIds,
        food: { key: need.key, name: need.name, aisle: need.aisle, qty: amount.base, unit: need.unit },
        ...(need.lastDate ? { neededOn: need.lastDate, neededFrom: need.firstDate } : {}),
      };
    };
    const checked = !!checks[checkKey(weekIndex, need.key)];
    const atHome = kitchen?.stock[need.key];
    if (!kitchen || !atHome || atHome.unit !== need.unit || need.toTaste || isStapleName(need.name)) {
      // Not bought yet: only what the meals still to come need.
      if (checked || !kitchen) items.push(row(need.key, need.qty, checked));
      else if (need.ahead > 0) items.push(row(need.key, need.ahead, false));
      continue;
    }
    // Food bought for this week is trusted all week. For a later week only what is still at its best counts.
    const have = Math.max(0, (checked ? atHome.qty : onHand(kitchen.stock, need.key, kitchen.today)) - (reserved.get(need.key) ?? 0));
    if (checked) items.push(row(need.key, need.qty, true));
    if (need.ahead > 0 && !enough(have, need.ahead)) items.push(row(checked ? need.key + MORE : need.key, need.ahead - have, false));
  }
  return items.sort((a, b) => a.name.localeCompare(b.name) || a.key.localeCompare(b.key));
}
