import { PLAN_DAYS, STORAGE_VERSION } from "../config";
import { getFastFood } from "../data/fastFood";
import { MEALS } from "../data/meals";
import { isDateKey } from "../dates";
import { readPlanInput } from "../planRequest";
import { isCustomRecipeId, isCustomRecipeList, normalizeCustomRecipes } from "../logic/customRecipes";
import { isFoodPrefList } from "../logic/foodPrefs";
import { isLoggedFoods } from "../logic/loggedFood";
import { isNotificationPrefs } from "../logic/notifications";
import { isWaterAdds, isWaterUnit, WATER_OZ_MAX, WATER_TARGET_MAX_OZ, WATER_TARGET_MIN_OZ } from "../logic/water";
import { isWorkoutLogList, isWorkoutMode } from "../logic/workouts";
import { normalizeReviewDismissCount, normalizeReviewTimestamp } from "../review/prompt";
import { normalizePushPreferences } from "../logic/pushSchedule";
import { LOG_FIELDS, stable } from "../sync";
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
const knownMealId = (id: unknown, extra: ReadonlySet<string>) => typeof id === "string" && (MEAL_IDS.has(id) || extra.has(id) || isCustomRecipeId(id));

const isMealValue = (m: unknown, extra: ReadonlySet<string> = new Set()) =>
  isRecord(m) && knownMealId(m.mealId, extra) &&
  knownMealId(m.originalMealId, extra) && isBool(m.eaten) &&
  within(m.swapCount, 0, 1e6) && optional(m.fastFoodOrderId, (id) => !!getFastFood(id as string));

const isMeal = (m: unknown, extra: ReadonlySet<string>) => isRecord(m) && SLOTS.includes(m.slot as string) && isMealValue(m, extra);

const isDay = (d: unknown, i: number, extra: ReadonlySet<string>) =>
  isRecord(d) && d.dayNumber === i + 1 && isDateKey(d.date) && Array.isArray(d.meals) && d.meals.length > 0 &&
  d.meals.every((meal) => isMeal(meal, extra)) && new Set(d.meals.map((m) => m.slot)).size === d.meals.length;

const LOG_CHECKS: Record<(typeof LOG_FIELDS)[number], (v: unknown) => boolean> = {
  steps: isNumber,
  stepsDone: isBool,
  weightKg: (n) => within(n, 1, 1000),
  forgiven: isBool,
  water: (n) => Number.isInteger(n) && within(n, 0, 4),
  waterOz: (n) => Number.isInteger(n) && within(n, 0, WATER_OZ_MAX),
  waterAdds: isWaterAdds,
  workout: isBool,
  extraFoods: isLoggedFoods,
};
const isLog = ([date, log]: [string, unknown]) =>
  isDateKey(date) && isRecord(log) && isBool(log.stepsDone) && LOG_FIELDS.every((f) => optional(log[f], LOG_CHECKS[f]));

const isTargets = (t: unknown) =>
  isRecord(t) && [t.bmr, t.tdee, t.calorieTarget, t.proteinFloorG].every((n) => within(n, 1, 20_000)) &&
  within(t.stepTarget, 1, 1e6) &&
  isBool(t.floorApplied);

const isAdjustment = (a: unknown) =>
  isRecord(a) && isDateKey(a.decidedOn) && isDateKey(a.startsOn) && isBool(a.approved) &&
  within(a.calorieTarget, 1, 20_000) && within(a.stepTarget, 1, 1e6);

const isProfile = (p: unknown) =>
  isRecord(p) && typeof p.id === "string" && (p.units === "imperial" || p.units === "metric") && !!readPlanInput(p);

const isFavoriteMealIds = (ids: unknown) =>
  Array.isArray(ids) && ids.length <= MEALS.length && ids.every((id) => typeof id === "string" && MEAL_IDS.has(id)) &&
  new Set(ids).size === ids.length;

