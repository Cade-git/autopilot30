import { STORAGE_KEY } from "./config";
import { demoSessionActive } from "./demoSession";
import { EATING_STYLE_IDS, fromSavedDiet, isOldDiet } from "./eatingStyle";
import { filmingSessionActive } from "./filming";
import type { ActivityLevel, DietPreference, Pace, Sex, UnitSystem } from "./types";

/** Namespaced so it never collides with the account copy, demo, or filming keys. */
export const ONBOARDING_DRAFT_KEY = "easylean:onboarding-draft";
export const ONBOARDING_DRAFT_VERSION = 2;
export const ONBOARDING_STEP_COUNT = 5;
/** Version 1 had seven pages: gym access was page 4, eating style 5, meals a day 6, foods 7. */
const STEPS_OF_V1: Record<number, number> = { 4: 4, 5: 4, 6: 4, 7: 5 };

const UNITS: UnitSystem[] = ["imperial", "metric"];
const SEXES: Sex[] = ["female", "male"];
const ACTIVITIES: ActivityLevel[] = ["sedentary", "light", "moderate", "very"];
const DIETS: DietPreference[] = EATING_STYLE_IDS;
const PACES: Pace[] = ["gentle", "steady", "faster"];

/** In-progress quiz fields. Text stays as typed until the quiz reads it. */
export interface OnboardingDraftAnswers {
  units: UnitSystem;
  sex: Sex | null;
  age: string;
  feet: string;
  inches: string;
  cm: string;
  weight: string;
  goal: string;
  activity: ActivityLevel | null;
  /** Only in drafts from when the quiz still asked. Today and Settings offer the choice now. */
  gym?: boolean | null;
  diet: DietPreference | null;
  meals: 2 | 3 | null;
  /** How many eat dinner. Missing in older drafts: 1. */
  household?: number;
  pace: Pace;
  foodDislikes: string[];
  foodLikes: string[];
}

export interface OnboardingDraft {
  version: number;
  /** Signed-in user id, or null when the visitor has not signed in. */
  owner: string | null;
  step: number;
  answers: OnboardingDraftAnswers;
}

export type OnboardingDraftStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const browserStorage = (): OnboardingDraftStorage | null =>
  typeof window === "undefined" ? null : window.localStorage;

/** Demo and filming must never read or write a real quiz draft. */
export function onboardingDraftsAllowed(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return !demoSessionActive() && !filmingSessionActive();
  } catch {
    return false;
  }
}

export function clampOnboardingStep(step: unknown, total = ONBOARDING_STEP_COUNT): number {
  if (typeof step !== "number" || !Number.isFinite(step)) return 1;
  return Math.min(total, Math.max(1, Math.round(step)));
}

const isStringArray = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((item) => typeof item === "string");

function isAnswers(v: unknown): v is OnboardingDraftAnswers {
  const a = v as Partial<OnboardingDraftAnswers> | null;
  if (!a || typeof a !== "object") return false;
  if (!UNITS.includes(a.units as UnitSystem)) return false;
  if (a.sex !== null && !SEXES.includes(a.sex as Sex)) return false;
  if (typeof a.age !== "string" || typeof a.feet !== "string" || typeof a.inches !== "string") return false;
  if (typeof a.cm !== "string" || typeof a.weight !== "string" || typeof a.goal !== "string") return false;
  if (a.activity !== null && !ACTIVITIES.includes(a.activity as ActivityLevel)) return false;
  if (a.gym != null && typeof a.gym !== "boolean") return false;
  if (a.diet !== null && !DIETS.includes(a.diet as DietPreference) && !isOldDiet(a.diet)) return false;
  if (a.meals !== null && a.meals !== 2 && a.meals !== 3) return false;
  if (a.household !== undefined && ![1, 2, 3, 4].includes(a.household)) return false;
  if (a.pace !== undefined && !PACES.includes(a.pace as Pace)) return false;
  return isStringArray(a.foodDislikes) && isStringArray(a.foodLikes);
}

function isOwner(v: unknown): v is string | null {
  return v === null || (typeof v === "string" && v.length > 0);
}

function parseDraft(raw: string): OnboardingDraft | null {
  try {
    const parsed = JSON.parse(raw) as Partial<OnboardingDraft>;
    if (parsed?.version !== ONBOARDING_DRAFT_VERSION && parsed?.version !== 1) return null;
    if (!isOwner(parsed.owner)) return null;
    if (typeof parsed.step !== "number" || !Number.isFinite(parsed.step)) return null;
    if (!isAnswers(parsed.answers)) return null;
    return {
      version: ONBOARDING_DRAFT_VERSION,
      owner: parsed.owner,
      step: parsed.version === 1 ? STEPS_OF_V1[clampOnboardingStep(parsed.step, 7)] ?? parsed.step : parsed.step,
      answers: { ...parsed.answers, diet: parsed.answers.diet === null ? null : fromSavedDiet(parsed.answers.diet).style, pace: parsed.answers.pace ?? "steady" },
    };
  } catch {
    return null;
  }
}

