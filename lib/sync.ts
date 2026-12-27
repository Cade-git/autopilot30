import { addDays } from "./dates";
import { isDemo } from "./demo";
import { cycleStartDateOf, normalizeCycleNumber } from "./cycle";
import { isDateKey } from "./dates";
import { normalizeCustomRecipes } from "./logic/customRecipes";
import { normalizeFavoriteMealIds } from "./logic/favorites";
import { normalizeFoodPrefList } from "./logic/foodPrefs";
import { clampWaterTargetOz, normalizeWaterAdds, normalizeWaterUnit, ozToBottles, waterOzFromLog } from "./logic/water";
import { normalizeWorkoutLogs, normalizeWorkoutMode } from "./logic/workouts";
import { reviewPromptFieldsOf } from "./review/prompt";
import { normalizePushPreferences } from "./logic/pushSchedule";
import type { AppState, DailyLog, DailyPlan, MealSlot, PlannedMeal } from "./types";

/**
 * Turns the app's state into small named values and back. Each value syncs on its own, so water added on the
 * phone and a meal checked on the laptop both survive. Keys (also checked in lib/storage/validate.ts):
 *
 *   core                          the plan's id, profile and targets
 *   adjust:<plan>                 answered plan check-ins
 *   meal:<plan>:<day>:<slot>      one meal and whether it was eaten
 *   grocery:<plan>:<week>:<item>  a checked grocery item
 *   log:<date>:<field>            steps, weight, water, workout and so on
 *   favorites                     hearted meal IDs
 *   foodDislikes / foodLikes      avoided and preferred foods
 *   waterTargetOz / waterUnit     optional hydration goal and display unit
 *   workoutMode / workoutLogs     optional guided-workout preference and history
 *   reviewPrompt* / reviewSubmittedAt  in-app review prompt schedule
 *   recipe:<id>                   one of the person's own recipes
 *   reminders                     notification times and switches
 *
 * A key that is missing or null means "nothing". Dismissed banners and the demo stay on the device.
 * When two devices change the same value, the latest edit wins (see `noteEdits`).
 */
export type Entries = Record<string, unknown>;

const SLOTS: MealSlot[] = ["breakfast", "lunch", "dinner", "snack"];
export const LOG_FIELDS = ["steps", "stepsDone", "weightKg", "forgiven", "water", "waterOz", "waterAdds", "workout", "extraFoods"] as const;

export function toEntries(s: AppState): Entries {
  const out: Entries = {};
  if (isDemo(s)) return out;
  for (const [date, log] of Object.entries(s.logs)) {
    for (const field of LOG_FIELDS) if (log[field] !== undefined && log[field] !== false) out[`log:${date}:${field}`] = log[field];
  }
  out.favorites = normalizeFavoriteMealIds(s.favoriteMealIds);
  out.foodDislikes = normalizeFoodPrefList(s.foodDislikes);
  out.foodLikes = normalizeFoodPrefList(s.foodLikes);
  for (const recipe of normalizeCustomRecipes(s.customRecipes)) out[`recipe:${recipe.id}`] = recipe;
  if (s.settings.reminders) out.reminders = normalizePushPreferences(s.settings.reminders);
  out.cycleNumber = normalizeCycleNumber(s.cycleNumber);
  out.cycleStartDate = cycleStartDateOf(s);
  out.waterTargetOz = s.waterTargetOz == null ? null : clampWaterTargetOz(s.waterTargetOz);
  out.waterUnit = normalizeWaterUnit(s.waterUnit);
  out.workoutMode = normalizeWorkoutMode(s.workoutMode);
  out.workoutLogs = normalizeWorkoutLogs(s.workoutLogs);
  const review = reviewPromptFieldsOf(s);
  out.reviewPromptShownAt = review.reviewPromptShownAt;
  out.reviewPromptDismissCount = review.reviewPromptDismissCount;
  out.reviewPromptLastDismissedAt = review.reviewPromptLastDismissedAt;
  out.reviewSubmittedAt = review.reviewSubmittedAt;
  if (!s.profile || !s.targets || !s.planId) return out;
  out.core = { planId: s.planId, profile: s.profile, targets: s.targets };
  if (s.adjustments.length) out[`adjust:${s.planId}`] = s.adjustments;
  for (const day of s.plan) {
    for (const { slot, ...meal } of day.meals) out[`meal:${s.planId}:${day.dayNumber}:${slot}`] = meal;
  }
  for (const [key, checked] of Object.entries(s.groceryChecks)) if (checked) out[`grocery:${s.planId}:${key}`] = true;
  return out;
}

