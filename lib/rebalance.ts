import type { LoggedFood } from "./logic/loggedFood";
import { computeDayMacros } from "./logic/macros";
import { getMeal, SLOT_LABEL } from "./plan";
import { dayPortions } from "./portions";
import type { DailyPlan, MealSlot, Targets } from "./types";

/**
 * "I ate out": fits the rest of the day around a meal that wasn't in the plan. The meals stay the same, only their
 * sizes change, in quarter servings. No meal is ever skipped or cut below half its planned size, however big the
 * other one was, and tomorrow never pays for today. Same input, same answer.
 */
const STEP = 0.25;
const SMALLEST = 0.5;
const BIGGEST = 1.5;
/** Room above the calorie target that may be used to get closer to the protein target. */
const PROTEIN_ROOM_KCAL = 50;

export interface AteOut {
  calories: number;
  proteinG: number;
  /** The planned meal it was eaten instead of; none when it came on top. */
  slot?: MealSlot;
  /** What it was, such as the restaurant's order. */
  name?: string;
}
type DayTargets = Pick<Targets, "calorieTarget" | "proteinFloorG">;

export interface Rebalanced {
  /** The day with the replaced meal ticked off, and its logged foods including this one. */
  day: DailyPlan;
  foods: LoggedFood[];
  /** The meals still to come, in servings. */
  changes: { slot: MealSlot; from: number; to: number }[];
  /** The whole day once everything is eaten. */
  calories: number;
  proteinG: number;
}

/** What to tell somebody who typed something that can't be right, or null. */
export function ateOutError({ calories, proteinG }: { calories: number | null; proteinG: number | null }): { calories?: string; proteinG?: string } | null {
  if (calories === null || calories < 20 || calories > 5000) return { calories: "Enter 20 to 5,000 kcal. A rough guess is fine." };
  if (proteinG === null || proteinG < 0 || proteinG > 400) return { proteinG: "Enter the grams of protein. A rough guess is fine." };
  // A gram of protein is 4 kcal. Some slack, because both numbers are guesses.
  if (proteinG * 4 > calories * 1.1 + 10) return { proteinG: `That's more protein than ${Math.round(calories).toLocaleString("en-US")} kcal can hold.` };
  return null;
}

export const isAteOut = (food: LoggedFood) => food.offPlan !== undefined;
export const ateOutFor = (foods: readonly LoggedFood[] | undefined, slot: MealSlot) => foods?.find((f) => f.offPlan?.slot === slot);

/** Sizes of the uneaten meals that bring the day to its targets. */
function resize(day: DailyPlan, foods: LoggedFood[], targets: DayTargets): Map<MealSlot, number> {
  const planned = dayPortions(day, targets.calorieTarget);
  const open = day.meals.filter((m) => !m.eaten && !m.fastFoodOrderId && !ateOutFor(foods, m.slot));
  const taken = new Set(open.map((m) => m.slot));
  // Everything that is settled already: eaten meals, orders and logged foods.
  const settled = computeDayMacros({ ...day, meals: day.meals.filter((m) => !taken.has(m.slot)) }, targets.calorieTarget, foods, dayPortions(day, targets.calorieTarget, foods));
  const rows = open.map((m) => {
    const meal = getMeal(m.mealId);
    const base = planned[m.slot].portion;
    const sizes: number[] = [];
    for (let p = Math.ceil((base * SMALLEST) / STEP) * STEP; p <= base * BIGGEST + 1e-9; p += STEP) sizes.push(p);
    return { slot: m.slot, base, sizes, kcal: meal.calories, protein: meal.proteinG };
  });

  let options: { sizes: number[]; kcal: number; protein: number }[] = [{ sizes: [], kcal: settled.calories, protein: settled.proteinG }];
  for (const row of rows) {
    options = options.flatMap((o) => row.sizes.map((size) => ({ sizes: [...o.sizes, size], kcal: o.kcal + size * row.kcal, protein: o.protein + size * row.protein })));
  }
  // On the target or just above it, like every other day: the target already holds the safe minimum.
  const enough = options.filter((o) => o.kcal >= targets.calorieTarget - 1e-6);
  const pool = enough.length ? enough : [options.at(-1)!]; // all of them at their biggest
  const least = Math.min(...pool.map((o) => o.kcal));
  const protein = (o: (typeof options)[number]) => Math.max(0, Math.round(targets.proteinFloorG - o.protein));
  /** How unevenly the change is spread over the meals. */
  const uneven = (o: (typeof options)[number]) => {
    const factors = o.sizes.map((size, i) => size / rows[i].base);
    const mean = factors.reduce((a, b) => a + b, 0) / factors.length;
    return factors.reduce((sum, f) => sum + (f - mean) ** 2, 0);
  };
  const best = pool
    .filter((o) => o.kcal <= Math.max(least, targets.calorieTarget + PROTEIN_ROOM_KCAL) + 1e-6)
    .map((o) => ({ o, protein: protein(o), uneven: uneven(o) }))
    .sort((a, b) => a.protein - b.protein || a.uneven - b.uneven || a.o.kcal - b.o.kcal)[0].o;
  return new Map(rows.map((r, i) => [r.slot, best.sizes[i]]));
}

