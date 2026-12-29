import { CALORIE_FLOOR, KCAL_PER_KG } from "./calc";
import type { Targets, UserProfile } from "./types";
import { kgToLb } from "./units";

const kcal = (n: number) => (Math.round(n / 10) * 10).toLocaleString("en-US");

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
  const kg = (gap * 7) / KCAL_PER_KG;
  const pace = profile.units === "metric" ? `${kg.toFixed(1)} kg` : `${kgToLb(kg).toFixed(1)} lb`;
  return `${uses} Your target is about ${kcal(gap)} below that, a moderate cut. On paper that is around ${pace} a week. Real weeks vary.`;
}
