import { CALORIE_FLOOR } from "./calc";
import { MEALS } from "./data/library";
import { isCustomRecipeId } from "./logic/customRecipes";
import { mealLikeScore } from "./logic/foodPrefs";
import { isTreat, mealsForSlot, proteinOf, treatsPerWeek, type PoolProfile } from "./mealPool";
import { getMeal } from "./plan";
import { MAX_PER_WEEK } from "./planner";
import { dayPortions } from "./portions";
import type { DailyPlan, Targets, UserProfile } from "./types";

/** Protein in a day's planned meals at their portions. */
export function dayProteinG(day: DailyPlan, calorieTarget: number): number {
  const portions = dayPortions(day, calorieTarget);
  return day.meals.reduce((sum, m) => sum + getMeal(m.mealId).proteinG * portions[m.slot].portion, 0);
}

const weekOf = (dayNumber: number) => Math.floor((dayNumber - 1) / 7);

/**
 * Lifts days that fall short of the protein goal by trading a meal for one with more protein. Protein is a goal, not a
 * rule: a trade keeps the kind of protein (beef stays beef), the variety and the treats of the week, and a day that
 * can't get there stays as it is. Calories never move, because portions are sized to the target either way.
 */
export function raiseProtein(
  plan: DailyPlan[],
  profile: PoolProfile & Pick<UserProfile, "sex"> & Partial<Pick<UserProfile, "startWeightKg" | "goalWeightKg">>,
  targets: Targets,
  favoriteMealIds: readonly string[] = [],
  foodDislikes: readonly string[] = [],
  foodLikes: readonly string[] = [],
): DailyPlan[] {
  const favorites = new Set(favoriteMealIds);
  // Also after a check-in that trims 100 calories.
  const levels = [0, 100].map((cut) => Math.min(targets.calorieTarget, Math.max(CALORIE_FLOOR[profile.sex], targets.calorieTarget - cut)));
  const lowest = (day: DailyPlan) => Math.min(...levels.map((kcal) => dayProteinG(day, kcal)));
  const treats = treatsPerWeek(profile);
  const next = [...plan];
  const pools = new Map((["breakfast", "lunch", "dinner", "snack"] as const).map((slot) => [slot, mealsForSlot(slot, profile, foodDislikes, MEALS)]));

  next.forEach((_, index) => {
    for (let tries = 0; tries < 4; tries++) {
      const day = next[index];
      const protein = lowest(day);
      if (protein >= targets.proteinFloorG) return;
      const week = next.filter((d) => weekOf(d.dayNumber) === weekOf(day.dayNumber)).flatMap((d) => d.meals.map((m) => m.mealId));
      const near = new Set([next[index - 1], day, next[index + 1]].flatMap((d) => d?.meals.map((m) => m.mealId) ?? []));
      const month = new Map<string, number>();
      for (const d of next) for (const m of d.meals) month.set(m.mealId, (month.get(m.mealId) ?? 0) + 1);
      const treatsNow = week.filter((id) => isTreat(getMeal(id))).length;

      const options = day.meals.flatMap((planned) => {
        // Their own recipes and hearted meals stay where they are.
        if (isCustomRecipeId(planned.mealId) || favorites.has(planned.mealId)) return [];
        const current = getMeal(planned.mealId);
        return pools.get(planned.slot)!
          .filter((meal) =>
            proteinOf(meal) === proteinOf(current) && !near.has(meal.id) && week.filter((id) => id === meal.id).length < MAX_PER_WEEK &&
            meal.proteinG / meal.calories > current.proteinG / current.calories &&
            (!isTreat(meal) || isTreat(current) || treatsNow < treats))
          .map((meal) => {
            const changed = { ...day, meals: day.meals.map((m) => (m.slot === planned.slot ? { ...m, mealId: meal.id, originalMealId: meal.id } : m)) };
            const now = lowest(changed);
            return { changed, now, id: meal.id, rank: 3 * Number(favorites.has(meal.id)) + mealLikeScore(meal, foodLikes) - 2 * (month.get(meal.id) ?? 0) };
          });
      }).filter((option) => option.now > protein);
      const enough = options.filter((option) => option.now >= targets.proteinFloorG);
      const pick = enough.length
        ? enough.sort((a, b) => b.rank - a.rank || a.now - b.now || a.id.localeCompare(b.id))[0]
        : options.sort((a, b) => b.now + 3 * b.rank - (a.now + 3 * a.rank) || a.id.localeCompare(b.id))[0];
      if (!pick) return;
      next[index] = pick.changed;
    }
  });
  return next;
}
