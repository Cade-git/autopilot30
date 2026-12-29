import { applyCycleAdaptation, previewCycleAdaptation, type CalorieDecision } from "./adaptation";
import { calcTargets, CALORIE_FLOOR, goalOf, lowestCalories, rollingAverage } from "./calc";
import { CALORIE_STEP, getCheckIn, targetsOn } from "./checkin";
import { cycleNumberOf, cycleStartDateOf } from "./cycle";
import { addDays, daysBetween } from "./dates";
import { isDemo, isFilming } from "./demo";
import { isPlanFinished } from "./plan";
import type { AppState, NewTargets, NewTargetsWhy, Targets, UserProfile } from "./types";

/**
 * Targets follow the scale by themselves: every 14 days, and when a new 30 days starts. The weigh-ins are already in the
 * app, so nobody is asked for their weight again. The floors and the pace caps in lib/calc.ts hold here too.
 */

export const RECHECK_DAYS = 14;

const pick = (t: Targets) => ({ calorieTarget: t.calorieTarget, proteinFloorG: t.proteinFloorG, stepTarget: t.stepTarget });

/** The average of the week around the latest weigh-in of the last 14 days. One heavy morning changes nothing. */
function recentWeightKg(state: AppState, today: string): number | null {
  for (let i = 0; i < RECHECK_DAYS; i++) {
    const date = addDays(today, -i);
    const kg = state.logs[date]?.weightKg;
    if (kg !== undefined) return rollingAverage(state.logs, date) ?? kg;
  }
  return null;
}

/** Targets at a new weight, or null when nothing changes. */
function fourteenDays(state: AppState & { profile: UserProfile; targets: Targets }, today: string): AppState | null {
  const { profile } = state;
  const cycleStart = cycleStartDateOf(state);
  const last = state.adjustments.at(-1)?.decidedOn ?? "";
  if (daysBetween(last > cycleStart ? last : cycleStart, today) < RECHECK_DAYS) return null;
  const kg = recentWeightKg(state, today);
  if (kg === null) return null;

  const goal = goalOf(profile);
  const reached = goal !== "maintain" && (goalOf({ startWeightKg: kg, goalWeightKg: profile.goalWeightKg }) === "maintain" || (goal === "lose" ? kg < profile.goalWeightKg : kg > profile.goalWeightKg));
  const now = targetsOn(state, addDays(today, 1));
  const body = { ...profile, startWeightKg: kg, goalWeightKg: reached || goal === "maintain" ? kg : profile.goalWeightKg, dailyStepTarget: now.stepTarget };
  const base = calcTargets(body);
  // What earlier rechecks added or took off stays, on top of the new weight.
  const learned = now.calorieTarget - calcTargets(profile).calorieTarget;
  let why: NewTargetsWhy = reached ? "reached_goal" : "new_weight";
  let calorieTarget = reached ? base.calorieTarget : base.calorieTarget + learned;
  let stepTarget = now.stepTarget;
  if (goal === "lose" && !reached) {
    const check = getCheckIn(state, today);
    const lowest = lowestCalories(body);
    if (check?.kind === "raise_calories") {
      why = "losing_fast";
      calorieTarget = Math.max(calorieTarget, now.calorieTarget) + CALORIE_STEP;
    } else if (check?.kind === "lower_calories" && now.calorieTarget > lowest) {
      why = "held_steady";
      calorieTarget = Math.min(calorieTarget, now.calorieTarget - CALORIE_STEP);
    } else if (check?.kind === "lower_calories" || check?.kind === "add_steps") {
      why = "more_steps";
      stepTarget = check.kind === "add_steps" ? check.proposed.stepTarget : Math.min(now.stepTarget + 1000, Math.max(now.stepTarget, 12_000));
    }
    calorieTarget = Math.max(calorieTarget, lowest);
  }
  // Whatever earlier changes took off, holding steady and gaining never go under the floor either.
  calorieTarget = Math.max(calorieTarget, CALORIE_FLOOR[profile.sex]);
  calorieTarget = Math.round(calorieTarget / 10) * 10;
  const after = { calorieTarget, proteinFloorG: base.proteinFloorG, stepTarget };
  if (Math.abs(after.calorieTarget - now.calorieTarget) < 20 && after.proteinFloorG === now.proteinFloorG && after.stepTarget === now.stepTarget) return null;
  return {
    ...state,
    // Past days keep their calories through the list of adjustments. Protein has one value for the whole plan.
    targets: { ...state.targets, proteinFloorG: after.proteinFloorG },
    adjustments: [...state.adjustments, { decidedOn: today, startsOn: addDays(today, 1), approved: true, calorieTarget, stepTarget }],
    settings: { ...state.settings, newTargets: { on: today, why, kg, before: pick(now), after } },
  };
}