/** Writes the sizes onto the newest meal eaten out, so they stay put while the rest of the day is eaten. */
function settle(day: DailyPlan, foods: LoggedFood[], targets: DayTargets, before: ReturnType<typeof dayPortions>): Rebalanced {
  const sizes = resize(day, foods, targets);
  const kcal: Partial<Record<MealSlot, number>> = {};
  for (const m of day.meals) {
    if (ateOutFor(foods, m.slot) || m.fastFoodOrderId) continue;
    kcal[m.slot] = (sizes.get(m.slot) ?? before[m.slot].portion) * getMeal(m.mealId).calories;
  }
  const newest = foods.findLastIndex(isAteOut);
  const next = foods.map((f, i) => (f.offPlan ? { ...f, offPlan: { ...(f.offPlan.slot && { slot: f.offPlan.slot }), ...(i === newest && { kcal }) } } : f));
  const total = computeDayMacros(day, targets.calorieTarget, next);
  return {
    day, foods: next, calories: total.calories, proteinG: total.proteinG,
    changes: day.meals.filter((m) => sizes.has(m.slot)).map((m) => ({ slot: m.slot, from: before[m.slot].portion, to: sizes.get(m.slot)! })),
  };
}

/** Logs a meal eaten out and fits the meals still to come around it. */
export function rebalance(day: DailyPlan, foods: readonly LoggedFood[], targets: DayTargets, meal: AteOut, id: string): Rebalanced {
  const before = dayPortions(day, targets.calorieTarget, foods);
  const slot = day.meals.some((m) => m.slot === meal.slot && !m.eaten) ? meal.slot : undefined;
  const food: LoggedFood = {
    id, name: meal.name ?? (slot ? `${SLOT_LABEL[slot]} out` : "Meal out"), servingSize: "1 meal", multiplier: 1,
    calories: meal.calories, proteinG: meal.proteinG, carbs: 0, fat: 0, fiber: 0, source: "ate-out", offPlan: slot ? { slot } : {},
  };
  // Ticked off, so that eating out never costs a complete day or the streak.
  const next = { ...day, meals: day.meals.map((m) => (m.slot === slot ? { ...m, eaten: true } : m)) };
  return settle(next, [...foods, food], targets, before);
}

/** Takes a meal eaten out back: the planned meal returns, and the others get their sizes back. */
export function undoAteOut(day: DailyPlan, foods: readonly LoggedFood[], targets: DayTargets, id: string): { day: DailyPlan; foods: LoggedFood[] } {
  const before = dayPortions(day, targets.calorieTarget, foods);
  const slot = foods.find((f) => f.id === id)?.offPlan?.slot;
  const left = foods.filter((f) => f.id !== id);
  const next = slot ? { ...day, meals: day.meals.map((m) => (m.slot === slot ? { ...m, eaten: false } : m)) } : day;
  return left.some(isAteOut) ? settle(next, left, targets, before) : { day: next, foods: left };
}

/** One calm sentence or two about the rest of the day. */
export function rebalanceNote({ changes, calories, proteinG }: Pick<Rebalanced, "changes" | "calories" | "proteinG">, targets: DayTargets): string {
  const left = targets.calorieTarget - calories;
  const protein = targets.proteinFloorG - proteinG;
  const parts: string[] = [];
  if (left >= 100) parts.push(`There's room for about ${Math.round(left / 10) * 10} kcal more. Add a snack so you eat enough today.`);
  else if (-left >= 150) parts.push(changes.length ? "A bigger day, and that's fine. Your other meals are lighter, and tomorrow's plan stays the same." : "All logged. Tomorrow's plan stays the same.");
  else parts.push(changes.length ? "The rest of your day fits your target." : "All logged. You're right on target.");
  if (protein >= 10) parts.push(`About ${Math.round(protein / 5) * 5} g of protein to go. Greek yogurt or a shake would help.`);
  return parts.join(" ");
}
