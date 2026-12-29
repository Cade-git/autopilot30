import { DEMO_PROFILE_ID, FILMING_PROFILE_ID } from "./demo";
import { calcTargets } from "./calc";
import { addDays } from "./dates";
import { DEFAULT_NOTIFICATIONS } from "./logic/notifications";
import { generatePlan } from "./plan";
import { emptyState } from "./state";
import type { AppState, DailyLog, UserProfile } from "./types";
import { inToCm, lbToKg } from "./units";


const WEIGH_INS_LB = [180.0, 179.2, 179.8, 178.9, 179.4, 178.6];
const STEPS = [7200, 8450, 6100, 9030, 8100, 8800];

function demoProfile(startDate: string): UserProfile {
  return {
    id: DEMO_PROFILE_ID,
    units: "imperial",
    sex: "female",
    age: 35,
    heightCm: inToCm(65),
    startWeightKg: lbToKg(180),
    goalWeightKg: lbToKg(155),
    activityLevel: "light",
    dietPreference: "everything",
    mealsPerDay: 3,
    startDate,
    createdAt: new Date().toISOString(),
  };
}

/** The worked example from the blueprint, six days in, so today is Day 7 of 30. */
export function createDemoState(today: string): AppState {
  const profile = demoProfile(addDays(today, -6));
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

  return { ...emptyState(), access: "demo", profile, targets, plan, logs, cycleNumber: 1, cycleStartDate: profile.startDate };
}

/** Pre-populated Day-7 demo that `/demo` can open in one tap, stored only in demo isolation. */
export function createQuickDemoState(today: string): AppState {
  const sample = createDemoState(today);
  return {
    ...sample,
    access: "paid",
    profile: { ...sample.profile!, id: "demo-user-preview" },
  };
}

const STALLED_LB = [180.0, 178.9, 178.6, 178.3, 178.7, 178.0, 178.5, 178.2, 178.6, 177.9, 178.3, 178.5, 177.8, 178.4, 178.1];

/** Day 16, everything ticked off, weight flat for two weeks: shows the plan check-in. */
export function createStalledDemoState(today: string): AppState {
  const profile = demoProfile(addDays(today, -STALLED_LB.length));
  const targets = calcTargets(profile);
  const plan = generatePlan(profile).map((day) =>
    day.date < today ? { ...day, meals: day.meals.map((m) => ({ ...m, eaten: true })) } : day,
  );
  const logs: Record<string, DailyLog> = {};
  STALLED_LB.forEach((lb, i) => {
    const date = addDays(profile.startDate, i);
    logs[date] = { date, steps: 8000 + ((i * 370) % 1100), stepsDone: true, weightKg: lbToKg(lb) };
  });
  return { ...emptyState(), access: "demo", profile, targets, plan, logs, cycleNumber: 1, cycleStartDate: profile.startDate };
}

/** Day 1–12 weigh-ins: realistic wobble, 6.4 lb down by this morning. */
const FILMING_LB = [186.4, 186.1, 185.6, 185.8, 185.1, 184.7, 184.2, 183.9, 183.4, 183.6, 182.8, 180.0];
const FILMING_STEPS = [8120, 8450, 8180, 9030, 8340, 8760, 8210, 8890, 8540, 9100, 8320, 8400];
const FILMING_WATER = [3, 4, 3, 4, 4, 3, 4, 3, 4, 4, 3, 3];
const FILMING_WORKOUT = [false, true, false, true, false, true, false, true, false, true, false, false];

function filmingProfile(startDate: string): UserProfile {
  return {
    id: FILMING_PROFILE_ID,
    units: "imperial",
    sex: "female",
    age: 35,
    heightCm: inToCm(65),
    startWeightKg: lbToKg(FILMING_LB[0]),
    goalWeightKg: lbToKg(155),
    activityLevel: "light",
    dietPreference: "everything",
    mealsPerDay: 3,
    startDate,
    createdAt: "2026-01-01T00:00:00.000Z",
  };
}

/**
 * Camera-ready Day 12 of 30. Days 1–11 are complete; today has 3 of 4 meals,
 * steps already past the target, water at 3/4, and dinner still open to tap.
 */
export function createFilmingState(today: string): AppState {
  const profile = filmingProfile(addDays(today, -11));
  const targets = calcTargets(profile);

  const logs: Record<string, DailyLog> = {};
  FILMING_LB.forEach((lb, i) => {
    const date = addDays(profile.startDate, i);
    const steps = FILMING_STEPS[i];
    logs[date] = {
      date,
      steps,
      stepsDone: steps >= targets.stepTarget,
      weightKg: lbToKg(lb),
      water: FILMING_WATER[i],
      workout: FILMING_WORKOUT[i],
    };
  });

  return {
    ...emptyState(),
    access: "paid",
    planId: "filming",
    profile,
    targets,
    plan: generatePlan(profile, undefined, ["m01", "m07", "m21"]).map((day) => {
      if (day.dayNumber < 12) return { ...day, meals: day.meals.map((m) => ({ ...m, eaten: true })) };
      if (day.dayNumber > 12) return day;
      return {
        ...day,
        meals: day.meals.map((m) => ({ ...m, eaten: m.slot !== "dinner" })),
      };
    }),
    logs,
    favoriteMealIds: ["m01", "m07", "m21"],
    cycleNumber: 1,
    cycleStartDate: profile.startDate,
    settings: { installBannerDismissed: true, demoPillDismissed: true, notifications: { ...DEFAULT_NOTIFICATIONS } },
  };
}
