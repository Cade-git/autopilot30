import { getFastFood } from "./data/library";
import { mealLikeScore } from "./logic/foodPrefs";
import { mealsForSlot, type PoolProfile } from "./mealPool";
import { MUCH_SLOWER, totalMinutes } from "./mealTime";
import { getMeal } from "./plan";
import { dayPortions, outsideBand, SWAP_DAY_KCAL_TOLERANCE, WIDEST_REACH } from "./portions";
import type { DailyPlan, Meal, MealSlot, PlannedMeal } from "./types";

/**
 * Somebody ate something else. The rest of the day changes as little as it can: the meals still to come get another size,
 * and only when sizes can't do it does one become a lighter dish. That dish takes about as long to cook as the planned one,
 * and uses food that is at home or on the week's list when it can. Protein is a goal: it decides between two choices, never
 * adds food or brings in another dish. A day that is already over stays over: nothing is taken off tomorrow, and no meal is
 * ever left out.
 */

const STEP = 0.25;
/** Less than this of a cooked meal is a scrap. A lighter meal reads better. */
const SMALLEST = 0.75;
/** After a very big meal on a small plan, half a serving is the only thing that still fits. Never less. */
const HALF = 0.5;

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
  /** A meal that is in the fridge already: never another dish, and never a bigger plate than was put away. */
  cooked?: MealSlot;
  /** Eaten besides the plan. */
  extraKcal?: number;
  /** The day is over: write down what was eaten and leave the other meals alone. */
  past?: boolean;
  /** How many of a meal's foods would still have to be bought. */
  toBuy?: (meal: Meal) => number;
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
  /** What another dish asks of the cook, in points: a longer cooking time, food to buy, a dinner that was made for two. */
  bother: number;
}

const plate = (meal: Meal, portion: number, swapped = false, liked = 0, bother = 0): Plate => ({ meal, portion, kcal: meal.calories * portion, proteinG: meal.proteinG * portion, swapped, liked, bother });

const PER_MINUTE = 0.5;
const PER_FOOD = 5;
/** Changing a dinner cooked for two, or its lunch, changes two days. */
const SPLITS_A_PAIR = 60;

/** How much bigger a plate may get. A small bite in place of a big meal can need the second one. */
interface Sizes { times: number; servings: number; smallest: number }
const USUAL: Sizes = { times: 1.4, servings: 2, smallest: SMALLEST };
const ROOMY: Sizes = { times: 2.2, servings: 3, smallest: SMALLEST };
const LIGHT: Sizes = { ...USUAL, smallest: HALF };

/** Every size of the planned dish, and for each amount of calories the best other dish. */
function platesFor(planned: Plate, pool: readonly Meal[], ctx: RebalanceContext, growth: Sizes): { sizes: Plate[]; swaps: Plate[] } {
  const largest = planned.kcal * growth.times;
  const sizesOf = (meal: Meal, swapped: boolean, liked: number, bother: number) => {
    const out: Plate[] = [];
    for (let portion = growth.smallest; portion === growth.smallest || (portion * meal.calories <= largest && !(swapped && portion > growth.servings)); portion += STEP) out.push(plate(meal, portion, swapped, liked, bother));
    return out;
  };
  const byKcal = new Map<number, Plate>();
  const value = (p: Plate) => p.proteinG + 8 * p.liked - 4 * Math.abs(p.portion - 1) - p.bother;
  for (const meal of pool) {
    const bother = PER_MINUTE * Math.max(0, totalMinutes(meal) - totalMinutes(planned.meal)) + PER_FOOD * (ctx.toBuy?.(meal) ?? 0);
    for (const p of sizesOf(meal, true, mealLikeScore(meal, ctx.foodLikes), bother)) {
      const bucket = Math.floor(p.kcal / 25);
      const best = byKcal.get(bucket);
      if (!best || value(p) > value(best) || (value(p) === value(best) && p.meal.id < best.meal.id)) byKcal.set(bucket, p);
    }
  }
  return { sizes: sizesOf(planned.meal, false, 0, 0).filter((p) => p.portion !== planned.portion), swaps: [...byKcal.values()] };
}

interface Choice {
  plates: Plate[];
  /** Calories of the whole day. */
  kcal: number;
  touched: number;
  /** Calories outside what the day allows. */
  gap: number;
  score: number;
}