/** Rebuilds the state. `device` supplies what never leaves the device. */
export function fromEntries(entries: Entries, device: AppState): AppState {
  const core = entries.core as Pick<AppState, "planId" | "profile" | "targets"> | null | undefined;
  const logs: Record<string, DailyLog> = {};
  const days = new Map<number, PlannedMeal[]>();
  const groceryChecks: Record<string, boolean> = {};
  const recipes: unknown[] = [];
  for (const [key, value] of Object.entries(entries)) {
    if (value === null || value === undefined) continue;
    const [kind, a, b, c] = key.split(":");
    if (kind === "log") logs[a] = { ...(logs[a] ?? { date: a, stepsDone: false }), [b]: value };
    if (kind === "recipe") recipes.push(value);
    if (!core || a !== core.planId) continue;
    if (kind === "meal") days.set(Number(b), [...(days.get(Number(b)) ?? []), { slot: c as MealSlot, ...(value as Omit<PlannedMeal, "slot">) }]);
    if (kind === "grocery") groceryChecks[key.slice(`grocery:${a}:`.length)] = true;
  }
  for (const [date, log] of Object.entries(logs)) {
    const bottles = typeof log.water === "number" ? log.water : undefined;
    const staleOz = typeof log.waterOz === "number" && bottles !== undefined && bottles >= 0 && bottles <= 4 && ozToBottles(log.waterOz) !== bottles;
    const waterOz = staleOz ? bottles * 16 : waterOzFromLog(log);
    logs[date] = {
      ...log,
      waterOz: waterOz || undefined,
      water: waterOz ? ozToBottles(waterOz) : log.water,
      waterAdds: log.waterAdds ? normalizeWaterAdds(log.waterAdds) : undefined,
    };
  }
  const plan: DailyPlan[] = [...days].sort(([x], [y]) => x - y).map(([dayNumber, meals]) => ({
    dayNumber,
    date: addDays(core!.profile!.startDate, dayNumber - 1),
    meals: meals.sort((x, y) => SLOTS.indexOf(x.slot) - SLOTS.indexOf(y.slot)),
  }));
  return {
    ...device,
    planId: core?.planId ?? "",
    profile: core?.profile ?? null,
    targets: core?.targets ?? null,
    adjustments: (core && (entries[`adjust:${core.planId}`] as AppState["adjustments"] | null)) || [],
    plan,
    logs,
    groceryChecks,
    favoriteMealIds: entries.favorites === undefined
      ? normalizeFavoriteMealIds(device.favoriteMealIds)
      : normalizeFavoriteMealIds(entries.favorites),
    foodDislikes: entries.foodDislikes === undefined
      ? normalizeFoodPrefList(device.foodDislikes)
      : normalizeFoodPrefList(entries.foodDislikes),
    foodLikes: entries.foodLikes === undefined
      ? normalizeFoodPrefList(device.foodLikes)
      : normalizeFoodPrefList(entries.foodLikes),
    // Newest first, in the same order on every device.
    customRecipes: normalizeCustomRecipes(recipes).sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id)),
    settings: entries.reminders ? { ...device.settings, reminders: normalizePushPreferences(entries.reminders) } : device.settings,
    cycleNumber: entries.cycleNumber === undefined
      ? normalizeCycleNumber(device.cycleNumber)
      : normalizeCycleNumber(entries.cycleNumber),
    cycleStartDate: entries.cycleStartDate === undefined
      ? cycleStartDateOf(device)
      : typeof entries.cycleStartDate === "string" && (entries.cycleStartDate === "" || isDateKey(entries.cycleStartDate))
        ? entries.cycleStartDate
        : cycleStartDateOf(device),
    waterTargetOz: entries.waterTargetOz === undefined
      ? (device.waterTargetOz ?? null)
      : entries.waterTargetOz === null
        ? null
        : clampWaterTargetOz(entries.waterTargetOz),
    waterUnit: entries.waterUnit === undefined ? normalizeWaterUnit(device.waterUnit) : normalizeWaterUnit(entries.waterUnit),
    workoutMode: entries.workoutMode === undefined ? normalizeWorkoutMode(device.workoutMode) : normalizeWorkoutMode(entries.workoutMode),
    workoutLogs: entries.workoutLogs === undefined ? normalizeWorkoutLogs(device.workoutLogs) : normalizeWorkoutLogs(entries.workoutLogs),
    ...reviewPromptFieldsOf({
      reviewPromptShownAt: entries.reviewPromptShownAt === undefined ? device.reviewPromptShownAt : (entries.reviewPromptShownAt as string | null),
      reviewPromptDismissCount: entries.reviewPromptDismissCount === undefined ? device.reviewPromptDismissCount : (entries.reviewPromptDismissCount as number),
      reviewPromptLastDismissedAt: entries.reviewPromptLastDismissedAt === undefined ? device.reviewPromptLastDismissedAt : (entries.reviewPromptLastDismissedAt as string | null),
      reviewSubmittedAt: entries.reviewSubmittedAt === undefined ? device.reviewSubmittedAt : (entries.reviewSubmittedAt as string | null),
    }),
  };
}

