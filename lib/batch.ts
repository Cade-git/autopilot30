import { daysBetween } from "./dates";
import { getFastFood, libraryMeal } from "./data/library";
import { isCustomRecipeId } from "./logic/customRecipes";
import { getMeal } from "./plan";
import { dayPortions, SWAP_DAY_KCAL_TOLERANCE } from "./portions";
import type { DailyPlan, Meal, MealSlot, PlannedMeal } from "./types";

/**
 * Cook once, eat twice: a dinner that is the next day's lunch too. The pair is read from the plan itself, the same dish
 * on both plates and neither changed, so a swap of either half ends it for both, and nothing extra has to be saved.
 */

const NOT_REHEATED = /\b(salads?|sandwich(es)?|wraps?|burgers?|hamburgers?|cheeseburgers|sliders?|quesadillas?|tacos?|tostadas?|sloppy joes|cheesesteak|nachos|smoothies?|parfait|toast|bagels?|fried eggs|egg|eggs|omelets?|tenders|crispy|air fryer|lettuce|shakshuka|pitas?)\b/i;

/** Named after a taco or a burger, but cooked in a pot or a pan. */
const STILL_REHEATS = /\b(soup|chili|stew|casserole|hamburger (helper|steak))\b/i;

/** Cooked, and as good the next day. */
export function isBatchable(meal: Pick<Meal, "name" | "slot" | "alsoFits" | "tags">): boolean {
  const slots = [meal.slot, ...(meal.alsoFits ?? [])];
  return slots.includes("dinner") && slots.includes("lunch") && !meal.tags.includes("no_cook") && (!NOT_REHEATED.test(meal.name) || STILL_REHEATS.test(meal.name));
}

/**
 * Days from cooking to eating the saved plate, counted on the calendar and not by day number. Legal's hard limit is 3.
 * The app says "last night", so it is the very next day.
 */
const LEFTOVER_AFTER_DAYS = 1;

const weekOf = (dayNumber: number) => Math.floor((dayNumber - 1) / 7);
const untouched = (m: PlannedMeal | undefined): m is PlannedMeal => !!m && m.mealId === m.originalMealId && m.swapCount === 0 && !m.fastFoodOrderId;

function isPair(day: DailyPlan | undefined, next: DailyPlan | undefined): boolean {
  if (!day || !next || next.dayNumber !== day.dayNumber + 1 || weekOf(day.dayNumber) !== weekOf(next.dayNumber) || daysBetween(day.date, next.date) !== LEFTOVER_AFTER_DAYS) return false;
  const dinner = day.meals.find((m) => m.slot === "dinner");
  const lunch = next.meals.find((m) => m.slot === "lunch");
  if (!untouched(dinner) || !untouched(lunch) || dinner.mealId !== lunch.mealId || isCustomRecipeId(dinner.mealId)) return false;
  // Eaten as one plate, so nothing was saved: a rebuilt plan that happens to repeat it tomorrow means cooking again.
  if (dinner.eaten && dinner.batchRole !== "cook") return false;
  // A phone that hasn't downloaded the library yet doesn't know the dish. The plan does.
  const meal = libraryMeal(dinner.mealId);
  return !meal || isBatchable(meal);
}

/** The meal without its place in a pair. */
export function withoutBatch(meal: PlannedMeal): PlannedMeal {
  if (meal.batchRole === undefined && meal.batchCount === undefined && meal.batchFromDay === undefined) return meal;
  const { batchRole: _role, batchCount: _count, batchFromDay: _from, ...rest } = meal;
  return rest;
}

/** Marks every pair on a plan and clears what is no longer one. Days that don't change stay the same objects. */
export function markBatches(plan: DailyPlan[]): DailyPlan[] {
  let changed = false;
  const next = plan.map((day, i) => {
    const cooks = isPair(day, plan[i + 1]);
    const reheats = isPair(plan[i - 1], day);
    const meals = day.meals.map((m) => {
      if (m.slot === "dinner" && cooks) return m.batchRole === "cook" && m.batchCount === 2 ? m : { ...withoutBatch(m), batchRole: "cook" as const, batchCount: 2 };
      if (m.slot === "lunch" && reheats) return m.batchRole === "leftover" && m.batchFromDay === day.dayNumber - 1 ? m : { ...withoutBatch(m), batchRole: "leftover" as const, batchFromDay: day.dayNumber - 1 };
      return withoutBatch(m);
    });
    if (meals.every((m, n) => m === day.meals[n])) return day;
    changed = true;
    return { ...day, meals };
  });
  return changed ? next : plan;
}

type TargetOn = (date: string) => { calorieTarget: number; proteinFloorG: number };

export interface PairSplit {
  /** Servings of tomorrow's plate, so what is cooked is what was bought. */
  savedPortion: number;
  /** Equal parts for tonight and for tomorrow. */
  shares: [number, number];
}

const common = (a: number, b: number): number => (b ? common(b, a % b) : a);

/**
 * How a dinner that is cooked twice is shared out. The two plates are rarely planned at exactly the same size, so this
 * takes the simplest split, half and half first, that keeps both days within the calorie band and off the safety floor.
 */
export function pairSplit(plan: readonly DailyPlan[], day: DailyPlan, slot: MealSlot, targetOn: TargetOn, floorKcal: number): PairSplit | undefined {
  const cooked = day.meals.find((m) => m.slot === slot);
  const next = plan.find((d) => d.dayNumber === day.dayNumber + 1);
  if (cooked?.batchRole !== "cook" || !next) return undefined;
  const sized = [day, next].map((d) => {
    const { calorieTarget, proteinFloorG } = targetOn(d.date);
    const portions = dayPortions(d, calorieTarget, proteinFloorG);
    const kcal = d.meals.reduce((sum, m) => sum + (m.fastFoodOrderId ? getFastFood(m.fastFoodOrderId)?.calories ?? 0 : getMeal(m.mealId).calories * portions[m.slot].portion), 0);
    return { calorieTarget, portions, kcal };
  });
  const tonight = sized[0].portions.dinner.portion;
  const savedPortion = sized[1].portions.lunch.portion;
  const fits = ({ kcal, calorieTarget }: (typeof sized)[number], change: number) =>
    Math.abs(change) < 1 || (Math.abs(kcal + change - calorieTarget) <= SWAP_DAY_KCAL_TOLERANCE && kcal + change >= Math.min(floorKcal, kcal));
  const kcal = getMeal(cooked.mealId).calories;
  for (let parts = 2; parts <= 12; parts++) {
    const now = Math.min(parts - 1, Math.max(1, Math.round((parts * tonight) / (tonight + savedPortion))));
    const moved = ((now / parts) * (tonight + savedPortion) - tonight) * kcal;
    if (fits(sized[0], moved) && fits(sized[1], -moved)) return { savedPortion, shares: [now, parts - now] };
  }
  const [a, b] = [Math.round(tonight * 4), Math.round(savedPortion * 4)];
  return { savedPortion, shares: [a / common(a, b), b / common(a, b)] };
}