/** The plates for the meals still to come: other sizes before other dishes, and as few of them changed as the calories allow. */
function choosePlates(planned: Plate[], paired: boolean[], ready: boolean[], pools: (readonly Meal[])[], spent: { kcal: number; proteinG: number }, ctx: RebalanceContext, growth: Sizes): Choice {
  const highest = ctx.calorieTarget + NEAR;
  const lowest = Math.max(ctx.calorieTarget - NEAR, Math.min(ctx.calorieTarget, ctx.calorieFloor ?? 0));
  const options = planned.map((p, i) => platesFor(p, pools[i], ctx, ready[i] ? { ...growth, times: 1 } : growth));

  const judge = (plates: Plate[], touched: number): Choice => {
    const kcal = plates.reduce((sum, p) => sum + p.kcal, spent.kcal);
    const proteinG = plates.reduce((sum, p) => sum + p.proteinG, spent.proteinG);
    const moved = plates.reduce((sum, p, i) => sum + Math.abs(p.kcal - planned[i].kcal), 0);
    return {
      plates, kcal, touched,
      gap: Math.max(0, kcal - highest, lowest - kcal),
      score: Math.abs(kcal - ctx.calorieTarget) + 0.2 * moved + 3 * Math.max(0, ctx.proteinFloorG - proteinG)
        + plates.reduce((sum, p, i) => sum + (p.swapped ? p.bother - 10 * p.liked + (paired[i] ? SPLITS_A_PAIR : 0) : 0), 0),
    };
  };
  const better = (a: Choice, b: Choice | null) => !b || a.gap < b.gap - 1e-6 || (a.gap < b.gap + 1e-6 && a.score < b.score);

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
  for (let swaps = 0; swaps <= planned.length; swaps++) {
    for (let touched = swaps; touched <= planned.length; touched++) {
      const choice = best(touched, swaps);
      if (!choice) continue;
      if (choice.gap === 0) return choice;
      // Nothing fits so far: change more only for calories that make a difference.
      const step = Math.max(1, choice.touched - fallback.touched) * WORTH_KCAL;
      if (choice.gap <= fallback.gap - step) fallback = choice;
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
  if (!open.length || ctx.past) return { ...day, meals };
  const taken = new Set(meals.map((m) => m.mealId));
  const spentProtein = meals.filter((m) => !isOpen(m)).reduce((sum, m) => sum + plateProtein(m, m.portion!), 0);
  /** Changes only `these`; the other open meals stay as planned. */
  const choose = (these: PlannedMeal[], growth: Sizes = USUAL, slower = MUCH_SLOWER) => {
    const rest = open.filter((m) => !these.includes(m));
    return choosePlates(
      these.map((m) => plate(getMeal(m.mealId), m.portion!)),
      these.map((m) => !!m.batchRole),
      these.map((m) => m.slot === ctx.cooked),
      these.map((m) => m.slot === ctx.cooked ? [] : mealsForSlot(m.slot, ctx.profile, ctx.foodDislikes).filter((meal) => !taken.has(meal.id) && totalMinutes(meal) <= totalMinutes(getMeal(m.mealId)) + slower)),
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
  // Half a serving before a dish that takes longer to cook.
  if (choice.gap > 0 && choice.kcal > ctx.calorieTarget) {
    const light = choose(open, LIGHT);
    if (light.gap < choice.gap) [changing, choice] = [open, light];
  }
  // Only a dish that takes a little longer can bring the calories back. Never one that takes the whole evening.
  if (choice.gap > 0) {
    const slower = choose(open, choice.kcal > ctx.calorieTarget ? LIGHT : USUAL, 2 * MUCH_SLOWER);
    if (slower.gap === 0 || slower.gap <= choice.gap - WORTH_KCAL) [changing, choice] = [open, slower];
  }
  // Still short of the day's calories: bigger plates than usual, so nobody is left under what they need.
  if (choice.gap > 0 && choice.kcal < ctx.calorieTarget) {
    const roomy = choose(open, ROOMY);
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
  for (const smallest of [SMALLEST, HALF]) for (let reach = 1; reach <= WIDEST_REACH && best.score[0] > 0; reach++) walk([], total, 0, reach, smallest);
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