function readRaw(storage: OnboardingDraftStorage | null): string | null {
  if (!storage) return null;
  try {
    return storage.getItem(ONBOARDING_DRAFT_KEY);
  } catch {
    return null;
  }
}

/** Last signed-in user recorded with the account copy, used before `/api/access` answers. */
export function readStoredSyncUser(
  storage: Pick<Storage, "getItem"> | null = browserStorage(),
): string | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const sync = (JSON.parse(raw) as { sync?: { user?: unknown } }).sync;
    return typeof sync?.user === "string" && sync.user.length > 0 ? sync.user : null;
  } catch {
    return null;
  }
}

/**
 * Who the draft belongs to right now.
 * After access is known, a signed-out visitor is `null`. Offline, fall back to the last local session.
 */
export function resolveOnboardingDraftOwner(
  accountUser: string | null,
  sessionKnown: boolean,
  storage: Pick<Storage, "getItem"> | null = browserStorage(),
): string | null {
  if (accountUser) return accountUser;
  if (sessionKnown) return null;
  return readStoredSyncUser(storage);
}

/**
 * No account on this device and no account's draft, so the quiz can open before `/api/access` answers.
 * Any other draft waits, because it may belong to somebody else.
 */
export function draftIsSignedOut(storage: OnboardingDraftStorage | null = browserStorage()): boolean {
  if (!storage || readStoredSyncUser(storage)) return false;
  const raw = readRaw(storage);
  return !raw || parseDraft(raw)?.owner === null;
}

/** Nothing was ever saved here, so there is no plan the quiz could be shown in front of. */
export function quizMayOpenEarly(storage: OnboardingDraftStorage | null = browserStorage()): boolean {
  try {
    return onboardingDraftsAllowed() && draftIsSignedOut(storage) && !storage?.getItem(STORAGE_KEY);
  } catch {
    return false;
  }
}

export function clearOnboardingDraft(
  storage: OnboardingDraftStorage | null = browserStorage(),
): void {
  if (!storage) return;
  try {
    storage.removeItem(ONBOARDING_DRAFT_KEY);
  } catch {
    // Storage blocked: nothing to clear.
  }
}

export function saveOnboardingDraft(
  draft: { owner: string | null; step: number; answers: OnboardingDraftAnswers },
  storage: OnboardingDraftStorage | null = browserStorage(),
): void {
  if (!storage || !onboardingDraftsAllowed()) return;
  if (!isOwner(draft.owner) || !isAnswers(draft.answers)) return;
  const saved: OnboardingDraft = {
    version: ONBOARDING_DRAFT_VERSION,
    owner: draft.owner,
    step: clampOnboardingStep(draft.step),
    answers: draft.answers,
  };
  try {
    storage.setItem(ONBOARDING_DRAFT_KEY, JSON.stringify(saved));
  } catch {
    // Private mode or full quota: keep the quiz in memory.
  }
}

/**
 * Restore a draft for this owner. Corrupted, wrong-version, or mismatched drafts
 * are deleted so the next person on a shared phone never sees someone else's numbers.
 */
export function readOnboardingDraft(
  owner: string | null,
  storage: OnboardingDraftStorage | null = browserStorage(),
): { step: number; answers: OnboardingDraftAnswers } | null {
  if (!storage || !onboardingDraftsAllowed()) return null;
  const raw = readRaw(storage);
  if (!raw) return null;
  const draft = parseDraft(raw);
  if (!draft) {
    clearOnboardingDraft(storage);
    return null;
  }
  if (draft.owner !== owner) {
    if (draft.owner === null && owner) {
      saveOnboardingDraft({ owner, step: draft.step, answers: draft.answers }, storage);
      return { step: clampOnboardingStep(draft.step), answers: draft.answers };
    }
    clearOnboardingDraft(storage);
    return null;
  }
  return { step: clampOnboardingStep(draft.step), answers: draft.answers };
}

/** Drop a leftover draft when the signed-in account is not the one that saved it. A signed-out draft is claimed by the user who signs in. */
export function reconcileOnboardingDraftOwner(
  owner: string | null,
  storage: OnboardingDraftStorage | null = browserStorage(),
): void {
  if (!storage || !onboardingDraftsAllowed()) return;
  const raw = readRaw(storage);
  if (!raw) return;
  const draft = parseDraft(raw);
  if (!draft) {
    clearOnboardingDraft(storage);
    return;
  }
  if (draft.owner === owner) return;
  if (draft.owner === null && owner) {
    saveOnboardingDraft({ owner, step: draft.step, answers: draft.answers }, storage);
    return;
  }
  clearOnboardingDraft(storage);
}
