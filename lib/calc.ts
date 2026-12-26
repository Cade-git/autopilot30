import { addDays, daysBetween } from "./dates";
import type { ActivityLevel, DailyLog, Pace, Sex, Targets, UserProfile } from "./types";
import { kgToLb } from "./units";

const ACTIVITY_MULTIPLIER: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  very: 1.725,
};

const STEP_TARGET: Record<ActivityLevel, number> = {
  sedentary: 6500,
  light: 8000,
  moderate: 10000,
  very: 10000,
};

/** Nothing in the app may set a target below these. */
export const CALORIE_FLOOR: Record<Sex, number> = { female: 1350, male: 1600 };

export const clamp = (x: number, lo: number, hi: number) => Math.min(Math.max(x, lo), hi);
const roundTo = (x: number, step: number) => Math.round((x + 1e-9) / step) * step;
/** Undo lb→kg→lb float drift so exact .5 protein boundaries round consistently. */
const cleanLb = (lb: number) => Math.round((lb + 1e-9) * 10) / 10;

type BodyInput = Pick<
  UserProfile,
  "sex" | "age" | "heightCm" | "startWeightKg" | "goalWeightKg" | "activityLevel"
> & { pace?: Pace; dailyStepTarget?: number };

export const STEP_TARGET_MIN = 6000;
export const STEP_TARGET_MAX = 12000;

const PACE_DEFICIT: Record<Pace, number | null> = {
  gentle: 300,
  steady: null, // keep the activity-based 450 / 500 split
  faster: 600,
};

const HEALTHY_BMI = 18.5;
/** Lowest weight in the usual healthy range for a height. The app won't help anyone go below it. */
export const minHealthyKg = (heightCm: number) => HEALTHY_BMI * (heightCm / 100) ** 2;
export const isHealthyPlan = (p: Pick<BodyInput, "heightCm" | "startWeightKg" | "goalWeightKg">) =>
  Math.min(p.startWeightKg, p.goalWeightKg) >= minHealthyKg(p.heightCm);

/** Mifflin-St Jeor, unrounded. */
export function calcBmr(p: Pick<BodyInput, "sex" | "age" | "heightCm" | "startWeightKg">): number {
  return 10 * p.startWeightKg + 6.25 * p.heightCm - 5 * p.age + (p.sex === "female" ? -161 : 5);
}

export function calcTargets(p: BodyInput): Targets {
  const bmr = calcBmr(p);
  const tdee = bmr * ACTIVITY_MULTIPLIER[p.activityLevel];
  // Already at (or below) the goal: hold steady instead of cutting.
  const maintaining = p.goalWeightKg >= p.startWeightKg;
  const paceDeficit = p.pace ? PACE_DEFICIT[p.pace] : null;
  const deficit = maintaining ? 0 : paceDeficit ?? (p.activityLevel === "moderate" || p.activityLevel === "very" ? 500 : 450);
  const floor = CALORIE_FLOOR[p.sex];
  const referenceLb = cleanLb(Math.min(kgToLb(p.goalWeightKg), kgToLb(p.startWeightKg)));
  const steps = p.dailyStepTarget !== undefined ? clamp(Math.round(p.dailyStepTarget), STEP_TARGET_MIN, STEP_TARGET_MAX) : STEP_TARGET[p.activityLevel];

  return {
    bmr: Math.round(bmr),
    tdee: Math.round(tdee),
    calorieTarget: roundTo(Math.max(tdee - deficit, floor), 10),
    proteinFloorG: roundTo(clamp(0.85 * referenceLb, 90, 210), 5),
    stepTarget: steps,
    floorApplied: tdee - deficit < floor,
  };
}

type Logs = Record<string, DailyLog>;

/** Mean of weigh-ins on D−6…D. Missing days are skipped, never treated as zero. */
export function rollingAverage(logs: Logs, date: string): number | null {
  const weights: number[] = [];
  for (let i = 6; i >= 0; i--) {
    const w = logs[addDays(date, -i)]?.weightKg;
    if (w !== undefined) weights.push(w);
  }
  return weights.length ? weights.reduce((a, b) => a + b, 0) / weights.length : null;
}

export interface WeightPoint {
  date: string;
  weightKg: number | null;
  avgKg: number | null;
}

/** One point per calendar day from `start` to `end`, inclusive. */
export function weightSeries(logs: Logs, start: string, end: string): WeightPoint[] {
  const n = daysBetween(start, end);
  return Array.from({ length: Math.max(n + 1, 0) }, (_, i) => {
    const date = addDays(start, i);
    return { date, weightKg: logs[date]?.weightKg ?? null, avgKg: rollingAverage(logs, date) };
  });
}
