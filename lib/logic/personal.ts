import { isDateKey, todayKey } from "../dates";
import type { ActivityLevel, MealSlot } from "../types";
import {
  hasAllergies,
  isAllergyList,
  isCustomAllergenList,
  normalizeAllergies,
  normalizeCustomAllergens,
  type Allergen,
  type AllergyList,
} from "./allergens";
import { isStepBand, type StepBand } from "./stepRamp";
import { isTasteScore, tasteWeights, type TasteScore } from "./taste";

export type CookTime = 5 | 15 | 30;
export type Budget = "tight" | "normal" | "flexible";

/** One automatic calorie change. */
export interface WeeklyChange {
  date: string;
  from: number;
  to: number;
  reason: "too_fast" | "too_slow";
  /** Measured and expected pounds lost a week, to one decimal. */
  actualLb: number;
  expectedLb: number;
}

export interface WeeklyLog {
  /** The last day there was enough to judge by, whether or not anything changed. */
  checkedOn: string;
  /** The change whose note was closed on Today. */
  noteClosed?: string;
  changes: WeeklyChange[]; // oldest first
}

/**
 * Everything the plan learned about a person beyond the first quiz. Empty values mean "never answered",
 * and then the plan is built exactly as it was before these questions existed.
 */
export interface Personal extends AllergyList {
  allergies: Allergen[];
  customAllergens: string[];
  /** Steps on a normal day, and when they told us: the ramp counts from there. */
  usualSteps: { band: StepBand; since: string } | null;
  cookTime: CookTime | null;
  budget: Budget | null;
  /** null = older plans, which always include a snack. */
  snack: boolean | null;
  weekly: WeeklyLog | null;
  /** The "Personalize more" card was closed. */
  moreClosed: boolean;
  taste: Record<string, TasteScore>;
}

export const emptyPersonal = (): Personal => ({
  allergies: [], customAllergens: [], usualSteps: null, cookTime: null, budget: null, snack: null,
  weekly: null, moreClosed: false, taste: {},
});

export const DEFAULT_COOK_TIME: CookTime = 15;
export const DEFAULT_BUDGET: Budget = "normal";
/** What somebody most likely walks when they skip the question. */
export const DEFAULT_STEP_BAND: Record<ActivityLevel, StepBand> = {
  sedentary: "under_3k", light: "3_6k", moderate: "6_9k", very: "9k_plus",
};

/** How meals are picked for one person. */
export interface PlanFit extends AllergyList {
  cookTime: CookTime;
  budget: Budget;
  snack: boolean;
  /** Meal id to a multiplier around 1. Missing means 1. Never 0. */
  weights: Readonly<Record<string, number>>;
}

export const NO_FIT: PlanFit = { allergies: [], customAllergens: [], cookTime: DEFAULT_COOK_TIME, budget: DEFAULT_BUDGET, snack: true, weights: {} };

export function fitOf(p: Personal | null | undefined, today = todayKey()): PlanFit {
  if (!p) return NO_FIT;
  return {
    allergies: p.allergies,
    customAllergens: p.customAllergens,
    cookTime: p.cookTime ?? DEFAULT_COOK_TIME,
    budget: p.budget ?? DEFAULT_BUDGET,
    snack: p.snack ?? true,
    weights: tasteWeights(p.taste, today),
  };
}

/** Whether any of the newer questions was ever answered. */
export const hasPersonalized = (p: Personal): boolean =>
  hasAllergies(p) || !!p.usualSteps || p.cookTime !== null || p.budget !== null || p.snack !== null;

export const mealsLabel = (mealsPerDay: 2 | 3, p: Pick<Personal, "snack">) => ((p.snack ?? true) ? `${mealsPerDay} + snack` : `${mealsPerDay} meals`);

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const only = (v: Record<string, unknown>, names: string[]) => Object.keys(v).every((k) => names.includes(k));
const within = (v: unknown, min: number, max: number) => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;

export const isCookTime = (v: unknown): v is CookTime => v === 5 || v === 15 || v === 30;
export const isBudget = (v: unknown): v is Budget => v === "tight" || v === "normal" || v === "flexible";
const isUsualSteps = (v: unknown): v is NonNullable<Personal["usualSteps"]> =>
  isRecord(v) && only(v, ["band", "since"]) && isStepBand(v.band) && isDateKey(v.since);
const isChange = (v: unknown): v is WeeklyChange =>
  isRecord(v) && only(v, ["date", "from", "to", "reason", "actualLb", "expectedLb"]) && isDateKey(v.date) &&
  within(v.from, 1, 20_000) && within(v.to, 1, 20_000) && (v.reason === "too_fast" || v.reason === "too_slow") &&
  within(v.actualLb, -100, 100) && within(v.expectedLb, -100, 100);
