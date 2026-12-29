import { getFastFood } from "./data/library";
import { mealLikeScore } from "./logic/foodPrefs";
import { mealsForSlot, type PoolProfile } from "./mealPool";
import { getMeal } from "./plan";
import { dayPortions, outsideBand, SWAP_DAY_KCAL_TOLERANCE, WIDEST_REACH } from "./portions";
import type { DailyPlan, Meal, MealSlot, PlannedMeal } from "./types";

/**
 * Somebody ate something else. The rest of the day changes as little as it can: one meal still to come gets another size,
 * or a lighter dish when that isn't enough, and a second meal is touched only when one can't do it. Protein is a goal: it
 * decides between two choices, never adds food. A day that is already over stays over: nothing is taken off tomorrow, and
 * no meal is ever left out.
 */

const STEP = 0.25;
/** Less than this of a cooked meal is a scrap. A lighter meal reads better. */
const SMALLEST = 0.75;

/** How far the day may land from its target before a meal is touched. */
const NEAR = SWAP_DAY_KCAL_TOLERANCE;
/** On a day that can't fit anymore, another meal has to take off at least this much to be worth changing. */
const WORTH_KCAL = 75;

export interface RebalanceContext {
  calorieTarget: number;
  proteinFloorG: number;
  /** The day is never planned below this. */
  calorieFloor?: number;
  /** A meal that stays as planned, whatever happens. */
  keep?: MealSlot;
  /** Eaten besides the plan. */
  extraKcal?: number;
  profile: PoolProfile;
  foodDislikes?: readonly string[];
  foodLikes?: readonly string[];
}

const plateKcal = (m: PlannedMeal, portion: number) => (m.fastFoodOrderId ? getFastFood(m.fastFoodOrderId)?.calories : undefined) ?? getMeal(m.mealId).calories * portion;
const plateProtein = (m: PlannedMeal, portion: number) => (m.fastFoodOrderId ? getFastFood(m.fastFoodOrderId)?.proteinG : undefined) ?? getMeal(m.mealId).proteinG * portion;

interface Plate {
  meal: Meal;
  portion: number;
  kcal: number;
  proteinG: number;
  /** Another dish than the planned one. */
  swapped: boolean;
  liked: number;
}

const plate = (meal: Meal, portion: number, swapped = false, liked = 0): Plate => ({ meal, portion, kcal: meal.calories * portion, proteinG: meal.proteinG * portion, swapped, liked });

/** How much bigger a plate may get. A small bite in place of a big meal can need the second one. */
const GROWTH = [{ times: 1.4, servings: 2 }, { times: 2.2, servings: 3 }] as const;

/** Every size of the planned dish, and for each amount of calories the best other dish. */
function platesFor(planned: Plate, pool: readonly Meal[], likes: readonly string[] | undefined, growth: (typeof GROWTH)[number]): { sizes: Plate[]; swaps: Plate[] } {
  const largest = planned.kcal * growth.times;
  const sizesOf = (meal: Meal, swapped: boolean, liked: number) => {
    const out: Plate[] = [];
    for (let portion = SMALLEST; portion === SMALLEST || (portion * meal.calories <= largest && !(swapped && portion > growth.servings)); portion += STEP) out.push(plate(meal, portion, swapped, liked));
    return out;
  };
  const byKcal = new Map<number, Plate>();
  const value = (p: Plate) => p.proteinG + 8 * p.liked - 4 * Math.abs(p.portion - 1);
  for (const meal of pool) {
    for (const p of sizesOf(meal, true, mealLikeScore(meal, likes))) {
      const bucket = Math.floor(p.kcal / 25);
      const best = byKcal.get(bucket);
      if (!best || value(p) > value(best) || (value(p) === value(best) && p.meal.id < best.meal.id)) byKcal.set(bucket, p);
    }
  }
  return { sizes: sizesOf(planned.meal, false, 0).filter((p) => p.portion !== planned.portion), swaps: [...byKcal.values()] };
}

interface Choice {
  plates: Plate[];
  /** Calories of the whole day. */
  kcal: number;
  touched: number;
  /** Calories outside what the day allows. */
  gap: number;
  proteinShortG: number;
  score: number;
}

