import { isBatchable, markBatches } from "./batch";
import { CALORIE_FLOOR, PROTEIN_BAND_MIN, PROTEIN_G_PER_LB } from "./calc";
import { MEALS } from "./data/library";
import { isCustomRecipeId } from "./logic/customRecipes";
import { mealLikeScore } from "./logic/foodPrefs";
import { voteOf, type Taste } from "./logic/taste";
import { isTreat, mealsForSlot, proteinOf, treatsPerWeek, type PoolProfile } from "./mealPool";
import { getMeal } from "./plan";
import { MAX_PER_WEEK } from "./planner";
import { dayPortions, SWAP_DAY_KCAL_TOLERANCE } from "./portions";
import type { DailyPlan, Targets, UserProfile } from "./types";

/** Protein in a day's planned meals at their portions. */
export function dayProteinG(day: DailyPlan, calorieTarget: number): number {
  const portions = dayPortions(day, calorieTarget);
  return day.meals.reduce((sum, m) => sum + getMeal(m.mealId).proteinG * portions[m.slot].portion, 0);
}

const kcalOff = (day: DailyPlan, calorieTarget: number): number => {
  const portions = dayPortions(day, calorieTarget);
  return Math.abs(day.meals.reduce((sum, m) => sum + getMeal(m.mealId).calories * portions[m.slot].portion, 0) - calorieTarget);
};

/**
 * With only three plates of about the same size, now and then no set of quarter servings lands within 75 calories of
 * the target. That day gets another snack, or another breakfast, with which it does.
 */
export function fitCalories(plan: DailyPlan[], profile: PoolProfile, targets: Targets, favoriteMealIds: readonly string[] = [], foodDislikes: readonly string[] = [], foodLikes: readonly string[] = [], taste?: Taste): DailyPlan[] {
  const next = [...plan];
  next.forEach((day, index) => {
    if (kcalOff(day, targets.calorieTarget) <= SWAP_DAY_KCAL_TOLERANCE) return;
    const week = next.filter((d) => weekOf(d.dayNumber) === weekOf(day.dayNumber)).flatMap((d) => d.meals.map((m) => m.mealId));
    const near = new Set([next[index - 1], day, next[index + 1]].flatMap((d) => d?.meals.map((m) => m.mealId) ?? []));
    const protein = Math.min(targets.proteinFloorG, dayProteinG(day, targets.calorieTarget));
    const options = day.meals.filter((m) => (m.slot === "snack" || m.slot === "breakfast") && !isCustomRecipeId(m.mealId) && !favoriteMealIds.includes(m.mealId)).flatMap((m) =>
      mealsForSlot(m.slot, profile, foodDislikes, MEALS)
        .filter((meal) => !near.has(meal.id) && !isTreat(meal) && voteOf(taste, meal.id) >= 0 && week.filter((id) => id === meal.id).length < MAX_PER_WEEK)
        .map((meal) => ({ meal, day: { ...day, meals: day.meals.map((x) => (x === m ? { ...x, mealId: meal.id, originalMealId: meal.id } : x)) } })))
      .filter((option) => kcalOff(option.day, targets.calorieTarget) <= SWAP_DAY_KCAL_TOLERANCE)
      .map((option) => ({ ...option, short: Math.max(0, protein - dayProteinG(option.day, targets.calorieTarget)), liked: mealLikeScore(option.meal, foodLikes) }))
      .sort((a, b) => a.short - b.short || b.liked - a.liked || a.meal.id.localeCompare(b.meal.id));
    if (options.length) next[index] = options[0].day;
  });
  return next;
}

const weekOf = (dayNumber: number) => Math.floor((dayNumber - 1) / 7);

/**
 * Lifts days that fall short of the protein goal by trading a meal for one with more protein. Protein is a goal, not a
 * rule: a trade keeps the kind of protein (beef stays beef), the variety and the treats of the week, and a day that
 * can't get there stays as it is. A dinner cooked for two is traded together with its lunch, and the
 * pair is only split up when nothing else gets the day there. Calories never move, because portions are sized to the target either way.
 */
