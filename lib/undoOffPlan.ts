import { getMeal, mealExists } from "./plan";
import type { AppState, DailyPlan, MealSlot, OffPlanDay, OffPlanEat, PlannedMeal } from "./types";

/**
 * "I ate something else" can be taken back for as long as the day is on the plan. The device remembers the day as it was
 * before, so the other meals go back too. It isn't synced: on another device only the meal itself can be put back.
 */

const KEEP_DAYS = 3;
const mealAt = (day: DailyPlan, slot: MealSlot) => day.meals.find((m) => m.slot === slot);
const isWhat = (m: PlannedMeal | undefined, what: OffPlanEat["what"]) => !!m && ("orderId" in what ? m.fastFoodOrderId === what.orderId : m.mealId === what.mealId && !m.fastFoodOrderId);

/** What is remembered for a day, unless the plan was made again since or a meal on it is gone. */
export function offPlanDay(s: AppState, day: DailyPlan): OffPlanDay | null {
  const saved = s.offPlan?.[day.date];
  if (!saved || saved.before.meals.length !== day.meals.length) return null;
  const same = saved.before.meals.every((m) => mealAt(day, m.slot)?.originalMealId === m.originalMealId && mealExists(m.mealId));
  if (!same) return null;
  const eats = saved.eats.filter((eat) => isWhat(mealAt(day, eat.slot), eat.what));
  return eats.length ? { ...saved, eats } : null;
}

/** The meals of a day that can be put back to the planned one. */
export function offPlanSlots(s: AppState, day: DailyPlan): MealSlot[] {
  const eats = offPlanDay(s, day)?.eats ?? [];
  return day.meals.filter((m) => (m.eaten && m.fastFoodOrderId) || eats.some((eat) => eat.slot === m.slot)).map((m) => m.slot);
}

/** The day as it was planned, with what the person did to the other meals since. A dish they ate stays the one they ate. */
export function dayBefore({ before, after, eats }: OffPlanDay, now: DailyPlan): DailyPlan {
  return {
    ...before,
    meals: before.meals.map((m) => {
      const current = mealAt(now, m.slot)!;
      const then = mealAt(after, m.slot)!;
      if (eats.some((eat) => eat.slot === m.slot)) return m;
      const eaten = current.eaten;
      if (current.mealId !== then.mealId || current.fastFoodOrderId !== then.fastFoodOrderId) {
        const { portion: _portion, ...own } = current;
        return { ...own, ...(m.portion !== undefined && getMeal(own.mealId).id === m.mealId ? { portion: m.portion } : {}), eaten };
      }
      return eaten && !m.eaten && current.mealId !== m.mealId ? current : { ...m, eaten };
    }),
  };
}

export function rememberOffPlan(s: AppState, saved: OffPlanDay): AppState {
  const rest = Object.entries(s.offPlan ?? {}).filter(([date]) => date !== saved.before.date);
  return { ...s, offPlan: Object.fromEntries([...rest, [saved.before.date, saved] as const].sort(([a], [b]) => (a < b ? -1 : 1)).slice(-KEEP_DAYS)) };
}

export function forgetOffPlan(s: AppState, date: string): AppState {
  if (!s.offPlan?.[date]) return s;
  const { [date]: _gone, ...offPlan } = s.offPlan;
  return { ...s, offPlan };
}
