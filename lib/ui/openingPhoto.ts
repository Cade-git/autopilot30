import { showDayPills } from "@/components/today/todayLayout";
import { cycleStartDateOf } from "@/lib/cycle";
import { mealPhotoSrc } from "@/lib/data/meals";
import { addDays } from "@/lib/dates";
import { MEAL_HOURS, mealNow } from "@/lib/mealNow";
import { currentDayNumber } from "@/lib/plan";
import type { AppState, DailyPlan } from "@/lib/types";
import { OPENING_KEY, OPENING_STYLE_ID } from "./openingScript";

/** Somebody who has not opened the app for longer than this sees the plain outline, as before. */
const DAYS_AHEAD = 7;

/**
 * For each date, p: the photo's address, l and e: the one from lunch time and from dinner time on, when it is another one,
 * and d: 1 when the row of day pills is above the card. An empty address is a meal without a photo.
 */
type Photos = Record<string, { p: string; l?: string; e?: string; d?: 1 }>;

const photoAt = (day: DailyPlan, hour: number): string => {
  const planned = mealNow(day, hour);
  return (planned && !planned.fastFoodOrderId && mealPhotoSrc(planned.mealId)) || "";
};

/** By date, so a phone opened after midnight never shows yesterday's meal. */
export function openingPhotos(state: Pick<AppState, "plan" | "profile" | "cycleStartDate">, today: string): Photos {
  const out: Photos = {};
  const start = cycleStartDateOf(state);
  if (!start) return out;
  for (let ahead = 0; ahead < DAYS_AHEAD; ahead++) {
    const date = addDays(today, ahead);
    const day = state.plan.find((d) => d.date === date);
    if (!day) continue;
    const [p, l, e] = [0, MEAL_HOURS.lunch, MEAL_HOURS.dinner].map((hour) => photoAt(day, hour));
    if (p || l || e) out[date] = { p, ...(l !== p && { l }), ...(e !== l && { e }), ...(showDayPills(currentDayNumber(start, date)) && { d: 1 as const }) };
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
