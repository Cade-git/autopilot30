import { MAX_PLAUSIBLE_AGE } from "../config";
import { isDateKey } from "../dates";
import { isPlausibleWeightKg } from "../units";
import type { ActivityLevel, DietPreference, Sex, UnitSystem, UserProfile } from "../types";

/** Quiz answers the plan formulas need. Pace and a custom step goal stay optional. */
export const REQUIRED_QUIZ_FIELDS = [
  "sex",
  "age",
  "heightCm",
  "startWeightKg",
  "goalWeightKg",
  "activityLevel",
  "dietPreference",
  "mealsPerDay",
] as const;

export type RequiredQuizField = (typeof REQUIRED_QUIZ_FIELDS)[number];

const SEXES: readonly Sex[] = ["female", "male"];
const ACTIVITIES: readonly ActivityLevel[] = ["sedentary", "light", "moderate", "very"];
const DIETS: readonly DietPreference[] = ["standard", "no_pork", "vegetarian", "microwave_only"];
const UNITS: readonly UnitSystem[] = ["imperial", "metric"];

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function fieldMissing(profile: Record<string, unknown>, field: RequiredQuizField): boolean {
  const value = profile[field];
  if (value === null || value === undefined || value === "") return true;
  switch (field) {
    case "sex":
      return !SEXES.includes(value as Sex);
    case "age":
      return !isNumber(value) || !Number.isInteger(value) || value < 18 || value > MAX_PLAUSIBLE_AGE;
    case "heightCm":
      return !isNumber(value) || value < 120 || value > 230;
    case "startWeightKg":
    case "goalWeightKg":
      return !isNumber(value) || !isPlausibleWeightKg(value);
    case "activityLevel":
      return !ACTIVITIES.includes(value as ActivityLevel);
    case "dietPreference":
      return !DIETS.includes(value as DietPreference);
    case "mealsPerDay":
      return value !== 2 && value !== 3;
  }
}

/** Missing or invalid required quiz answers on a saved profile object. */
export function missingRequiredQuizFields(profile: unknown): RequiredQuizField[] {
  if (!isRecord(profile)) return [...REQUIRED_QUIZ_FIELDS];
  return REQUIRED_QUIZ_FIELDS.filter((field) => fieldMissing(profile, field));
}

export function hasCompleteQuizAnswers(profile: unknown): profile is UserProfile {
  if (!isRecord(profile) || typeof profile.id !== "string" || !profile.id) return false;
  if (!UNITS.includes(profile.units as UnitSystem) && profile.units != null) return false;
  if (typeof profile.startDate === "string" && profile.startDate && !isDateKey(profile.startDate)) return false;
  return missingRequiredQuizFields(profile).length === 0;
}

/** A profile row that can be recovered: it has an id, even if quiz columns are still null. */
export function isRecoverableProfile(profile: unknown): boolean {
  return isRecord(profile) && typeof profile.id === "string" && profile.id.length > 0 && profile.id.length <= 60;
}