export const MAX_CHANGES = 60;
const isWeekly = (v: unknown): v is WeeklyLog =>
  isRecord(v) && only(v, ["checkedOn", "noteClosed", "changes"]) && isDateKey(v.checkedOn) &&
  (v.noteClosed === undefined || isDateKey(v.noteClosed)) && Array.isArray(v.changes) && v.changes.length <= MAX_CHANGES && v.changes.every(isChange);

const CHECKS: Record<Exclude<keyof Personal, "taste">, (v: unknown) => boolean> = {
  allergies: isAllergyList,
  customAllergens: isCustomAllergenList,
  usualSteps: isUsualSteps,
  cookTime: isCookTime,
  budget: isBudget,
  snack: (v) => typeof v === "boolean",
  weekly: isWeekly,
  moreClosed: (v) => typeof v === "boolean",
};
const FIELDS = Object.keys(CHECKS) as (keyof typeof CHECKS)[];
const TASTE_ID = /^(m\d{2,3}|cr-[A-Za-z0-9-]{8,60})$/;
const MAX_TASTES = 200;

/** Repairs saved data. A single bad value never costs somebody their allergies. */
export function normalizePersonal(v: unknown): Personal {
  const out = emptyPersonal();
  if (!isRecord(v)) return out;
  out.allergies = normalizeAllergies(v.allergies);
  out.customAllergens = normalizeCustomAllergens(v.customAllergens);
  if (isUsualSteps(v.usualSteps)) out.usualSteps = v.usualSteps;
  if (isCookTime(v.cookTime)) out.cookTime = v.cookTime;
  if (isBudget(v.budget)) out.budget = v.budget;
  if (typeof v.snack === "boolean") out.snack = v.snack;
  if (isWeekly(v.weekly)) out.weekly = v.weekly;
  out.moreClosed = v.moreClosed === true;
  if (isRecord(v.taste)) {
    out.taste = Object.fromEntries(Object.entries(v.taste).filter((e): e is [string, TasteScore] => TASTE_ID.test(e[0]) && isTasteScore(e[1])).slice(0, MAX_TASTES));
  }
  return out;
}

/**
 * The synced values (see lib/sync.ts): `personal:<field>` and `taste:<meal>`. Only answers are listed, so a
 * device that never heard of somebody's allergies can't wipe them from the account.
 */
export function personalEntries(p: Personal): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const field of FIELDS) {
    const value = p[field];
    if (value === null || value === false && field === "moreClosed" || (Array.isArray(value) && !value.length)) continue;
    out[`personal:${field}`] = value;
  }
  for (const [id, score] of Object.entries(p.taste)) out[`taste:${id}`] = score;
  return out;
}

export const isPersonalKey = (key: string) => key.startsWith("personal:") || key.startsWith("taste:");

export function personalFromEntries(entries: Record<string, unknown>): Personal {
  const raw: Record<string, unknown> = {};
  const taste: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(entries)) {
    if (value === null || value === undefined) continue;
    if (key.startsWith("personal:")) raw[key.slice(9)] = value;
    else if (key.startsWith("taste:")) taste[key.slice(6)] = value;
  }
  return normalizePersonal({ ...raw, taste });
}

export function isPersonalEntry(key: string, value: unknown): boolean {
  if (key.startsWith("taste:")) return TASTE_ID.test(key.slice(6)) && (value === null || isTasteScore(value));
  const check = CHECKS[key.slice(9) as keyof typeof CHECKS];
  return key.startsWith("personal:") && Object.hasOwn(CHECKS, key.slice(9)) && (value === null || check(value));
}

/** What /api/plan accepts. Anything malformed is refused: guessing at an allergy is not safe. */
export function readPlanFit(v: unknown): (PlanFit & { usualSteps?: StepBand }) | null {
  if (v === undefined) return NO_FIT;
  if (!isRecord(v)) return null;
  const { allergies, customAllergens, cookTime, budget, snack, weights, usualSteps } = v;
  if (!isAllergyList(allergies) || !isCustomAllergenList(customAllergens) || !isCookTime(cookTime) || !isBudget(budget) || typeof snack !== "boolean") return null;
  if (!isRecord(weights) || Object.keys(weights).length > MAX_TASTES || !Object.entries(weights).every(([id, w]) => TASTE_ID.test(id) && within(w, 0.1, 10))) return null;
  if (usualSteps !== undefined && !isStepBand(usualSteps)) return null;
  return {
    allergies: normalizeAllergies(allergies), customAllergens: normalizeCustomAllergens(customAllergens),
    cookTime, budget, snack, weights: weights as Record<string, number>, ...(usualSteps ? { usualSteps } : {}),
  };
}

export const SLOT_PLURAL: Record<MealSlot, string> = { breakfast: "breakfasts", lunch: "lunches", dinner: "dinners", snack: "snacks" };
