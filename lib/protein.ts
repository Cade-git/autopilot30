import { CALORIE_FLOOR } from "./calc";
import { mealFitsWeekCores, pickWeekCoreProteins, weekIndexForDay } from "./coreProteins";
import type { CustomRecipe } from "./logic/customRecipes";
import { mealAllowedByPrefs, mealLikeScore } from "./logic/foodPrefs";
import { safeMeals } from "./logic/allergens";
import { NO_FIT, type PlanFit } from "./logic/personal";
import { fitWeight, narrowToFit } from "./mealFit";
import { fitsSlot, getMeal, mealsForPlan, passesDietFilter } from "./plan";
import { dayPortions } from "./portions";
import type { DailyPlan, Meal, Targets, UserProfile } from "./types";

export function dayProteinG(day: DailyPlan, calorieTarget: number): number {
  const portions = dayPortions(day, calorieTarget);
  return day.meals.reduce((sum, m) => sum + getMeal(m.mealId).proteinG * portions[m.slot].portion, 0);
}

/** Keep the 30-day rotation from leaning on one high-protein meal. */
const MAX_MEAL_USES = 15;

/**
 * The rotation ignores protein, which leaves some days (mostly vegetarian ones) under the
 * protein floor. Checked at today's calories and after the cut a check-in may make. Swaps as few meals as it can on those days, preferring the least used.
 */
export function raiseProtein(
  plan: DailyPlan[],
  { dietPreference, sex }: Pick<UserProfile, "dietPreference" | "sex"> & { mealsPerDay?: 2 | 3 },
  targets: Targets,
  favoriteMealIds: readonly string[] = [],
  foodDislikes: readonly string[] = [],
  foodLikes: readonly string[] = [],
  customRecipes: readonly CustomRecipe[] = [],
  fit: PlanFit = NO_FIT,
): DailyPlan[] {
  const slots = [...new Set(plan.flatMap((d) => d.meals.map((m) => m.slot)))];
  const dietMeals = safeMeals(mealsForPlan(customRecipes), fit).filter((m) => passesDietFilter(m, dietPreference));
  const allowed = dietMeals.filter((m) => mealAllowedByPrefs(m, foodDislikes));
  // Keep disliked meals out whenever any diet-matched alternative remains.
  const liked = allowed.length ? allowed : dietMeals;
  const quickEnough = new Set(slots.flatMap((slot) => narrowToFit(liked.filter((m) => fitsSlot(m, slot)), fit)));
  const pool = liked.filter((m) => quickEnough.has(m));
  const favorites = new Set(favoriteMealIds);
  const weekCores = Array.from({ length: Math.ceil(plan.length / 7) || 1 }, (_, week) =>
    pickWeekCoreProteins(pool, dietPreference, week, foodLikes, foodDislikes, slots),
  );
  const coresOn = (dayNumber: number) => weekCores[weekIndexForDay(dayNumber)] ?? [];
  const clustered = (dayNumber: number, meals: Meal[]) => {
    const cores = coresOn(dayNumber);
    const fitting = meals.filter((meal) => mealFitsWeekCores(meal, cores) || favorites.has(meal.id));
    return fitting.length ? fitting : meals;
  };
  const levels = [0, 100].map((cut) => Math.min(targets.calorieTarget, Math.max(CALORIE_FLOOR[sex], targets.calorieTarget - cut)));
  const lowest = (day: DailyPlan) => Math.min(...levels.map((kcal) => dayProteinG(day, kcal)));
  const uses = new Map<string, number>();
  const count = (id: string, by: number) => uses.set(id, (uses.get(id) ?? 0) + by);
  plan.forEach((d) => d.meals.forEach((m) => count(m.mealId, 1)));

  const raised = plan.map((day) => {
    let best = day;
    let protein = lowest(day);
    for (let tries = 0; protein < targets.proteinFloorG && tries < day.meals.length * 2; tries++) {
      const swapPool = clustered(best.dayNumber, pool);
      const fromPool = (source: Meal[]) =>
        best.meals.flatMap((planned, i) =>
          source
            .filter((m) => fitsSlot(m, planned.slot) && !best.meals.some((p) => p.mealId === m.id))
            .map((m) => {
              const meals = best.meals.map((p, j) => (j === i ? { ...p, mealId: m.id, originalMealId: m.id } : p));
              const next = { ...best, meals };
              return { next, out: planned.mealId, in: m.id, protein: lowest(next) };
            }),
        );
      const clusteredOptions = fromPool(swapPool);
      const options = clusteredOptions.some((option) => option.protein > protein) ? clusteredOptions : fromPool(pool);
      const preferFavorite = (a: { in: string; out: string; protein: number }, b: { in: string; out: string; protein: number }) =>
        Number(favorites.has(b.in)) - Number(favorites.has(a.in)) ||
        Number(favorites.has(a.out)) - Number(favorites.has(b.out)) ||
        mealLikeScore(getMeal(b.in), foodLikes) - mealLikeScore(getMeal(a.in), foodLikes) ||
        fitWeight(getMeal(b.in), fit) - fitWeight(getMeal(a.in), fit);
      const byUses = (a: { in: string }, b: { in: string }) => (uses.get(a.in) ?? 0) - (uses.get(b.in) ?? 0);
      const underCap = (o: { in: string }) => (uses.get(o.in) ?? 0) < MAX_MEAL_USES;
      const enough = options.filter((o) => o.protein >= targets.proteinFloorG);
      const improving = options.filter((o) => o.protein > protein);
      const finish = enough.filter(underCap);
      const climb = improving.filter(underCap);
      const pick = finish.length
        ? finish.sort((a, b) => preferFavorite(a, b) || byUses(a, b) || b.protein - a.protein)[0]
        : enough.length
          ? enough.sort((a, b) => preferFavorite(a, b) || byUses(a, b) || b.protein - a.protein)[0]
          : climb.length
            ? climb.sort((a, b) => preferFavorite(a, b) || b.protein - a.protein || byUses(a, b))[0]
            : improving.sort((a, b) => preferFavorite(a, b) || b.protein - a.protein || byUses(a, b))[0];
      if (!pick || pick.protein <= protein) break;
      count(pick.out, -1);
      count(pick.in, 1);
      best = pick.next;
      protein = pick.protein;
    }
    return best;
  });
  return rebalanceUses(raised, pool, targets.proteinFloorG, sex, targets.calorieTarget, favorites, clustered);
}

