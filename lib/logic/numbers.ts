import { calcTargets, CALORIE_FLOOR, expectedLbPerWeek, maxDeficit, paceDeficit, PROTEIN_BAND_MAX, PROTEIN_FLOOR_MAX_G, PROTEIN_FLOOR_MIN_G, PROTEIN_G_PER_LB } from "../calc";
import { targetsOn } from "../checkin";
import type { AppState, Pace, Targets, UserProfile } from "../types";
import { formatWeight, kgToLb } from "../units";
import { FIRST_STEP_UP, rampEnds, STEP_BAND_LEVEL, WEEKLY_STEP_UP } from "./stepRamp";

export const PACE_LABEL: Record<Pace, string> = { gentle: "Relaxed", steady: "Steady", faster: "Faster" };

export interface NumberStep { id: string; title: string; value: string; text: string }

const num = (n: number) => Math.round(n).toLocaleString("en-US");

/** The arithmetic behind somebody's targets, one plain step at a time. The numbers add up to what Today shows. */
export function explainNumbers(
  state: Pick<AppState, "adjustments" | "personal"> & { profile: UserProfile; targets: Targets },
  today: string,
): NumberStep[] {
  const { profile, personal, adjustments } = state;
  const fresh = calcTargets({ ...profile, usualSteps: personal.usualSteps?.band });
  const now = targetsOn(state, today);
  const goalSteps = targetsOn({ targets: state.targets, adjustments }, today).stepTarget;
  const pace = profile.pace ?? "steady";
  const maintaining = profile.goalWeightKg >= profile.startWeightKg;
  const deficit = maintaining ? 0 : paceDeficit(profile);
  const floor = CALORIE_FLOOR[profile.sex];
  const steps: NumberStep[] = [
    {
      id: "burn", title: "What you burn in a day", value: `${num(fresh.tdee)} kcal`,
      text: `Your body uses about ${num(fresh.bmr)} kcal at rest, estimated from your age, height, weight and sex. With how active you are, that comes to about ${num(fresh.tdee)}.`,
    },
  ];
  if (maintaining) {
    steps.push({ id: "deficit", title: "Nothing taken off", value: "0 kcal", text: "Your goal is at or above your weight, so you eat about what you burn." });
  } else {
    const capped = maxDeficit(profile.startWeightKg) <= deficit + 1e-6;
    const lb = Math.round(expectedLbPerWeek(pace, profile.startWeightKg) * 10) / 10;
    steps.push({
      id: "deficit", title: `Minus your ${PACE_LABEL[pace].toLowerCase()} pace`, value: `−${num(deficit)} kcal`,
      text: `Eating a little less than you burn is what brings weight down. This aims for about ${lb} lb a week${capped ? ", held to 1% of your body weight a week" : ""}. Real weeks go up and down.`,
    });
  }
  if (fresh.floorApplied) {
    steps.push({
      id: "floor", title: "Raised to the safety floor", value: `${num(floor)} kcal`,
      text: `That would have been ${num(fresh.tdee - deficit)} kcal. We never go below ${num(floor)}, so your loss may be slower than your pace.`,
    });
  }
  const learned = now.calorieTarget - fresh.calorieTarget;
  if (learned !== 0) {
    steps.push({
      id: "learned", title: "Adjusted to your results", value: `${learned > 0 ? "+" : "−"}${num(Math.abs(learned))} kcal`,
      text: "Your weigh-ins showed that your body needed a little more or less than the estimate. We check once a week and move at most 100 kcal.",
    });
  }
  steps.push({ id: "calories", title: "Your calories", value: `${num(now.calorieTarget)} kcal`, text: "Rounded to the nearest 10. Your meals and portions are sized to land here." });

  const byGoal = profile.goalWeightKg <= profile.startWeightKg;
  const referenceKg = byGoal ? profile.goalWeightKg : profile.startWeightKg;
  const lb = kgToLb(referenceKg);
  const limit = now.proteinFloorG > PROTEIN_BAND_MAX * lb - 5 && PROTEIN_G_PER_LB * lb < PROTEIN_FLOOR_MIN_G
    ? " For your size we use the lowest amount we'd set."
    : PROTEIN_G_PER_LB * lb > PROTEIN_FLOOR_MAX_G ? ` We stop at ${PROTEIN_FLOOR_MAX_G} g, because more doesn't help.`
    : PROTEIN_G_PER_LB * lb < PROTEIN_FLOOR_MIN_G ? ` We don't go below ${PROTEIN_FLOOR_MIN_G} g.` : "";
  steps.push({
    id: "protein", title: "Protein", value: `${num(now.proteinFloorG)} g+`,
    text: `About ${PROTEIN_G_PER_LB} g for each pound of your ${byGoal ? "goal" : "current"} weight (${formatWeight(referenceKg, profile.units)}). Protein keeps you full and helps you hold on to muscle while you lose.${limit}`,
  });

  const usual = personal.usualSteps;
  const stepsText = profile.dailyStepTarget !== undefined
    ? "This is the step goal saved in your settings."
    : !usual ? "Set from how active you said you are."
    : now.stepTarget < goalSteps
      ? `You walk about ${num(STEP_BAND_LEVEL[usual.band])} on a normal day. We started ${num(FIRST_STEP_UP)} above that and add up to ${num(WEEKLY_STEP_UP)} each week until you reach ${num(goalSteps)}, around ${shortDate(rampEnds(usual, goalSteps))}.`
      : `You walk about ${num(STEP_BAND_LEVEL[usual.band])} on a normal day, and ${num(goalSteps)} is the full goal for how active you are.`;
  steps.push({ id: "steps", title: "Steps", value: num(now.stepTarget), text: stepsText });
  return steps;
}

const shortDate = (key: string) => new Date(`${key}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric" });
