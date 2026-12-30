import { PLAN_DAYS, STORAGE_VERSION } from "../config";
import { isLegacyMealId, isLegacyOrderId } from "../data/legacyMeals";
import { getFastFood, libraryMeal } from "../data/library";
import { STAPLES } from "../data/staples";
import { isDateKey } from "../dates";
import { isEatingStyle } from "../eatingStyle";
import { isHousehold } from "../household";
import { isTaste } from "../logic/taste";
import { isStockItem, STOCK_KEY_MAX } from "../logic/inventory";
import { isEstimateId } from "../offPlan";
import { readPlanInput } from "../planRequest";
import { isRecoverableProfile, missingRequiredQuizFields } from "../profile/required";
import { isCustomRecipeId, isCustomRecipeList, normalizeCustomRecipes } from "../logic/customRecipes";
import { isFoodPrefList } from "../logic/foodPrefs";
import { isLoggedFoods } from "../logic/loggedFood";
import { isNotificationPrefs } from "../logic/notifications";
import { isWaterAdds, isWaterUnit, WATER_OZ_MAX, WATER_TARGET_MAX_OZ, WATER_TARGET_MIN_OZ } from "../logic/water";
import { isWorkoutLogList, isWorkoutMode } from "../logic/workouts";
import { normalizeReviewDismissCount, normalizeReviewTimestamp } from "../review/prompt";
import { isSharedDinners, LOG_FIELDS } from "../sync";
import type { AppState } from "../types";

/** Saved data can be damaged, outdated, or edited by hand. Anything the screens could trip over fails here. */
type Rec = Record<string, unknown>;
const isRecord = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);
const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const within = (v: unknown, min: number, max: number) => isNumber(v) && v >= min && v <= max;
const optional = (v: unknown, check: (v: unknown) => boolean) => v === undefined || check(v);
const isBool = (v: unknown) => typeof v === "boolean";

const STAPLE_IDS = new Set(STAPLES.map((m) => m.id));
/**
 * The library grows without a release, so a phone can meet a meal it hasn't downloaded yet. An id that looks like one of
 * ours is accepted and shown as "New meal" until the library catches up. Our server knows the library and is strict.
 */
const LIBRARY_ID = /^[a-z][a-z0-9-]{1,59}$/;
const onServer = typeof window === "undefined";
const isMealId = (id: string) => STAPLE_IDS.has(id) || !!libraryMeal(id) || isLegacyMealId(id) || (!onServer && LIBRARY_ID.test(id));
const isOrderId = (id: unknown) =>
  typeof id === "string" && (isEstimateId(id) || !!getFastFood(id) || isLegacyOrderId(id) || (!onServer && LIBRARY_ID.test(id)));
const isPortion = (n: unknown) => within(n, 0.25, 6);
const MAX_FAVORITES = 1000;
const SLOTS = ["breakfast", "lunch", "dinner", "snack"];
const knownMealId = (id: unknown, extra: ReadonlySet<string>) => typeof id === "string" && (isMealId(id) || extra.has(id) || isCustomRecipeId(id));

const isMealValue = (m: unknown, extra: ReadonlySet<string> = new Set()) =>
  isRecord(m) && knownMealId(m.mealId, extra) &&
  knownMealId(m.originalMealId, extra) && isBool(m.eaten) &&
  within(m.swapCount, 0, 1e6) && optional(m.fastFoodOrderId, isOrderId) && optional(m.portion, isPortion) &&
  optional(m.batchRole, (role) => role === "cook" || role === "leftover") && optional(m.batchCount, (n) => within(n, 1, 24)) &&
  optional(m.batchFromDay, (n) => Number.isInteger(n) && within(n, 1, PLAN_DAYS));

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

const isCompleteProfile = (p: unknown) =>
  isRecord(p) && typeof p.id === "string" && (p.units === "imperial" || p.units === "metric") && !!readPlanInput(p);
/** Saved plans whose quiz columns are still null must load so the finish-setup gate can recover them. */
const isIncompleteProfile = (p: unknown) => {
  if (!isRecoverableProfile(p) || !isRecord(p) || missingRequiredQuizFields(p).length === 0) return false;
  if (p.units != null && p.units !== "imperial" && p.units !== "metric") return false;
  if (p.startDate != null && p.startDate !== "" && !isDateKey(p.startDate)) return false;
  if (p.createdAt != null && p.createdAt !== "" && !isTimestamp(p.createdAt)) return false;
  return true;
};
const isProfile = (p: unknown) => (isCompleteProfile(p) && isEatingStyle((p as Rec).dietPreference)) || isIncompleteProfile(p);

const isFavoriteMealIds = (ids: unknown) =>
  Array.isArray(ids) && ids.length <= MAX_FAVORITES && ids.every((id) => typeof id === "string" && isMealId(id)) &&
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
    optional(v.pastRecipes, isCustomRecipeList) &&
    optional(v.cycleNumber, (n) => Number.isInteger(n) && within(n, 1, 10_000)) &&
    optional(v.cycleStartDate, (d) => d === "" || isDateKey(d)) &&
    optional(v.waterTargetOz, (n) => n === null || (Number.isInteger(n) && within(n, WATER_TARGET_MIN_OZ, WATER_TARGET_MAX_OZ))) &&
    optional(v.waterUnit, isWaterUnit) &&
    optional(v.workoutMode, isWorkoutMode) &&
    optional(v.workoutLogs, isWorkoutLogList) &&
    optional(v.stock, (s) => isRecord(s) && Object.entries(s).every(([key, item]) => key.length <= STOCK_KEY_MAX && isStockItem(item))) &&
    optional(v.followedBefore, (n) => Number.isInteger(n) && within(n, 0, 20_000)) &&
    optional(v.household, isHousehold) &&
    optional(v.sharedDinners, isSharedDinners) &&
    optional(v.taste, isTaste) &&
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
  if (key === "eatingStyle") return value === null || isEatingStyle(value);
  if (key === "quickMeals") return value === null || value === true;
  if (key === "household") return value === null || isHousehold(value);
  if (key === "taste") return value === null || isTaste(value);
  if (key === "sharedDinners") return value === null || isSharedDinners(value);
  if (key === "followedBefore") return value === null || (Number.isInteger(value) && within(value, 0, 20_000));
  if (kind === "stock") {
    const name = key.slice("stock:".length);
    return name.length > 0 && name.length <= STOCK_KEY_MAX && (value === null || isStockItem(value));
  }
  if (key === "core") {
    return isRecord(value) && only(value, ["planId", "profile", "targets"]) && PLAN_ID.test(String(value.planId)) &&
      isCompleteProfile(value.profile) && only(value.profile as Rec, PROFILE_FIELDS) &&
      shortText((value.profile as Rec).id) && isTimestamp((value.profile as Rec).createdAt) &&
      isTargets(value.targets) && Object.keys(value.targets as Rec).length === 6;
  }
  if (key === "favorites") return value === null || isFavoriteMealIds(value);
  if (key === "foodDislikes" || key === "foodLikes") return value === null || isFoodPrefList(value);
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
  if (kind === "portion") return extra === undefined && /^([1-9]|[12]\d|30)$/.test(b ?? "") && SLOTS.includes(c) && (value === null || isPortion(value));
  if (kind === "meal") {
    return extra === undefined && /^([1-9]|[12]\d|30)$/.test(b ?? "") && SLOTS.includes(c) &&
      (value === null || (isMealValue(value) && only(value as Rec, ["mealId", "originalMealId", "swapCount", "eaten", "fastFoodOrderId"])));
  }
  return kind === "grocery" && /^\d$/.test(b ?? "") && !!c && (value === null || value === true);
}
