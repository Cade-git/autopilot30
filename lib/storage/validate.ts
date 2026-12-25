import { PLAN_DAYS, STORAGE_VERSION } from "../config";
import { getFastFood } from "../data/fastFood";
import { MEALS } from "../data/meals";
import { isDateKey } from "../dates";
import { readPlanInput } from "../planRequest";
import type { AppState } from "../types";

/** Saved data can be damaged, outdated, or edited by hand. Anything the screens could trip over fails here. */
type Rec = Record<string, unknown>;
const isRecord = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);
const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const within = (v: unknown, min: number, max: number) => isNumber(v) && v >= min && v <= max;
const optional = (v: unknown, check: (v: unknown) => boolean) => v === undefined || check(v);
const isBool = (v: unknown) => typeof v === "boolean";

const MEAL_IDS = new Set(MEALS.map((m) => m.id));
const SLOTS = ["breakfast", "lunch", "dinner", "snack"];

const isMeal = (m: unknown) =>
  isRecord(m) && SLOTS.includes(m.slot as string) && MEAL_IDS.has(m.mealId as string) &&
  MEAL_IDS.has(m.originalMealId as string) && isBool(m.eaten) &&
  within(m.swapCount, 0, 1e6) && optional(m.fastFoodOrderId, (id) => !!getFastFood(id as string));

const isDay = (d: unknown, i: number) =>
  isRecord(d) && d.dayNumber === i + 1 && isDateKey(d.date) && Array.isArray(d.meals) && d.meals.length > 0 &&
  d.meals.every(isMeal) && new Set(d.meals.map((m) => m.slot)).size === d.meals.length;

const isLog = ([date, log]: [string, unknown]) =>
  isDateKey(date) && isRecord(log) && isBool(log.stepsDone) && optional(log.steps, isNumber) &&
  optional(log.weightKg, (n) => within(n, 1, 1000)) && optional(log.forgiven, isBool);

const isTargets = (t: unknown) =>
  isRecord(t) && [t.bmr, t.tdee, t.calorieTarget, t.proteinFloorG].every((n) => within(n, 1, 20_000)) &&
  within(t.stepTarget, 1, 1e6) &&
  isBool(t.floorApplied);

const isAdjustment = (a: unknown) =>
  isRecord(a) && isDateKey(a.decidedOn) && isDateKey(a.startsOn) && isBool(a.approved) &&
  within(a.calorieTarget, 1, 20_000) && within(a.stepTarget, 1, 1e6);

const isProfile = (p: unknown) =>
  isRecord(p) && typeof p.id === "string" && (p.units === "imperial" || p.units === "metric") && !!readPlanInput(p);

export function isAppState(v: unknown): v is AppState {
  return (
    isRecord(v) &&
    v.version === STORAGE_VERSION &&
    ["none", "demo", "paid"].includes(v.access as string) &&
    Array.isArray(v.plan) && v.plan.every(isDay) &&
    isRecord(v.logs) && Object.entries(v.logs).every(isLog) &&
    isRecord(v.groceryChecks) &&
    isRecord(v.settings) &&
    optional(v.adjustments, (a) => Array.isArray(a) && a.every(isAdjustment)) &&
    // A profile is only usable together with its targets and plan.
    (v.profile === null || (isProfile(v.profile) && isTargets(v.targets) && v.plan.length === PLAN_DAYS))
  );
}