/** After protein is raised, spread any meal that landed more than MAX_MEAL_USES times. */
function rebalanceUses(
  plan: DailyPlan[],
  pool: Meal[],
  proteinFloorG: number,
  sex: UserProfile["sex"],
  calorieTarget: number,
  favorites: ReadonlySet<string> = new Set(),
  clustered: (dayNumber: number, meals: Meal[]) => Meal[] = (_day, meals) => meals,
): DailyPlan[] {
  const uses = new Map<string, number>();
  const count = (id: string, by: number) => uses.set(id, (uses.get(id) ?? 0) + by);
  plan.forEach((d) => d.meals.forEach((m) => count(m.mealId, 1)));
  const levels = [0, 100].map((cut) => Math.min(calorieTarget, Math.max(CALORIE_FLOOR[sex], calorieTarget - cut)));
  const lowest = (day: DailyPlan) => Math.min(...levels.map((kcal) => dayProteinG(day, kcal)));

  return plan.map((day) => {
    let best = day;
    for (const planned of day.meals) {
      if ((uses.get(planned.mealId) ?? 0) <= MAX_MEAL_USES) continue;
      if (favorites.has(planned.mealId)) continue;
      const replacement = clustered(best.dayNumber, pool)
        .filter((m) => fitsSlot(m, planned.slot) && !best.meals.some((p) => p.mealId === m.id) && (uses.get(m.id) ?? 0) < MAX_MEAL_USES)
        .map((m) => {
          const meals = best.meals.map((p) => (p.slot === planned.slot ? { ...p, mealId: m.id, originalMealId: m.id } : p));
          return { meal: m, next: { ...best, meals }, protein: lowest({ ...best, meals }) };
        })
        .filter((o) => o.protein >= proteinFloorG)
        .sort((a, b) => (uses.get(a.meal.id) ?? 0) - (uses.get(b.meal.id) ?? 0) || b.meal.proteinG - a.meal.proteinG)[0];
      if (!replacement) continue;
      count(planned.mealId, -1);
      count(replacement.meal.id, 1);
      best = replacement.next;
    }
    return best;
  });
}
