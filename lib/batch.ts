import { daysBetween } from "./dates";
import { getFastFood, libraryMeal } from "./data/library";
import { isCustomRecipeId } from "./logic/customRecipes";
import { getMeal } from "./plan";
import { dayPortions, SWAP_DAY_KCAL_TOLERANCE } from "./portions";
import type { DailyPlan, Meal, MealSlot, PlannedMeal } from "./types";

/**
 * Cook once, eat twice: a dinner that is the next day's lunch too. The pair is read from the plan itself, the same dish
 * on both plates and neither changed, so a swap of either half before cooking ends it for both, and nothing extra has to
 * be saved. After cooking, the dinner keeps its note even when tomorrow's lunch is swapped.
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

/**
 * What was cooked on a date and for how many plates, written down when that dinner is ticked. It stays on this device,
 * apart from the plan, so a swap, an undo, a new plan or a sync can't make the app forget a plate that is in the fridge.
 */
export type Cooked = Record<string, { mealId: string; plates: 1 | 2 }>;

const mealIn = (day: DailyPlan | undefined, slot: MealSlot) => day?.meals.find((m) => m.slot === slot);

/** That day's dinner was cooked for two, and it is still the dinner on the plan. */
function plateSaved(day: DailyPlan, cooked: Cooked = {}): boolean {
  const dinner = mealIn(day, "dinner");
  if (!dinner || dinner.fastFoodOrderId) return false;
  const known = cooked[day.date];
  return known?.mealId === dinner.mealId ? known.plates === 2 : dinner.eaten && dinner.batchRole === "cook";
}

const isNextDay = (day: DailyPlan, next: DailyPlan) =>
  next.dayNumber === day.dayNumber + 1 && weekOf(day.dayNumber) === weekOf(next.dayNumber) && daysBetween(day.date, next.date) === LEFTOVER_AFTER_DAYS;

function isPair(day: DailyPlan | undefined, next: DailyPlan | undefined, cooked?: Cooked): boolean {
  if (!day || !next || !isNextDay(day, next)) return false;
  const dinner = mealIn(day, "dinner");
  const lunch = mealIn(next, "lunch");
  if (!dinner || !lunch || dinner.fastFoodOrderId || lunch.fastFoodOrderId || dinner.mealId !== lunch.mealId || isCustomRecipeId(dinner.mealId)) return false;
  // With a plate put away, that lunch is ready however the dish got back on the plan: a swap taken back, or the same
  // dish picked again. Cooked for one, a plan that happens to repeat the dish tomorrow means cooking again.
  if (plateSaved(day, cooked)) return true;
  if (dinner.eaten || !untouched(dinner) || !untouched(lunch)) return false;
  // A phone that hasn't downloaded the library yet doesn't know the dish. The plan does.
  const meal = libraryMeal(dinner.mealId);
  return !meal || isBatchable(meal);
}

/** Only what this app writes. Anything else is left out, so a damaged entry never costs somebody their plan. */
export function cleanCooked(v: unknown): Cooked | undefined {
  if (typeof v !== "object" || v === null) return undefined;
  const good = Object.entries(v as Record<string, { mealId?: unknown; plates?: unknown } | null>)
    .filter(([date, d]) => /^\d{4}-\d{2}-\d{2}$/.test(date) && typeof d?.mealId === "string" && (d.plates === 1 || d.plates === 2));
  return good.length ? (Object.fromEntries(good) as Cooked) : undefined;
}

/** A lunch that is already cooked and in the fridge, also while they plan to eat out instead. */
export function isCooked(plan: readonly DailyPlan[], cooked: Cooked | undefined, dayNumber: number, lunch: PlannedMeal): boolean {
  if (lunch.slot !== "lunch" || lunch.eaten) return false;
  const day = plan.find((d) => d.dayNumber === dayNumber - 1);
  const next = plan.find((d) => d.dayNumber === dayNumber);
  const dinner = mealIn(day, "dinner");
  return !!day && !!next && isNextDay(day, next) && !!dinner?.eaten && dinner.mealId === lunch.mealId && plateSaved(day, cooked);
}