export function raiseProtein(
  plan: DailyPlan[],
  profile: PoolProfile & Pick<UserProfile, "sex"> & Partial<Pick<UserProfile, "startWeightKg" | "goalWeightKg">>,
  targets: Targets,
  favoriteMealIds: readonly string[] = [],
  foodDislikes: readonly string[] = [],
  foodLikes: readonly string[] = [],
  taste?: Taste,
): DailyPlan[] {
  const favorites = new Set(favoriteMealIds);
  // Also after a check-in that trims 100 calories.
  const levels = [0, 100].map((cut) => Math.min(targets.calorieTarget, Math.max(CALORIE_FLOOR[profile.sex], targets.calorieTarget - cut)));
  const lowest = (day: DailyPlan) => Math.min(...levels.map((kcal) => dayProteinG(day, kcal)));
  const treats = treatsPerWeek(profile);
  const next = [...plan];
  const pools = new Map((["breakfast", "lunch", "dinner", "snack"] as const).map((slot) => [slot, mealsForSlot(slot, profile, foodDislikes, MEALS).filter((meal) => voteOf(taste, meal.id) >= 0)]));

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

      const optionsFor = (split: boolean) => day.meals.flatMap((planned) => {
        if (split && !planned.batchRole) return [];
        // Their own recipes and hearted meals stay where they are.
        if (isCustomRecipeId(planned.mealId) || favorites.has(planned.mealId)) return [];
        const current = getMeal(planned.mealId);
        const otherSlot = planned.batchRole === "cook" ? "lunch" : "dinner";
        const otherIndex = !planned.batchRole || split ? null : planned.batchRole === "cook" ? index + 1 : index - 1;
        const other = otherIndex === null ? null : next[otherIndex];
        const beyond = otherIndex === null ? [] : next[2 * otherIndex - index]?.meals.map((m) => m.mealId) ?? [];
        const put = (d: DailyPlan, slot: string, id: string) => ({ ...d, meals: d.meals.map((m) => (m.slot === slot ? { ...m, mealId: id, originalMealId: id } : m)) });
        return pools.get(planned.slot)!
          .filter((meal) =>
            proteinOf(meal) === proteinOf(current) && !near.has(meal.id) && week.filter((id) => id === meal.id).length < (other ? 1 : MAX_PER_WEEK) &&
            (!other || (isBatchable(meal) && !beyond.includes(meal.id) && pools.get(otherSlot)!.includes(meal))) &&
            meal.proteinG / meal.calories > current.proteinG / current.calories &&
            (!isTreat(meal) || isTreat(current) || treatsNow < treats))
          .map((meal) => {
            const changed = put(day, planned.slot, meal.id);
            const now = lowest(changed);
            const alsoChanged = other && otherIndex !== null ? { index: otherIndex, day: put(other, otherSlot, meal.id) } : null;
            return { changed, alsoChanged, now, id: meal.id, rank: 3 * Number(favorites.has(meal.id)) + 2 * voteOf(taste, meal.id) + mealLikeScore(meal, foodLikes) - 2 * (month.get(meal.id) ?? 0) };
          });
      }).filter((option) => option.now > protein && (!option.alsoChanged || lowest(option.alsoChanged.day) >= Math.min(targets.proteinFloorG, lowest(next[option.alsoChanged.index]))));
      let options = optionsFor(false);
      if (!options.some((option) => option.now >= targets.proteinFloorG)) {
        const split = optionsFor(true).filter((option) => option.now >= targets.proteinFloorG);
        if (split.length) options = split;
        // Two trades can do what one can't. Without meat the goal is often out of reach, so those pairs are kept.
        else if (!options.length && profile.dietPreference !== "vegetarian") options = optionsFor(true);
      }
      const enough = options.filter((option) => option.now >= targets.proteinFloorG);
      const pick = enough.length
        ? enough.sort((a, b) => b.rank - a.rank || a.now - b.now || a.id.localeCompare(b.id))[0]
        : options.sort((a, b) => b.now + 3 * b.rank - (a.now + 3 * a.rank) || a.id.localeCompare(b.id))[0];
      if (!pick) return;
      next[index] = pick.changed;
      if (pick.alsoChanged) next[pick.alsoChanged.index] = pick.alsoChanged.day;
      next.splice(0, next.length, ...markBatches(next));
    }
  });
  return evenOut(next, lowest, (targets.proteinFloorG * PROTEIN_BAND_MIN) / PROTEIN_G_PER_LB);
}

/**
 * A day under 0.8 g per lb can trade a meal with a day of the same week that has protein to spare. The week keeps exactly
 * the same meals. A dinner cooked for two, its lunch and a person's own recipe stay where they are.
 */
function evenOut(plan: DailyPlan[], proteinG: (day: DailyPlan) => number, least: number): DailyPlan[] {
  let next = [...plan];
  const movable = (m: DailyPlan["meals"][number]) => !m.batchRole && !isCustomRecipeId(m.mealId);
  const has = (day: DailyPlan | undefined, id: string) => !!day?.meals.some((m) => m.mealId === id);
  for (let i = 0; i < next.length; i++) {
    for (let tries = 0; tries < 3 && proteinG(next[i]) < least; tries++) {
      let best: { low: number; j: number; day: DailyPlan; other: DailyPlan } | null = null;
      for (let j = 0; j < next.length; j++) {
        if (j === i || weekOf(next[j].dayNumber) !== weekOf(next[i].dayNumber)) continue;
        const before = Math.min(proteinG(next[i]), proteinG(next[j]));
        for (const mine of next[i].meals.filter(movable)) {
          const theirs = next[j].meals.find((m) => m.slot === mine.slot);
          if (!theirs || !movable(theirs) || theirs.mealId === mine.mealId) continue;
          const beside = (at: number, id: string) => has(next[at], id) || (at - 1 !== i && at - 1 !== j && has(next[at - 1], id)) || (at + 1 !== i && at + 1 !== j && has(next[at + 1], id));
          if (beside(i, theirs.mealId) || beside(j, mine.mealId)) continue;
          const put = (day: DailyPlan, id: string) => ({ ...day, meals: day.meals.map((m) => (m.slot === mine.slot ? { ...m, mealId: id, originalMealId: id } : m)) });
          const [day, other] = [put(next[i], theirs.mealId), put(next[j], mine.mealId)];
          const low = Math.min(least, proteinG(day), proteinG(other));
          if (low > before + 0.5 && (!best || low > best.low)) best = { low, j, day, other };
        }
      }
      if (!best) break;
      next = next.map((day, at) => (at === i ? best!.day : at === best!.j ? best!.other : day));
    }
  }
  return next;
}
