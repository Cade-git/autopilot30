import { addDays, daysBetween } from "./dates";
import type { ActivityLevel, DailyLog, Pace, Sex, Targets, UserProfile } from "./types";
import { rampGoal, type StepBand } from "./logic/stepRamp";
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
> & { pace?: Pace; dailyStepTarget?: number; usualSteps?: StepBand };

export const STEP_TARGET_MIN = 6000;
export const STEP_TARGET_MAX = 12000;

/** About how many pounds a week each pace aims for. */
export const PACE_LB_PER_WEEK: Record<Pace, number> = { gentle: 0.5, steady: 1, faster: 1.5 };
export const KCAL_PER_LB = 3500;
/** Nothing aims to lose more than this share of body weight in a week. */
export const MAX_WEEKLY_LOSS = 0.01;

const PACE_DEFICIT: Record<Pace, number | null> = {
  gentle: 250,
  steady: null, // keep the activity-based 450 / 500 split
  faster: 750,
};

/** The largest daily calorie cut that stays within 1% of body weight a week. */
export const maxDeficit = (weightKg: number) => (kgToLb(weightKg) * MAX_WEEKLY_LOSS * KCAL_PER_LB) / 7;

/** Pounds a week this pace aims for at a weight. */
export const expectedLbPerWeek = (pace: Pace | undefined, weightKg: number) =>
  Math.min(PACE_LB_PER_WEEK[pace ?? "steady"], kgToLb(weightKg) * MAX_WEEKLY_LOSS);

/** Calories a day below what they burn, before the safety floor. */
export function paceDeficit(p: Pick<BodyInput, "pace" | "activityLevel" | "startWeightKg">): number {
  const wanted = (p.pace && PACE_DEFICIT[p.pace]) ?? (p.activityLevel === "moderate" || p.activityLevel === "very" ? 500 : 450);
  return Math.min(wanted, maxDeficit(p.startWeightKg));
}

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
  const deficit = maintaining ? 0 : paceDeficit(p);
  const floor = CALORIE_FLOOR[p.sex];
  const referenceLb = cleanLb(Math.min(kgToLb(p.goalWeightKg), kgToLb(p.startWeightKg)));
  const steps = p.dailyStepTarget !== undefined ? clamp(Math.round(p.dailyStepTarget), STEP_TARGET_MIN, STEP_TARGET_MAX)
    : p.usualSteps ? rampGoal(p.usualSteps, STEP_TARGET[p.activityLevel]) : STEP_TARGET[p.activityLevel];

  return {
    bmr: Math.round(bmr),
    tdee: Math.round(tdee),
    calorieTarget: roundTo(Math.max(tdee - deficit, floor), 10),
    proteinFloorG: proteinFloorFromLb(referenceLb),
    stepTarget: steps,
    floorApplied: tdee - deficit < floor,
  };
}

/** Approved floor: 0.85 g per lb of the lower of start and goal, clamped 90–210 g, rounded to 5 g. */
export const PROTEIN_G_PER_LB = 0.85;
export const PROTEIN_BAND_MIN = 0.8;
export const PROTEIN_BAND_MAX = 1.2;
export const PROTEIN_FLOOR_MIN_G = 90;
export const PROTEIN_FLOOR_MAX_G = 210;

/**
 * Protein grams for a reference bodyweight.
 * The 90–210 g clamp stays in place. The result is then kept at or under 1.2 g/lb of
 * that reference (and of goal/start, since the reference is the lower of the two).
 * Below ~75 lb the 90 g floor would exceed 1.2 g/lb, so the 1.2 g/lb cap wins and the
 * gram value may land under 90. Above ~262.5 lb the 210 g cap falls under 0.8 g/lb;
 * 210 g is the safer ceiling, so the floor stays at 210 g rather than climbing with weight.
 */
export function proteinFloorFromLb(referenceLb: number): number {
  const approved = roundTo(clamp(0.85 * referenceLb, PROTEIN_FLOOR_MIN_G, PROTEIN_FLOOR_MAX_G), 5);
  const maxSafe = PROTEIN_BAND_MAX * referenceLb;
  if (approved <= maxSafe + 1e-9) return approved;
  const stepped = Math.floor((maxSafe + 1e-9) / 5) * 5;
  if (stepped > 0 && stepped <= maxSafe + 1e-9) return stepped;
  return Math.max(0, Math.floor(maxSafe + 1e-9));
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