/** The biggest step the scale alone explains. More than this comes from an account that still had an older formula. */
const BIG_CHANGE = 150;

const WHY: Record<CalorieDecision, NewTargetsWhy> = {
  plateau_cut: "held_steady", rapid_relief: "losing_fast", maintenance: "reached_goal", on_pace: "new_weight", hold: "new_weight",
};

/** A new 30 days begins the first time the app opens after the last one ended. */
function thirtyDays(state: AppState & { profile: UserProfile; targets: Targets }, today: string): AppState | null {
  const preview = previewCycleAdaptation({ ...state, targets: targetsOn(state, today) }, today);
  const next = preview && applyCycleAdaptation(state, today, preview);
  if (!preview || !next?.targets) return null;
  const kg = preview.progress.latestWeightKg;
  const stuck = preview.calorieDecision === "plateau_cut" && preview.calorieDelta >= 0;
  const why = kg === null ? "no_weigh_in" : goalOf(state.profile) === "maintain" ? "new_weight"
    : stuck ? (preview.stepDelta > 0 ? "more_steps" : "new_weight")
    : preview.calorieDecision === "plateau_cut" && preview.calorieDelta < -BIG_CHANGE ? "new_weight" : WHY[preview.calorieDecision];
  const newTargets: NewTargets = { on: today, why, ...(kg === null ? {} : { kg }), before: pick(targetsOn(state, today)), after: pick(next.targets), month: cycleNumberOf(next) };
  return { ...next, settings: { ...next.settings, newTargets } };
}

/** The state with new targets when they are due, otherwise the same object. */
export function recheckTargets(state: AppState, today: string): AppState {
  if (!state.profile || !state.targets || !state.plan.length || isDemo(state) || isFilming(state)) return state;
  const ready = state as AppState & { profile: UserProfile; targets: Targets };
  const next = isPlanFinished(cycleStartDateOf(state), today) ? thirtyDays(ready, today) : fourteenDays(ready, today);
  return next ?? state;
}

const lb = (kg: number, units: UserProfile["units"]) => (units === "metric" ? `${(Math.round(kg * 10) / 10).toFixed(1)} kg` : `${Math.round(kg * 2.20462)} lb`);
const num = (n: number) => n.toLocaleString("en-US");

/** What the card says: one or two sentences on why. */
export function whyNewTargets(t: NewTargets, units: UserProfile["units"]): string {
  const change = t.after.calorieTarget - t.before.calorieTarget;
  const at = t.kg === undefined ? "" : lb(t.kg, units);
  const amount = `${num(Math.abs(change))} calories`;
  switch (t.why) {
    case "held_steady":
      return `Your weight has held steady${change < 0 ? `, so we took off ${amount} a day` : ""}. It's a small step on purpose.`;
    case "more_steps":
      return `Your weight has held steady and your food is already as low as we'll take it. A slightly longer walk is the next step: ${num(t.after.stepTarget)} steps a day.`;
    case "losing_fast":
      return `You've been losing faster than planned${change > 0 ? `, so we added ${amount} a day` : ""}. Slower is easier to keep up.`;
    case "reached_goal":
      return `You're at your goal weight. We set your day to about what you use, so you can hold steady at ${at}.`;
    case "no_weigh_in":
      if (Math.abs(change) >= 50) return "A new 30 days starts today. There was no weigh-in last month, so we worked out your targets again from your last known weight. Weigh in when you can and we'll adjust.";
      return "A new 30 days starts today. There was no weigh-in last month, so your targets stay close to where they were. Weigh in when you can and we'll adjust.";
    default:
      if (Math.abs(change) < 20) return `Your latest weigh-ins average ${at}. Your calories are still right for you.`;
      if (Math.abs(change) > BIG_CHANGE) return `Your latest weigh-ins average ${at}, so we worked out your calories again from there.`;
      return `Your latest weigh-ins average ${at}, so your body needs a little ${change < 0 ? "less" : "more"} energy than before.`;
  }
}
