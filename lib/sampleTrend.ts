import { addDays, daysBetween } from "./dates";
import type { AppState, DailyLog, Targets, UserProfile } from "./types";

type Ready = AppState & { profile: UserProfile; targets: Targets };

const DAYS = 24; // today is day 24 of 30
/** Everyday ups and downs in kg. The same every time, so a demo never looks different twice. */
const WOBBLE = [0.2, -0.1, 0.3, -0.3, 0.1, 0.4, -0.2, 0.1, -0.4, 0.2, 0.3, -0.1, -0.3, 0.2, 0.1, -0.2, 0.4, -0.1, -0.3, 0.1, 0.2, -0.2, 0, 0.1];
const NOT_WEIGHED = [4, 11, 17];
const STEPS_MISSED = [5, 12, 19];
const WATER = [3, 4, 4, 2, 4, 3, 4];

/** Only for the quiz demo, where everybody is on day 1 and would see an empty chart. */
export const needsSampleTrend = (s: Ready, today: string) =>
  daysBetween(s.profile.startDate, today) < DAYS && Object.values(s.logs).filter((l) => l.weightKg !== undefined).length < 5;

/**
 * The visitor's own plan as if it had started three weeks ago, ending at their weight today. What they tap in the demo
 * stays on top. The screen must say that this is a sample.
 */
export function withSampleTrend(s: Ready, today: string): Ready {
  const start = addDays(today, 1 - DAYS);
  // Kept inside what the badge calls a healthy pace.
  const weekly = Math.min(Math.max(((s.targets.tdee - s.targets.calorieTarget) * 7) / 7700, 0.2), s.profile.startWeightKg * 0.007);
  const losing = s.profile.goalWeightKg < s.profile.startWeightKg;
  const now = Math.max(0, daysBetween(s.profile.startDate, today));
  const logs: Record<string, DailyLog> = {};
  const plan = Array.from({ length: s.plan.length }, (_, i) => {
    const date = addDays(start, i);
    const source = s.plan[(now + i + s.plan.length * 2 - (DAYS - 1)) % s.plan.length];
    const past = i < DAYS - 1;
    if (past) {
      const left = DAYS - 1 - i;
      const water = 0.9 * Math.exp(-i / 4); // the quick first drop
      logs[date] = {
        date,
        steps: s.targets.stepTarget + (STEPS_MISSED.includes(i) ? -1900 : 250 + ((i * 370) % 1100)),
        stepsDone: !STEPS_MISSED.includes(i),
        water: WATER[i % WATER.length],
        ...(!NOT_WEIGHED.includes(i) && { weightKg: s.profile.startWeightKg + (losing ? (left * weekly) / 7 + water : 0) + WOBBLE[i] }),
      };
    }
    return { dayNumber: i + 1, date, meals: past ? source.meals.map((m, j) => ({ ...m, eaten: (i * 4 + j) % 13 !== 6 })) : source.meals };
  });
  for (const [date, log] of Object.entries(s.logs)) if (date >= today) logs[date] = log;
  return { ...s, profile: { ...s.profile, startDate: start }, plan, logs };
}