/** The same text for the same value, whatever order its fields are in (the database changes the order). */
export function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join()}]`;
  if (typeof v !== "object" || v === null) return JSON.stringify(v) ?? "null";
  return `{${Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => `${JSON.stringify(k)}:${stable(x)}`).join()}}`;
}
const same = (a: unknown, b: unknown) => a === b || stable(a) === stable(b);

/** Belongs to a plan that has since been replaced. */
function outdated(key: string, planId: string | undefined): boolean {
  const [kind, plan] = key.split(":");
  return ["meal", "grocery", "adjust"].includes(kind) && plan !== planId;
}
const planOf = (e: Entries) => (e.core as { planId?: string } | null | undefined)?.planId;

/** What changed here since `saved`, which is what the server is known to have. */
export function changesSince(saved: Entries, now: Entries): Entries {
  const out: Entries = {};
  for (const [k, v] of Object.entries(now)) if (!same(v, saved[k])) out[k] = v;
  for (const [k, v] of Object.entries(saved)) if (v !== null && !(k in now) && !outdated(k, planOf(now))) out[k] = null;
  return out;
}

/**
 * Changes to upload on this sync. A blank device that has never read the account must pull first:
 * `toEntries` still emits empty likes, dislikes, favorites, water, and workout defaults, and those
 * would overwrite the values already saved on the account.
 */
export function changesForSync(saved: Entries, state: AppState, rev: number, paid: boolean): Entries {
  if (!paid) return {};
  if (!state.profile && rev === 0 && Object.keys(saved).length === 0) return {};
  return changesSince(saved, toEntries(state));
}

/**
 * Marks what is being sent as "the server may have either". If the answer gets lost, these values are sent again
 * whatever they are by then, so undoing something is never mistaken for no change.
 */
export function markSent(saved: Entries, changes: Entries): Entries {
  return { ...saved, ...Object.fromEntries(Object.keys(changes).map((k) => [k, { unsure: true }])) };
}

/** Takes in what another tab of this browser saved. `before` is what this tab last saw stored. */
export function mergeTab(before: Entries, stored: Entries, now: Entries): Entries {
  const out = { ...now };
  for (const k of new Set([...Object.keys(before), ...Object.keys(stored)])) {
    if (same(stored[k], before[k]) || !same(now[k], before[k])) continue;
    if (k in stored) out[k] = stored[k];
    else delete out[k];
  }
  return out;
}

/** Takes in the server's answer. Anything changed here while the request was under way is kept, and sent next time. */
export function merge(received: Entries, saved: Entries, sent: Entries, now: Entries): { saved: Entries; now: Entries } {
  const nextSaved = { ...saved, ...received };
  const nextNow = { ...now };
  for (const [k, v] of Object.entries(received)) if (same(now[k], sent[k])) nextNow[k] = v;
  for (const k of Object.keys(nextSaved)) if (outdated(k, planOf(nextSaved))) delete nextSaved[k];
  return { saved: nextSaved, now: nextNow };
}

/** When each value that still has to be sent was edited, in the server's milliseconds. */
export type Edits = Record<string, number>;

/**
 * The time for an edit made now. `ahead` is how far the server's clock is ahead of this one. An edit is always later
 * than whatever the server already had when this device last heard from it (`seen`), even with a wrong clock.
 */
export const editTime = (now: number, ahead: number, seen: number) => Math.max(Math.round(now + ahead), seen + 1);

/** Remembers the time for every value that differs between `before` and `after`. */
export function noteEdits(edits: Edits, before: Entries, after: Entries, at: number): Edits {
  const keys = Object.keys(changesSince(before, after));
  return keys.length ? { ...edits, ...Object.fromEntries(keys.map((k) => [k, at])) } : edits;
}

export const timesFor = (changes: Entries, edits: Edits, at: number): Edits =>
  Object.fromEntries(Object.keys(changes).map((k) => [k, edits[k] ?? at]));

/** Forgets the times of values the server has by now. */
export const settleEdits = (edits: Edits, pending: Entries): Edits =>
  Object.fromEntries(Object.entries(edits).filter(([k]) => k in pending));

/** Cuts a large first upload into pieces the server accepts. The plan itself goes first. */
export function firstPart(changes: Entries, maxChars = 150_000): Entries {
  const out: Entries = {};
  let size = 0;
  for (const [k, v] of Object.entries(changes).sort(([a], [b]) => Number(b === "core") - Number(a === "core"))) {
    size += k.length * 2 + (JSON.stringify(v)?.length ?? 4) + 30;
    if (size > maxChars && Object.keys(out).length) break;
    out[k] = v;
  }
  return out;
}

/**
 * Somebody took the quiz on this device and then signed in. Returns the preview joined with what the account holds,
 * or null when the account already has a plan: that one is real and must never be replaced by a preview.
 */
export function attachPreview(account: Entries, preview: AppState): AppState | null {
  return account.core ? null : fromEntries({ ...account, ...toEntries(preview) }, preview);
}
