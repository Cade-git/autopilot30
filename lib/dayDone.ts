import { cycleNumberOf } from "./cycle";
import { isDemo } from "./demo";
import { getMeal, mealExists } from "./plan";
import { dayChecklist } from "./progress";
import type { AppState, DailyPlan } from "./types";

export interface DayDone {
  /** Left out when only the meals are done: the day itself is not complete yet. */
  title?: string;
  /** What comes next. Only for today. */
  next?: string;
  complete: boolean;
}

/** Tomorrow in one line. */
function tomorrowLine(plan: DailyPlan[], day: DailyPlan): string | undefined {
  const tomorrow = plan.find((d) => d.dayNumber === day.dayNumber + 1);
  if (!tomorrow) return undefined;
  const dinner = day.meals.find((m) => m.slot === "dinner");
  const lunch = tomorrow.meals.find((m) => m.slot === "lunch");
  if (dinner?.batchRole === "cook" && dinner.eaten && lunch?.batchRole === "leftover") return "Tomorrow's lunch is already made.";
  const first = tomorrow.meals[0];
  if (!first || first.fastFoodOrderId || !mealExists(first.mealId)) return undefined;
  return `Tomorrow starts with ${getMeal(first.mealId).name}.`;
}

/** The line at the top of Today once a day is finished, and on the last day of the plan. */
export function dayDone(state: AppState, day: DailyPlan, today: string): DayDone | null {
  const { complete, mealsDone } = dayChecklist(day, state.logs[day.date]);
  const isToday = day.date === today;
  const last = day.dayNumber === state.plan.length;
  if (!complete) {
    if (!isToday) return null;
    if (last) return { title: "Last day of your 30.", complete };
    // The cooking and eating are over, steps or not: say what tomorrow brings.
    const next = mealsDone ? tomorrowLine(state.plan, day) : undefined;
    return next ? { next, complete } : null;
  }
  if (last) {
    // The sample doesn't go on by itself.
    return { title: "30 days, planned and done.", complete, ...(isToday && !isDemo(state) ? { next: `Month ${cycleNumberOf(state) + 1} is ready tomorrow.` } : {}) };
  }
  const next = isToday ? tomorrowLine(state.plan, day) : undefined;
  return { title: `Day ${day.dayNumber} complete. EasyLean on.`, complete, ...(next ? { next } : {}) };
}
