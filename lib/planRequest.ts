import { MAX_PLAUSIBLE_AGE } from "./config";
import { isDateKey } from "./dates";
import { fromSavedDiet, isEatingStyle, isOldDiet } from "./eatingStyle";
import type { Pace, UserProfile } from "./types";
import { STEP_TARGET_MAX, STEP_TARGET_MIN } from "./calc";
import { isPlausibleWeightKg } from "./units";

/** What the plan is built from. Nothing here identifies the person. */
export type PlanInput = Omit<UserProfile, "id" | "createdAt" | "units">;

const oneOf = <T,>(v: unknown, options: readonly T[]): v is T => options.includes(v as T);
const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Returns a clean copy with only the known fields, or null when anything is off. */
export function readPlanInput(v: unknown): PlanInput | null {
  if (typeof v !== "object" || v === null) return null;
  const { sex, age, heightCm, startWeightKg, goalWeightKg, activityLevel, dietPreference, quickMeals, mealsPerDay, startDate, pace, dailyStepTarget } =
    v as Record<string, unknown>;
  if (
    !oneOf(sex, ["female", "male"] as const) ||
    !isNumber(age) || !Number.isInteger(age) || age < 18 || age > MAX_PLAUSIBLE_AGE ||
    !isNumber(heightCm) || heightCm < 120 || heightCm > 230 ||
    !isNumber(startWeightKg) || !isPlausibleWeightKg(startWeightKg) ||
    !isNumber(goalWeightKg) || !isPlausibleWeightKg(goalWeightKg) ||
    !oneOf(activityLevel, ["sedentary", "light", "moderate", "very"] as const) ||
    // Accounts and older apps still say "standard" or "no_pork".
    (!isEatingStyle(dietPreference) && !isOldDiet(dietPreference)) ||
    (quickMeals !== undefined && typeof quickMeals !== "boolean") ||
    !oneOf(mealsPerDay, [2, 3] as const) ||
    !isDateKey(startDate) ||
    (pace !== undefined && !oneOf(pace, ["gentle", "steady", "faster"] as const)) ||
    (dailyStepTarget !== undefined && (!isNumber(dailyStepTarget) || dailyStepTarget < STEP_TARGET_MIN || dailyStepTarget > STEP_TARGET_MAX))
  ) {
    return null;
  }
  const diet = fromSavedDiet(dietPreference);
  return {
    sex, age, heightCm, startWeightKg, goalWeightKg, activityLevel, dietPreference: diet.style, mealsPerDay, startDate,
    ...(quickMeals || diet.quickMeals ? { quickMeals: true } : {}),
    ...(pace !== undefined ? { pace: pace as Pace } : {}),
    ...(dailyStepTarget !== undefined ? { dailyStepTarget } : {}),
  };
}
