import { isCooked, markBatches } from "./batch";
import { buildPersonalizedPlan, prefsOf } from "./demoPlan";
import { weekIndexFor } from "./groceries";
import { fitHousehold } from "./householdPlan";
import { settlePlan } from "./kitchen";
import { isCustomRecipeId } from "./logic/customRecipes";
import type { AppState, DailyPlan, PlannedMeal } from "./types";

/**
 * The first week a new taste can still change: not this one, and none they have already shopped for. What was bought for a
 * week counts too, for a tick goes when a meal changes and more is needed. Null when the month has no such week.
 */
export function nextOpenWeek(s: AppState, today: string): number | null {
  const now = s.plan.find((d) => d.date === today);
  if (!now) return null;
  const shopped = Object.entries(s.groceryChecks).filter(([, on]) => on).map(([key]) => Number(key.split(":")[0]));
  const bought = Object.values(s.stock ?? {}).flatMap((item) => Object.keys(item.lists ?? {}).map(Number));
  const from = Math.max(weekIndexFor(now.dayNumber), ...shopped, ...bought) + 1;
  return s.plan.some((d) => weekIndexFor(d.dayNumber) === from) ? from : null;
}

/**
 * Plans the coming weeks again with what they have liked and disliked since. This week stays, and so does every meal
 * they chose, wrote, ate or were invited to.
 */
export function replanForTaste(state: AppState, today: string): AppState {
  const s: AppState = { ...state, tasteWaiting: undefined };
  const from = nextOpenWeek(s, today);
  if (!s.profile || !s.targets || from === null) return s;
  const stays = s.plan.filter((d) => weekIndexFor(d.dayNumber) < from);
  const { plan: fresh } = buildPersonalizedPlan(s.profile, { ...prefsOf(s, undefined, today), kept: stays }, s.targets);
  if (fresh.length !== s.plan.length) return s;
  const theirs = (day: DailyPlan, m: PlannedMeal) =>
    m.eaten || isCooked(s.plan, s.cooked, day.dayNumber, m) || m.swapCount > 0 || !!m.fastFoodOrderId || isCustomRecipeId(m.mealId) || (m.slot === "dinner" && s.sharedDinners?.[day.date] === m.mealId);
  const plan = s.plan.map((day, i) => {
    if (weekIndexFor(day.dayNumber) < from) return day;
    const used = new Set(day.meals.filter((m) => theirs(day, m)).map((m) => m.mealId));
    return {
      ...day,
      meals: day.meals.map((m) => {
        const next = fresh[i].meals.find((x) => x.slot === m.slot);
        if (theirs(day, m) || !next || used.has(next.mealId)) return m;
        used.add(next.mealId);
        return next;
      }),
    };
  });
  return fitHousehold(settlePlan({ ...s, plan: markBatches(plan, s.cooked) }, today), today);
}