/** The plates for the meals still to come, with as few of them changed as the calories and then the protein allow. */
function choosePlates(planned: Plate[], pools: (readonly Meal[])[], spent: { kcal: number; proteinG: number }, ctx: RebalanceContext, growth: (typeof GROWTH)[number]): Choice {
  const highest = ctx.calorieTarget + NEAR;
  const lowest = Math.max(ctx.calorieTarget - NEAR, Math.min(ctx.calorieTarget, ctx.calorieFloor ?? 0));
  const options = planned.map((p, i) => platesFor(p, pools[i], ctx.foodLikes, growth));

  const judge = (plates: Plate[], touched: number): Choice => {
    const kcal = plates.reduce((sum, p) => sum + p.kcal, spent.kcal);
    const proteinG = plates.reduce((sum, p) => sum + p.proteinG, spent.proteinG);
    const moved = plates.reduce((sum, p, i) => sum + Math.abs(p.kcal - planned[i].kcal), 0);
    return {
      plates, kcal, touched,
      gap: Math.max(0, kcal - highest, lowest - kcal),
      proteinShortG: Math.max(0, ctx.proteinFloorG - proteinG),
      score: Math.abs(kcal - ctx.calorieTarget) + 0.2 * moved - 10 * plates.reduce((sum, p) => sum + (p.swapped ? p.liked : 0), 0),
    };
  };
  const better = (a: Choice, b: Choice | null) => !b || a.gap < b.gap - 1e-6 || (a.gap < b.gap + 1e-6 && (a.proteinShortG < b.proteinShortG - 0.5 || (a.proteinShortG < b.proteinShortG + 0.5 && a.score < b.score)));

  /** The best day with exactly `touched` meals changed, `swaps` of them to another dish. */
  const best = (touched: number, swaps: number): Choice | null => {
    let found: Choice | null = null;
    const walk = (i: number, plates: Plate[], toTouch: number, toSwap: number) => {
      if (toTouch > planned.length - i || toSwap > toTouch) return;
      if (i === planned.length) {
        const choice = judge(plates, touched);
        if (better(choice, found)) found = choice;
        return;
      }
      walk(i + 1, [...plates, planned[i]], toTouch, toSwap);
      if (!toTouch) return;
      if (toTouch > toSwap) for (const p of options[i].sizes) walk(i + 1, [...plates, p], toTouch - 1, toSwap);
      if (toSwap) for (const p of options[i].swaps) if (!plates.some((other) => other.meal.id === p.meal.id)) walk(i + 1, [...plates, p], toTouch - 1, toSwap - 1);
    };
    walk(0, [], touched, swaps);
    return found;
  };

  let fallback = judge(planned, 0);
  for (let touched = 0; touched <= planned.length; touched++) {
    for (let swaps = 0; swaps <= touched; swaps++) {
      const choice = best(touched, swaps);
      if (!choice) continue;
      if (choice.gap === 0 && choice.proteinShortG < 0.5) return choice;
      // Nothing is perfect so far: change more only for calories that make a difference.
      const step = Math.max(1, choice.touched - fallback.touched) * WORTH_KCAL;
      if (fallback.gap > 0 && (choice.gap === 0 || choice.gap <= fallback.gap - step)) fallback = choice;
    }
  }
  return fallback;
}

/** Snacks have no fixed time. */
const isBefore = (a: MealSlot, b: MealSlot) => (a === "breakfast" && b !== "breakfast") || (a === "lunch" && b === "dinner");

/** The day with `slot` replaced by what was eaten and every meal given a fixed portion. */
export function rebalanceDay(day: DailyPlan, slot: MealSlot, patch: Partial<PlannedMeal>, ctx: RebalanceContext): DailyPlan {
  const before = dayPortions(day, ctx.calorieTarget, ctx.proteinFloorG);
  const meals: PlannedMeal[] = day.meals.map((m) => {
    if (m.slot !== slot) return { ...m, portion: before[m.slot].portion };
    const next = { ...m, ...patch };
    // One serving of a recipe that wasn't planned.
    return { ...next, portion: next.mealId === m.mealId ? before[m.slot].portion : 1 };
  });
  const isOpen = (m: PlannedMeal) => !m.eaten && !m.fastFoodOrderId && m.slot !== slot && m.slot !== ctx.keep;
  const spent = meals.filter((m) => !isOpen(m)).reduce((sum, m) => sum + plateKcal(m, m.portion!), ctx.extraKcal ?? 0);
  const open = meals.filter(isOpen);
  if (!open.length) return { ...day, meals };
  const taken = new Set(meals.map((m) => m.mealId));
  const spentProtein = meals.filter((m) => !isOpen(m)).reduce((sum, m) => sum + plateProtein(m, m.portion!), 0);
  /** Changes only `these`; the other open meals stay as planned. */
  const choose = (these: PlannedMeal[], growth: (typeof GROWTH)[number] = GROWTH[0]) => {
    const rest = open.filter((m) => !these.includes(m));
    return choosePlates(
      these.map((m) => plate(getMeal(m.mealId), m.portion!)),
      these.map((m) => mealsForSlot(m.slot, ctx.profile, ctx.foodDislikes).filter((meal) => !taken.has(meal.id))),
      { kcal: rest.reduce((sum, m) => sum + plateKcal(m, m.portion!), spent), proteinG: rest.reduce((sum, m) => sum + plateProtein(m, m.portion!), spentProtein) },
      ctx,
      growth,
    );
  };
  // A breakfast nobody ticked off isn't what pays for lunch, unless the meals after it can't.
  const later = open.filter((m) => !isBefore(m.slot, slot));
  let changing = later;
  let choice = choose(later);
  if (later.length < open.length && choice.gap > 0) {
    const all = choose(open);
    if (all.gap === 0 || all.gap <= choice.gap - WORTH_KCAL) [changing, choice] = [open, all];
  }
  // Still short of the day's calories: bigger plates than usual, so nobody is left under what they need.
  if (choice.gap > 0 && choice.kcal < ctx.calorieTarget) {
    const roomy = choose(open, GROWTH[1]);
    if (roomy.gap < choice.gap) [changing, choice] = [open, roomy];
  }
  const plates = choice.plates;
  return {
    ...day,
    meals: meals.map((m) => {
      const i = changing.indexOf(m);
      if (i < 0) return m;
      const { meal, portion, swapped } = plates[i];
      return { ...m, mealId: meal.id, portion, swapCount: m.swapCount + (swapped ? 1 : 0) };
    }),
  };
}