/** Written down as a dinner is ticked, before the tick. A dinner cooked for two stays so when it is unticked and ticked again. */
export function noteCooked(cooked: Cooked | undefined, day: DailyPlan): Cooked | undefined {
  const dinner = mealIn(day, "dinner");
  if (!dinner || dinner.fastFoodOrderId) return cooked;
  const known = cooked?.[day.date];
  const plates = dinner.batchRole === "cook" || (known?.mealId === dinner.mealId && known.plates === 2) ? 2 : 1;
  // Something else eaten that night doesn't empty the fridge.
  if (known && ((known.mealId === dinner.mealId && known.plates === plates) || (known.plates === 2 && plates === 1))) return cooked;
  return { ...cooked, [day.date]: { mealId: dinner.mealId, plates } };
}

/** The meal without its place in a pair. */
export function withoutBatch(meal: PlannedMeal): PlannedMeal {
  if (meal.batchRole === undefined && meal.batchCount === undefined && meal.batchFromDay === undefined) return meal;
  const { batchRole: _role, batchCount: _count, batchFromDay: _from, ...rest } = meal;
  return rest;
}

/** Takes a date out: nothing was cooked that night after all. */
export function forgetCooked(cooked: Cooked | undefined, date: string): Cooked | undefined {
  if (!cooked?.[date]) return cooked;
  const { [date]: _gone, ...rest } = cooked;
  return rest;
}

/** A pair that is broken up before its dinner is eaten was never cooked. A tick that was taken back doesn't count. */
export function dropBroken(before: readonly DailyPlan[], after: readonly DailyPlan[], cooked: Cooked | undefined): Cooked | undefined {
  const toCook = (plan: readonly DailyPlan[], date: string) => {
    const dinner = mealIn(plan.find((day) => day.date === date), "dinner");
    return dinner && !dinner.eaten ? dinner.batchRole === "cook" : null;
  };
  return Object.keys(cooked ?? {}).reduce((known, date) => (toCook(before, date) === true && toCook(after, date) === false ? forgetCooked(known, date) : known), cooked);
}

/** Marks every pair on a plan and clears what is no longer one. Days that don't change stay the same objects. */
export function markBatches(plan: DailyPlan[], cooked?: Cooked): DailyPlan[] {
  let changed = false;
  const next = plan.map((day, i) => {
    const cooks = isPair(day, plan[i + 1], cooked);
    const reheats = isPair(plan[i - 1], day, cooked);
    const meals = day.meals.map((m) => {
      // Once it is eaten, the plate is in the fridge. It needs its note whatever tomorrow's lunch is now.
      if (m.slot === "dinner" && (cooks || (m.eaten && plateSaved(day, cooked)))) return m.batchRole === "cook" && m.batchCount === 2 ? m : { ...withoutBatch(m), batchRole: "cook" as const, batchCount: 2 };
      if (m.slot === "lunch" && reheats) return m.batchRole === "leftover" && m.batchFromDay === day.dayNumber - 1 ? m : { ...withoutBatch(m), batchRole: "leftover" as const, batchFromDay: day.dayNumber - 1 };
      return withoutBatch(m);
    });
    if (meals.every((m, n) => m === day.meals[n])) return day;
    changed = true;
    return { ...day, meals };
  });
  return changed ? next : plan;
}

/**
 * An account saves which meals were eaten, not that a dinner was cooked for two. Where this device can't know (eaten on
 * another phone, or before this was written down), a dinner whose dish is tomorrow's lunch was one for two. A note on
 * keeping and reheating a plate too many does no harm, a missing one can.
 */
export function rememberCooked(plan: readonly DailyPlan[], cooked?: Cooked): Cooked | undefined {
  return plan.reduce((known, day, i) => {
    const dinner = mealIn(day, "dinner");
    const next = plan[i + 1];
    if (!dinner?.eaten || dinner.fastFoodOrderId || known?.[day.date]) return known;
    const lunch = next && isNextDay(day, next) ? mealIn(next, "lunch") : undefined;
    // Both as the plan had them. A dish somebody put on that lunch by hand is one to cook.
    const planned = (m: PlannedMeal | undefined) => m?.mealId === dinner.mealId && m.originalMealId === m.mealId;
    const two = dinner.batchRole === "cook" || (planned(dinner) && planned(lunch) && !isCustomRecipeId(dinner.mealId));
    return two ? { ...known, [day.date]: { mealId: dinner.mealId, plates: 2 as const } } : known;
  }, cooked);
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
  // With tomorrow's lunch swapped, its portion says nothing about the plate that was saved.
  if (cooked?.batchRole !== "cook" || mealIn(next, "lunch")?.batchRole !== "leftover" || !next) return undefined;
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
