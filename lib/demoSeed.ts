import { calcTargets } from "./calc";
import { addDays } from "./dates";
import { generatePlan } from "./plan";
import { emptyState } from "./state";
import type { AppState, DailyLog, UserProfile } from "./types";
import { inToCm, lbToKg } from "./units";

export const DEMO_PROFILE_ID = "demo";

const WEIGH_INS_LB = [180.0, 179.2, 179.8, 178.9, 179.4, 178.6];
const STEPS = [7200, 8450, 6100, 9030, 8100, 8800];

/** The worked example from the blueprint, six days in, so today is Day 7 of 30. */
export function createDemoState(today: string): AppState {
  const profile: UserProfile = {
    id: DEMO_PROFILE_ID,
    units: "imperial",
    sex: "female",
    age: 35,
    heightCm: inToCm(65),
    startWeightKg: lbToKg(180),
    goalWeightKg: lbToKg(155),
    activityLevel: "light",
    dietPreference: "standard",
    mealsPerDay: 3,
    startDate: addDays(today, -6),
    createdAt: new Date().toISOString(),
  };
  const targets = calcTargets(profile);

  const plan = generatePlan(profile).map((day) =>
    day.dayNumber > 6
      ? day
      : {
          ...day,
          meals: day.meals.map((m) => ({ ...m, eaten: !(day.dayNumber === 3 && m.slot === "lunch") })),
        },
  );

  const logs: Record<string, DailyLog> = {};
  WEIGH_INS_LB.forEach((lb, i) => {
    const date = addDays(profile.startDate, i);
    logs[date] = { date, steps: STEPS[i], stepsDone: STEPS[i] >= targets.stepTarget, weightKg: lbToKg(lb) };
  });

  return { ...emptyState(), access: "demo", profile, targets, plan, logs };
}