/**
 * A day that was resized keeps its portions, so another meal on it, or new calories, can push it out of its band. The
 * meals still to come then move by a quarter serving, as few of them as it takes. Never to another dish.
 */
export function settleDay(day: DailyPlan, ctx: Pick<RebalanceContext, "calorieTarget" | "proteinFloorG" | "calorieFloor" | "extraKcal">): DailyPlan {
  if (!day.meals.some((m) => m.portion !== undefined)) return day;
  const now = dayPortions(day, ctx.calorieTarget, ctx.proteinFloorG);
  const portions = day.meals.map((m) => now[m.slot].portion);
  const isOpen = (m: PlannedMeal) => !m.eaten && !m.fastFoodOrderId;
  const total = day.meals.reduce((sum, m, i) => sum + plateKcal(m, portions[i]), ctx.extraKcal ?? 0);
  let best = { steps: day.meals.map(() => 0), score: [outsideBand(total, ctx.calorieTarget, ctx.calorieFloor), 0, Math.abs(total - ctx.calorieTarget)] };
  const walk = (steps: number[], kcal: number, moved: number, reach: number, smallest: number) => {
    const m = day.meals[steps.length];
    if (!m) {
      const score = [outsideBand(kcal, ctx.calorieTarget, ctx.calorieFloor), moved, Math.abs(kcal - ctx.calorieTarget)];
      if (score.reduce((d, x, i) => d || x - best.score[i], 0) < 0) best = { steps, score };
      return;
    }
    const portion = portions[steps.length];
    for (let step = isOpen(m) ? -reach : 0; step <= (isOpen(m) ? reach : 0); step++) {
      if (step < 0 && portion + step * STEP < smallest) continue;
      walk([...steps, step], kcal + (step ? step * STEP * getMeal(m.mealId).calories : 0), moved + Math.abs(step), reach, smallest);
    }
  };
  // Half a serving only when nothing else brings the day back.
  for (const smallest of [SMALLEST, 0.5]) for (let reach = 1; reach <= WIDEST_REACH && best.score[0] > 0; reach++) walk([], total, 0, reach, smallest);
  if (best.steps.every((step) => step === 0) && day.meals.every((m) => m.portion !== undefined)) return day;
  return { ...day, meals: day.meals.map((m, i) => ({ ...m, portion: portions[i] + best.steps[i] * STEP })) };
}

/** Calories of the whole day as it now stands. */
export function dayKcal(day: DailyPlan, calorieTarget: number, extraKcal = 0): number {
  const portions = dayPortions(day, calorieTarget);
  return day.meals.reduce((sum, m) => sum + plateKcal(m, portions[m.slot].portion), extraKcal);
}

/** Said once, calmly. Null when the day fits. */
export function offPlanNote(day: DailyPlan, calorieTarget: number, extraKcal = 0): string | null {
  if (!day.meals.some((m) => m.portion !== undefined)) return null;
  const over = dayKcal(day, calorieTarget, extraKcal) - calorieTarget;
  if (over > SWAP_DAY_KCAL_TOLERANCE) return "Today will land a bit over, and that's fine. Eat your next meal as planned. Tomorrow is back to normal.";
  return "We adjusted today to fit what you ate.";
}
