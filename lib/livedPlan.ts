import { isCooked, markBatches, type Cooked } from "./batch";
import { getFastFood } from "./data/library";
import { MEALS } from "./data/meals";
import { isCustomRecipeId } from "./logic/customRecipes";
import { mealIsPlannable } from "./logic/foodPrefs";
import { hasMeat } from "./logic/recipeFit";
import { fastFoodAllowed, fitsSlot, getMeal, mealExists, passesDietFilter } from "./plan";
import type { DailyPlan, DietPreference, MealSlot, PlannedMeal } from "./types";

/** What the person eats now. Today's meals that go against it are replaced, also ones they swapped in themselves. */
export interface EatingRules {
  diet: DietPreference;
  /** Only when they were just changed. A disliked meal somebody picked on purpose otherwise stays. */
  foodDislikes?: readonly string[];
}

function mealSuits(id: string, { diet, foodDislikes }: EatingRules): boolean {
  if (!mealExists(id)) return false;
  const meal = getMeal(id);
  if (diet === "vegetarian" && (isCustomRecipeId(id) ? hasMeat(meal.ingredients) : !passesDietFilter(meal, diet))) return false;
  return !foodDislikes || mealIsPlannable(meal, foodDislikes);
}

/** Planned for later today, at home or eating out. */
function plateSuits(m: PlannedMeal, rules: EatingRules): boolean {
  const order = m.fastFoodOrderId ? getFastFood(m.fastFoodOrderId) : undefined;
  return order ? fastFoodAllowed(order, rules.diet) : mealSuits(m.mealId, rules);
}

/** Undoing a swap or an order brings the planned meal back, so that one has to suit them too. */
function withPlannedMeal(m: PlannedMeal, planned: PlannedMeal, rules: EatingRules): PlannedMeal {
  return {
    ...m,
    ...(m.fastFoodOrderId && !mealSuits(m.mealId, rules) ? { mealId: planned.mealId } : {}),
    // Eaten as it was planned: that is what happened, and there is nothing to go back to.
    ...(mealSuits(m.originalMealId, rules) || (m.eaten && m.mealId === m.originalMealId) ? {} : { originalMealId: planned.originalMealId }),
  };
}

function stillOnRebuiltPlan(rebuilt: readonly DailyPlan[], mealId: string): boolean {
  return rebuilt.some((day) => day.meals.some((meal) => meal.mealId === mealId || meal.originalMealId === mealId));
}

function canKeepUnchanged(prev: PlannedMeal, slot: PlannedMeal["slot"], rebuilt: readonly DailyPlan[]): boolean {
  return mealExists(prev.mealId) && fitsSlot(getMeal(prev.mealId), slot) && stillOnRebuiltPlan(rebuilt, prev.mealId);
}

/**
 * A meal that stayed (`fixed`) can be on the new day a second time. That other slot gets what these days had there, else
 * a dish the new plan has for the slot on another day, the nearest in calories first.
 */
function withoutRepeats(meals: PlannedMeal[], fixed: readonly MealSlot[], days: readonly DailyPlan[], rebuilt: readonly DailyPlan[], rules: EatingRules): PlannedMeal[] {
  const out = [...meals];
  out.forEach((m, i) => {
    if (fixed.includes(m.slot) || m.eaten || !out.some((other, n) => n !== i && other.mealId === m.mealId)) return;
    const near = (id: string) => Math.abs(getMeal(id).calories - getMeal(m.mealId).calories);
    const here = days.flatMap((day) => day.meals).sort((a, b) => Number(b.slot === m.slot) - Number(a.slot === m.slot)).map((x) => x.mealId);
    const there = rebuilt.flatMap((day) => day.meals.filter((x) => x.slot === m.slot)).map((x) => x.mealId).sort((a, b) => near(a) - near(b));
    const id = [...here, ...there].find((x) => mealSuits(x, rules) && fitsSlot(getMeal(x), m.slot) && !out.some((other) => other.mealId === x));
    if (id) out[i] = { slot: m.slot, mealId: id, originalMealId: id, swapCount: 0, eaten: false };
  });
  return out;
}

/**
 * After a settings or preference rebuild, keep days already lived.
 * Today keeps a meal when it was eaten, swapped, or still appears on the rebuilt
 * plan, so a reload or background rebuild cannot reshuffle Day 1. Meals that the
 * new plan dropped (diet change, dislike) are replaced, and so is a swapped meal
 * that goes against `rules`. A kept meal is never allowed to duplicate another
 * slot on the same day.
 */
