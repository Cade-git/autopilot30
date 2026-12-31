import { addDays } from "./dates";
import type { AppState, DailyLog, DailyPlan } from "./types";

type Logs = Record<string, DailyLog>;

export interface DayChecklist {
  mealsEaten: number;
  mealsTotal: number;
  mealsDone: boolean;
  stepsDone: boolean;
  weighInDone: boolean;
  doneCount: number; // 0–2
  complete: boolean;
}

/** Meals and steps make a day. The scale is a help, and nobody has to step on it every morning to keep a streak. */
export function dayChecklist(day: DailyPlan, log: DailyLog | undefined): DayChecklist {
  const mealsEaten = day.meals.filter((m) => m.eaten).length;
  const mealsDone = mealsEaten === day.meals.length;
  const stepsDone = log?.stepsDone === true;
  const weighInDone = log?.weightKg !== undefined;
  const doneCount = Number(mealsDone) + Number(stepsDone);
  return {
    mealsEaten,
    mealsTotal: day.meals.length,
    mealsDone,
    stepsDone,
    weighInDone,
    doneCount,
    complete: doneCount === 2,
  };
}

/** Consecutive complete days ending today, or yesterday if today is still open. `earlier` is where the last 30 days left off. */
export function streak(plan: DailyPlan[], logs: Logs, today: string, earlier?: AppState["settings"]["streak"]): number {
  const byDate = new Map(plan.map((d) => [d.date, d]));
  const lastDate = plan.at(-1)?.date;
  if (!lastDate) return 0;
  // Once the 30 days are over, the plan's final day stands in for "today".
  let date = today > lastDate ? lastDate : today;

  let count = 0;
  let first = true;
  for (let day = byDate.get(date); day; day = byDate.get(date)) {
    const log = logs[date];
    if (!log?.forgiven) {
      if (dayChecklist(day, log).complete) count++;
      else if (!first) break;
    }
    first = false;
    date = addDays(date, -1);
  }
  return date === earlier?.through && date < plan[0].date ? count + earlier.days : count;
}

/** What the next 30 days carry over, so a new month doesn't start the count again. */
export function streakToCarry(state: AppState): AppState["settings"]["streak"] {
  const last = state.plan.at(-1);
  if (!last || (!state.logs[last.date]?.forgiven && !dayChecklist(last, state.logs[last.date]).complete)) return undefined;
  const days = streak(state.plan, state.logs, last.date, state.settings.streak);
  return days ? { through: last.date, days } : undefined;
}

/** At least half of the day's meals were eaten, planned or not. Steps and the scale have nothing to do with it. */
export const isFollowed = (day: DailyPlan): boolean => day.meals.filter((m) => m.eaten).length * 2 >= day.meals.length;

/** All the days they followed so far, this month and before. It only goes up: a missed day takes nothing away. */
export function daysFollowed(state: Pick<AppState, "plan" | "followedBefore" | "settings">): number {
  return state.plan.filter(isFollowed).length + (state.followedBefore ?? state.settings.streak?.days ?? 0);
}

/** Completed items ÷ (2 × elapsed days, forgiven days excluded), whole percent. */
export function adherence(plan: DailyPlan[], logs: Logs, today: string): number {
  const days = plan.filter((d) => d.date <= today && !logs[d.date]?.forgiven);
  if (!days.length) return 0;
  const done = days.reduce((sum, d) => sum + dayChecklist(d, logs[d.date]).doneCount, 0);
  return Math.round((done / (2 * days.length)) * 100);
}

/** Incomplete days before today that have not been forgiven yet. */
export function missedDays(plan: DailyPlan[], logs: Logs, today: string): DailyPlan[] {
  return plan.filter(
    (d) => d.date < today && !logs[d.date]?.forgiven && !dayChecklist(d, logs[d.date]).complete,
  );
}

export type DayStatus = "complete" | "partial" | "missed" | "forgiven" | "today" | "future";

export function dayStatus(day: DailyPlan, log: DailyLog | undefined, today: string): DayStatus {
  if (day.date > today) return "future";
  if (log?.forgiven) return "forgiven";
  const c = dayChecklist(day, log);
  if (c.complete) return "complete";
  if (c.doneCount > 0 || c.mealsEaten > 0) return "partial";
  return day.date === today ? "today" : "missed";
}
