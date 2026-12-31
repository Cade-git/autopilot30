import { showDayPills } from "@/components/today/todayLayout";
import { cycleStartDateOf } from "@/lib/cycle";
import { mealPhotoSrc } from "@/lib/data/meals";
import { addDays } from "@/lib/dates";
import { currentDayNumber } from "@/lib/plan";
import type { AppState, DailyPlan, PlannedMeal } from "@/lib/types";
import { OPENING_KEY, OPENING_STYLE_ID } from "./openingScript";

/** Somebody who has not opened the app for longer than this sees the plain outline, as before. */
const DAYS_AHEAD = 7;

/** For each date, p: the photo's address, and d: 1 when the row of day pills is above the card. */
type Photos = Record<string, { p: string; d?: 1 }>;

/** The meal Today puts on its card when it opens: the first that is not eaten yet. */
export const openingMeal = (day: DailyPlan): PlannedMeal | undefined => day.meals.find((m) => !m.eaten);

/** By date, so a phone opened after midnight never shows yesterday's meal. */
export function openingPhotos(state: Pick<AppState, "plan" | "profile" | "cycleStartDate">, today: string): Photos {
  const out: Photos = {};
  const start = cycleStartDateOf(state);
  if (!start) return out;
  for (let ahead = 0; ahead < DAYS_AHEAD; ahead++) {
    const date = addDays(today, ahead);
    const day = state.plan.find((d) => d.date === date);
    const planned = day && openingMeal(day);
    if (!planned || planned.fastFoodOrderId) continue;
    const photo = mealPhotoSrc(planned.mealId);
    if (photo) out[date] = { p: photo, ...(showDayPills(currentDayNumber(start, date)) && { d: 1 as const }) };
  }
  return out;
}

/** w: 1 once there is a weigh-in, because Progress has a chart and more rows from then on. */
export function saveOpening(state: AppState, today: string, box: Pick<Storage, "setItem"> = window.localStorage): void {
  try {
    box.setItem(OPENING_KEY, JSON.stringify({ days: openingPhotos(state, today), ...(Object.values(state.logs).some((log) => log.weightKg !== undefined) && { w: 1 }) }));
  } catch {
    // Blocked or full storage, or a plan that names a meal this device does not have yet: the outline shows instead.
  }
}

/** The outline is off the screen: a later one must not show a photo that has changed since. */
export function endOpening(): void {
  document.getElementById(OPENING_STYLE_ID)?.remove();
}
