import { CALORIE_FLOOR, KCAL_PER_KG } from "./calc";
import type { Targets, UserProfile } from "./types";
import { kgToLb } from "./units";

const kcal = (n: number) => (Math.round(n / 10) * 10).toLocaleString("en-US");

/** Weekly weight change implied by the calorie gap. Positive means loss, matching "Why this number?". */
export function weeklyPaceKg(targets: Pick<Targets, "tdee" | "calorieTarget">): number {
  return ((targets.tdee - targets.calorieTarget) * 7) / KCAL_PER_KG;
}

/** The same one-decimal pace "Why this number?" prints, in the profile's units. Positive means loss. */
export function displayedWeeklyPace(targets: Pick<Targets, "tdee" | "calorieTarget">, units: UserProfile["units"]): number {
  const kg = weeklyPaceKg(targets);
  return Number((units === "metric" ? kg : kgToLb(kg)).toFixed(1));
}

/** "Why this number?" under the calorie target. Reads the target in force, so it stays true after a check-in. */
export function whyThisTarget(targets: Pick<Targets, "tdee" | "calorieTarget">, profile: Pick<UserProfile, "sex" | "startWeightKg" | "goalWeightKg" | "units">): string {
  const uses = `We estimate your body uses about ${kcal(targets.tdee)} kcal a day, from your height, weight, age, and activity.`;
  const gap = targets.tdee - targets.calorieTarget;
  const losing = profile.goalWeightKg < profile.startWeightKg;
  if (losing && targets.calorieTarget <= CALORIE_FLOOR[profile.sex]) {
    return `${uses} Your target is ${kcal(targets.calorieTarget)}, the lowest we set for ${profile.sex === "female" ? "women" : "men"}. Slower is fine.`;
  }
  if (Math.abs(gap) < 20) return `${uses} Your target matches that, to hold your weight steady.`;
  if (gap < 0) return `${uses} Your target is about ${kcal(-gap)} above that.`;
  const paceValue = displayedWeeklyPace(targets, profile.units);
  const pace = `${paceValue.toFixed(1)} ${profile.units === "metric" ? "kg" : "lb"}`;
  return `${uses} Your target is about ${kcal(gap)} below that, a moderate cut. On paper that is around ${pace} a week. Real weeks vary.`;
}