export function isAppState(v: unknown): v is AppState {
  const extra = new Set(normalizeCustomRecipes(isRecord(v) ? v.customRecipes : []).map((r) => r.id));
  return (
    isRecord(v) &&
    v.version === STORAGE_VERSION &&
    ["none", "demo", "paid"].includes(v.access as string) &&
    Array.isArray(v.plan) && v.plan.every((day, i) => isDay(day, i, extra)) &&
    optional(v.planId, (id) => typeof id === "string") &&
    isRecord(v.logs) && Object.entries(v.logs).every(isLog) &&
    isRecord(v.groceryChecks) &&
    isRecord(v.settings) &&
    optional(v.adjustments, (a) => Array.isArray(a) && a.every(isAdjustment)) &&
    optional(v.favoriteMealIds, isFavoriteMealIds) &&
    optional(v.foodDislikes, isFoodPrefList) &&
    optional(v.foodLikes, isFoodPrefList) &&
    optional(v.customRecipes, isCustomRecipeList) &&
    optional(v.cycleNumber, (n) => Number.isInteger(n) && within(n, 1, 10_000)) &&
    optional(v.cycleStartDate, (d) => d === "" || isDateKey(d)) &&
    optional(v.waterTargetOz, (n) => n === null || (Number.isInteger(n) && within(n, WATER_TARGET_MIN_OZ, WATER_TARGET_MAX_OZ))) &&
    optional(v.waterUnit, isWaterUnit) &&
    optional(v.workoutMode, isWorkoutMode) &&
    optional(v.workoutLogs, isWorkoutLogList) &&
    optional(v.reviewPromptShownAt, (t) => t === null || normalizeReviewTimestamp(t) === t) &&
    optional(v.reviewPromptDismissCount, (n) => n === normalizeReviewDismissCount(n) && typeof n === "number") &&
    optional(v.reviewPromptLastDismissedAt, (t) => t === null || normalizeReviewTimestamp(t) === t) &&
    optional(v.reviewSubmittedAt, (t) => t === null || normalizeReviewTimestamp(t) === t) &&
    isNotificationPrefs((v.settings as { notifications?: unknown }).notifications) &&
    // A profile is only usable together with its targets and plan.
    (v.profile === null || (isProfile(v.profile) && isTargets(v.targets) && v.plan.length === PLAN_DAYS))
  );
}

const PLAN_ID = /^[\w-]{1,40}$/;
const only = (v: Rec, names: string[]) => Object.keys(v).every((k) => names.includes(k));
const PROFILE_FIELDS = ["id", "units", "sex", "age", "heightCm", "startWeightKg", "goalWeightKg", "activityLevel", "dietPreference", "mealsPerDay", "pace", "dailyStepTarget", "startDate", "createdAt"];
const isTimestamp = (v: unknown) => typeof v === "string" && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString() === v;
const shortText = (v: unknown) => typeof v === "string" && v.length <= 60;

/** One synced value (see lib/sync.ts). The server saves nothing that fails this. */
export function isEntry(key: string, value: unknown): boolean {
  if (key.length > 300) return false;
  const [kind, a, b, c, extra] = key.split(":");
  if (kind === "log") {
    const check = LOG_CHECKS[b as keyof typeof LOG_CHECKS];
    return c === undefined && LOG_FIELDS.includes(b as never) && isDateKey(a) && a >= "2020" && a < "2100" && (value === null || check(value));
  }
  if (key === "core") {
    return isRecord(value) && only(value, ["planId", "profile", "targets"]) && PLAN_ID.test(String(value.planId)) &&
      isProfile(value.profile) && only(value.profile as Rec, PROFILE_FIELDS) &&
      shortText((value.profile as Rec).id) && isTimestamp((value.profile as Rec).createdAt) &&
      isTargets(value.targets) && Object.keys(value.targets as Rec).length === 6;
  }
  if (key === "favorites") return value === null || isFavoriteMealIds(value);
  if (key === "foodDislikes" || key === "foodLikes") return value === null || isFoodPrefList(value);
  if (key === "reminders") return isRecord(value) && stable(normalizePushPreferences(value)) === stable(value);
  if (kind === "recipe") {
    if (b !== undefined || !isCustomRecipeId(a)) return false;
    if (value === null) return true;
    return isRecord(value) && value.id === a && stable(normalizeCustomRecipes([value])[0]) === stable(value);
  }
  if (key === "cycleNumber") return value === null || (Number.isInteger(value) && within(value, 1, 10_000));
  if (key === "cycleStartDate") return value === null || value === "" || isDateKey(value);
  if (key === "waterTargetOz") return value === null || (Number.isInteger(value) && within(value, WATER_TARGET_MIN_OZ, WATER_TARGET_MAX_OZ));
  if (key === "waterUnit") return value === null || isWaterUnit(value);
  if (key === "workoutMode") return value === null || isWorkoutMode(value);
  if (key === "workoutLogs") return value === null || isWorkoutLogList(value);
  if (key === "reviewPromptShownAt" || key === "reviewPromptLastDismissedAt" || key === "reviewSubmittedAt") {
    return value === null || normalizeReviewTimestamp(value) === value;
  }
  if (key === "reviewPromptDismissCount") return value === null || (typeof value === "number" && normalizeReviewDismissCount(value) === value);
  if (!PLAN_ID.test(a ?? "")) return false;
  if (kind === "adjust") {
    return b === undefined && (value === null || (Array.isArray(value) && value.length <= 20 && value.every((x) => isAdjustment(x) && Object.keys(x as Rec).length === 5)));
  }
  if (kind === "meal") {
    return extra === undefined && /^([1-9]|[12]\d|30)$/.test(b ?? "") && SLOTS.includes(c) && isMealValue(value) &&
      only(value as Rec, ["mealId", "originalMealId", "swapCount", "eaten", "fastFoodOrderId"]);
  }
  return kind === "grocery" && /^\d$/.test(b ?? "") && !!c && (value === null || value === true);
}
