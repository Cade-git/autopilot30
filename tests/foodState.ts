import type { calcTargets } from "@/lib/calc";
import { applyLocalQuiz } from "@/lib/demoPlan";
import { emptyState } from "@/lib/state";
import { lbToKg } from "@/lib/units";
import type { AppState, DietPreference } from "@/lib/types";

export type { AppState, DietPreference };
export type BodyInputLike = Parameters<typeof calcTargets>[0];
export const START = "2027-01-04"; // a Monday

/** Somebody signed in, on day 1 of a fresh plan. */
export function person({ style = "everything", startLb = 180, goalLb = 155, dislikes = [] as string[] }: { style?: DietPreference; startLb?: number; goalLb?: number; dislikes?: string[] } = {}): AppState {
  const made = applyLocalQuiz(emptyState(), {
    sex: "female", age: 35, heightCm: 165, startWeightKg: lbToKg(startLb), goalWeightKg: lbToKg(goalLb), activityLevel: "light", dietPreference: style, mealsPerDay: 3, units: "imperial",
  }, START, false, "user-1", { foodDislikes: dislikes });
  if (typeof made === "string") throw new Error(made);
  return { ...made, access: "paid", planId: "p", profile: { ...made.profile!, id: "user-1" } };
}
