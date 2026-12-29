import { MAX_PLAUSIBLE_AGE } from "../config";
import { minHealthyKg } from "../calc";
import { fromDisplayWeight, isPlausibleWeightKg, parseNumber, toDisplayWeight, weightUnit } from "../units";
import type { UnitSystem } from "../types";

/** Show quiz errors only after blur or a submit attempt, never for a partial in-progress value. */
export function showCommittedError(touched: boolean, submitted: boolean): boolean {
  return touched || submitted;
}

export function quizAgeError(typed: string, show: boolean): string | null {
  if (!show || typed.trim() === "") return null;
  const age = parseNumber(typed);
  const ageOk = age !== null && Number.isInteger(age) && age >= 18 && age <= MAX_PLAUSIBLE_AGE;
  if (ageOk) return null;
  return age !== null && age > MAX_PLAUSIBLE_AGE ? "Please check your age." : "Enter an age of 18 or older.";
}

export function quizHeightError(ok: boolean, typed: boolean, show: boolean): string | null {
  if (!show || !typed || ok) return null;
  return "Check your height.";
}

export function quizWeightError(text: string, units: UnitSystem, show: boolean): string | null {
  if (!show || text.trim() === "") return null;
  const value = parseNumber(text);
  const kg = value === null ? null : fromDisplayWeight(value, units);
  const ok = kg !== null && isPlausibleWeightKg(kg);
  return ok ? null : "That doesn't look right. Check the number and units.";
}

export function quizWeightTooLowError(
  text: string,
  units: UnitSystem,
  heightCm: number | null,
  show: boolean,
  kind: "current" | "goal",
): string | null {
  if (!show || text.trim() === "" || heightCm === null) return null;
  const value = parseNumber(text);
  if (value === null) return null;
  const kg = fromDisplayWeight(value, units);
  if (!isPlausibleWeightKg(kg) || kg >= minHealthyKg(heightCm)) return null;
  if (kind === "goal") {
    const lowest = `${Math.ceil(toDisplayWeight(minHealthyKg(heightCm), units))} ${weightUnit(units)}`;
    return `That's below the healthy range for your height. Choose ${lowest} or more.`;
  }
  return "You're already below the healthy range for your height, so a weight-loss plan isn't right for you. Please talk to a doctor.";
}