export function keepLivedDays(previous: readonly DailyPlan[], rebuilt: DailyPlan[], today: string, rules: EatingRules, cooked?: Cooked): DailyPlan[] {
  const byDate = new Map(previous.map((day) => [day.date, day]));
  return capWeeklyRecipes(keepRecipesInWeek(rebuilt.map((day) => {
    const old = byDate.get(day.date);
    if (!old) return day;
    if (day.date < today) return old;
    /** In the fridge already: a new plan doesn't cook it again, or forget how to keep it. */
    const ready = old.meals.find((m) => isCooked(previous, cooked, old.dayNumber, m) && mealSuits(m.mealId, rules));
    if (day.date > today) {
      if (!ready) return day;
      const { portion: _portion, fastFoodOrderId: _order, ...lunch } = ready;
      return { ...day, meals: withoutRepeats(day.meals.map((m) => (m.slot === ready.slot ? lunch : m)), [ready.slot], [old, day], rebuilt, rules) };
    }

    const rows = day.meals.map((meal) => {
      const prev = old.meals.find((item) => item.slot === meal.slot);
      if (!prev) return { meal, kept: false, locked: false };
      const suits = plateSuits(prev, rules);
      if (prev.eaten || ((prev.swapCount > 0 || prev === ready) && suits)) return { meal: { ...withPlannedMeal(prev, meal, rules), slot: meal.slot }, kept: false, locked: true };
      // They no longer eat what they were going to order, and the plate is still there.
      if (prev === ready) return { meal: { ...prev, fastFoodOrderId: undefined }, kept: false, locked: true };
      return { meal, kept: false, locked: false, ...(suits ? { prev } : {}) };
    });

    const used = new Set(rows.filter((row) => row.locked).map((row) => row.meal.mealId));
    for (const row of rows) {
      if (row.locked || !row.prev) continue;
      if (canKeepUnchanged(row.prev, row.meal.slot, rebuilt) && !used.has(row.prev.mealId)) {
        row.meal = { ...row.prev, slot: row.meal.slot };
        row.kept = true;
        used.add(row.prev.mealId);
      }
    }

    // A rebuilt slot can still collide with a kept-unchanged meal. Prefer the rebuild for that kept slot.
    let changed = true;
    while (changed) {
      changed = false;
      const counts = new Map<string, number>();
      for (const row of rows) counts.set(row.meal.mealId, (counts.get(row.meal.mealId) ?? 0) + 1);
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        if (!row.kept || (counts.get(row.meal.mealId) ?? 0) < 2) continue;
        row.meal = day.meals[i];
        row.kept = false;
        changed = true;
      }
    }

    return { ...day, meals: withoutRepeats(rows.map((row) => row.meal), rows.filter((row) => row.locked).map((row) => row.meal.slot), [old, day], rebuilt, rules) };
  }), rebuilt, today, cooked), today, rules, cooked);
}

const weekOf = (dayNumber: number) => Math.floor((dayNumber - 1) / 7);

/**
 * Today keeps the meal it had, so a person's recipe the new plan put there would be missing from the week. It moves to a
 * later day of the same week, or takes today's place when no other day is left.
 */
function keepRecipesInWeek(plan: DailyPlan[], rebuilt: readonly DailyPlan[], today: string, cooked?: Cooked): DailyPlan[] {
  const at = plan.findIndex((day) => day.date === today);
  if (at < 0) return plan;
  const next = [...plan];
  const has = (day: DailyPlan | undefined, id: string) => !!day?.meals.some((meal) => meal.mealId === id);
  // Tomorrow too: a lunch that is in the fridge already may have taken a recipe's place.
  for (const { dayNumber, slot, mealId: id } of [rebuilt[at], rebuilt[at + 1]].flatMap((day) => day?.meals.map((meal) => ({ ...meal, dayNumber: day.dayNumber })) ?? [])) {
    const week = next.filter((day) => weekOf(day.dayNumber) === weekOf(dayNumber));
    if (!isCustomRecipeId(id) || week.some((day) => has(day, id))) continue;
    const mealOn = (day: DailyPlan) => day.meals.find((meal) => meal.slot === slot);
    const later = week.filter((day) => day.date > today && mealOn(day) && !isCustomRecipeId(mealOn(day)!.mealId) && !isCooked(next, cooked, day.dayNumber, mealOn(day)!));
    const now = mealOn(next[at]);
    const day = later.find((d) => !has(next[d.dayNumber], id)) ?? later[0]
      ?? (now && !now.eaten && !now.swapCount && !now.fastFoodOrderId && !isCustomRecipeId(now.mealId) && dayNumber === next[at].dayNumber && !isCooked(next, cooked, dayNumber, now) ? next[at] : undefined);
    if (!day) continue;
    next[next.indexOf(day)] = { ...day, meals: day.meals.map((meal) => (meal.slot === slot ? { ...meal, mealId: id, originalMealId: id } : meal)) };
  }
  return next;
}

/** After today's kept meals are restored, a recipe still appears at most twice in its week. */
function capWeeklyRecipes(plan: DailyPlan[], today: string, rules: EatingRules, cooked?: Cooked): DailyPlan[] {
  const next = plan.map((day) => ({ ...day, meals: day.meals.map((meal) => ({ ...meal })) }));
  for (let week = 0; week <= weekOf(next.length || 1); week++) {
    const counts = new Map<string, number>();
    for (const day of next) {
      if (weekOf(day.dayNumber) !== week) continue;
      for (const meal of day.meals) {
        if (isCustomRecipeId(meal.mealId)) counts.set(meal.mealId, (counts.get(meal.mealId) ?? 0) + 1);
      }
    }
    for (const [id, count] of counts) {
      let extra = count - 2;
      for (let i = next.length - 1; i >= 0 && extra > 0; i--) {
        const day = next[i];
        if (day.date < today || weekOf(day.dayNumber) !== week) continue;
        day.meals = day.meals.map((meal) => {
          if (extra <= 0 || meal.mealId !== id || meal.eaten) return meal;
          const taken = new Set(day.meals.map((item) => item.mealId));
          const swap = MEALS.find((item) => fitsSlot(item, meal.slot) && !taken.has(item.id) && mealSuits(item.id, rules));
          if (!swap) return meal;
          extra -= 1;
          return { ...meal, mealId: swap.id, originalMealId: swap.id, swapCount: 0 };
        });
      }
    }
  }
  return markBatches(next, cooked);
}
