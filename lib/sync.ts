import { markBatches } from "./batch";
import { addDays } from "./dates";
import { isDemo } from "./demo";
import { cycleStartDateOf, normalizeCycleNumber } from "./cycle";
import { isDateKey } from "./dates";
import { fromSavedDiet, isEatingStyle, toSavedDiet } from "./eatingStyle";
import { upgradeEntry, withPorkDisliked } from "./legacyState";
import { normalizeCustomRecipes } from "./logic/customRecipes";
import { isHousehold } from "./household";
import { normalizeFavoriteMealIds } from "./logic/favorites";
import { isTaste } from "./logic/taste";
import { normalizeFoodPrefList } from "./logic/foodPrefs";
import { clampWaterTargetOz, normalizeWaterAdds, normalizeWaterUnit, ozToBottles, waterOzFromLog } from "./logic/water";
import { normalizeWorkoutLogs, normalizeWorkoutMode } from "./logic/workouts";
import { readPlanInput } from "./planRequest";
import { reviewPromptFieldsOf } from "./review/prompt";
import type { AppState, DailyLog, DailyPlan, MealSlot, PlannedMeal, StockItem, UserProfile } from "./types";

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
 *   eatingStyle / quickMeals      how they like to eat; `core` holds the nearest older word for it
 *   followedBefore                days followed in earlier months
 *   household                     who else eats this person's dinners
 *   sharedDinners                 for somebody who joined a household: its dinners on their plan
 *   taste                         thumbs up and down on meals
 *   portion:<plan>:<day>:<slot>   servings of a meal resized after eating off plan
 *   stock:<food>                  one food at home
 *
 * The last four kinds live in the `food_state` table (NEWER_KEYS), so accounts used by older apps stay readable to them.
 *
 * A key that is missing or null means "nothing". Settings and the demo stay on the device.
 */
export type Entries = Record<string, unknown>;

const SLOTS: MealSlot[] = ["breakfast", "lunch", "dinner", "snack"];
export const isSharedDinners = (v: unknown): v is Record<string, string> =>
  typeof v === "object" && v !== null && !Array.isArray(v) && Object.keys(v).length <= 60 &&
  Object.entries(v).every(([date, id]) => isDateKey(date) && typeof id === "string" && id.length > 0 && id.length <= 64);
export const LOG_FIELDS = ["steps", "stepsDone", "weightKg", "forgiven", "water", "waterOz", "waterAdds", "workout", "extraFoods"] as const;

/** Values the `sync_my_data` function does not know. Our server saves them through `sync_my_data_v2`. */
export const isNewerKey = (key: string) => key === "eatingStyle" || key === "quickMeals" || isLatestKey(key) || key.startsWith("portion:") || key.startsWith("stock:");
/** The ones the food_state table only takes since migrations 118 to 120. */
export const isLatestKey = (key: string) => key === "followedBefore" || key === "household" || key === "sharedDinners" || key === "taste";

/** The profile in words every version of the app understands. */
function savedProfile(profile: UserProfile) {
  const { quickMeals: _quickMeals, ...rest } = profile;
  return { ...rest, dietPreference: toSavedDiet(profile.dietPreference) };
}

export function toEntries(s: AppState): Entries {
  const out: Entries = {};
  if (isDemo(s)) return out;
  for (const [date, log] of Object.entries(s.logs)) {
    for (const field of LOG_FIELDS) if (log[field] !== undefined && log[field] !== false) out[`log:${date}:${field}`] = log[field];
  }
  out.favorites = normalizeFavoriteMealIds(s.favoriteMealIds);
  out.foodDislikes = normalizeFoodPrefList(s.foodDislikes);
  out.foodLikes = normalizeFoodPrefList(s.foodLikes);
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
  for (const [food, item] of Object.entries(s.stock ?? {})) out[`stock:${food}`] = item;
  if (s.followedBefore) out.followedBefore = s.followedBefore;
  if (s.household) out.household = s.household;
  if (s.sharedDinners) out.sharedDinners = s.sharedDinners;
  if (s.taste) out.taste = s.taste;
  if (!s.profile || !s.targets || !s.planId) return out;
  // Incomplete quiz columns stay on the device until finish-setup fills them; uploading them would fail validation.
  if (!readPlanInput(s.profile)) return out;
  out.core = { planId: s.planId, profile: savedProfile(s.profile), targets: s.targets };
  out.eatingStyle = s.profile.dietPreference;
  if (s.profile.quickMeals) out.quickMeals = true;
  if (s.adjustments.length) out[`adjust:${s.planId}`] = s.adjustments;
  for (const day of s.plan) {
    // Pairs are read from the plan again on the other side, so the server never has to know them.
    for (const { slot, portion, batchRole: _role, batchCount: _count, batchFromDay: _from, ...meal } of day.meals) {
      out[`meal:${s.planId}:${day.dayNumber}:${slot}`] = meal;
      if (portion !== undefined) out[`portion:${s.planId}:${day.dayNumber}:${slot}`] = portion;
    }
  }
  for (const [key, checked] of Object.entries(s.groceryChecks)) if (checked) out[`grocery:${s.planId}:${key}`] = true;
  return out;
}

function withoutQuick(profile: UserProfile): UserProfile {
  const { quickMeals: _quickMeals, ...rest } = profile;
  return rest;
}

/** Rebuilds the state. `device` supplies what never leaves the device. */
export function fromEntries(received: Entries, device: AppState): AppState {
  const entries = Object.fromEntries(Object.entries(received).map(([key, value]) => [key, upgradeEntry(key, value)]));
  const core = entries.core as Pick<AppState, "planId" | "profile" | "targets"> | null | undefined;
  // "vegetarian" always holds. An older app that saved another diet since then is heard too.
  const saved = fromSavedDiet(core?.profile?.dietPreference);
  const chosen = isEatingStyle(entries.eatingStyle) ? entries.eatingStyle : null;
  const style = saved.style === "vegetarian" ? "vegetarian" : chosen && chosen !== "vegetarian" ? chosen : saved.style;
  const quickMeals = entries.quickMeals === true || saved.quickMeals;
  const stock: Record<string, StockItem> = {};
  const logs: Record<string, DailyLog> = {};
  const days = new Map<number, PlannedMeal[]>();
  const groceryChecks: Record<string, boolean> = {};
  for (const [key, value] of Object.entries(entries)) {
    if (value === null || value === undefined) continue;
    const [kind, a, b, c] = key.split(":");
    if (kind === "stock") stock[key.slice("stock:".length)] = value as StockItem;
    if (kind === "log") logs[a] = { ...(logs[a] ?? { date: a, stepsDone: false }), [b]: value };
    if (!core || a !== core.planId) continue;
    if (kind === "meal") days.set(Number(b), [...(days.get(Number(b)) ?? []), {
      slot: c as MealSlot,
      ...(value as Omit<PlannedMeal, "slot">),
      ...(typeof entries[`portion:${a}:${b}:${c}`] === "number" ? { portion: entries[`portion:${a}:${b}:${c}`] as number } : {}),
    }]);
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
  const plan: DailyPlan[] = markBatches([...days].sort(([x], [y]) => x - y).map(([dayNumber, meals]) => ({
    dayNumber,
    date: addDays(core!.profile!.startDate, dayNumber - 1),
    meals: meals.sort((x, y) => SLOTS.indexOf(x.slot) - SLOTS.indexOf(y.slot)),
  })));
  return {
    ...device,
    planId: core?.planId ?? "",
    profile: core?.profile ? { ...withoutQuick(core.profile), dietPreference: style, ...(quickMeals ? { quickMeals: true } : {}) } : null,
    stock,
    household: isHousehold(entries.household) ? entries.household : undefined,
    taste: isTaste(entries.taste) ? entries.taste : undefined,
    sharedDinners: isSharedDinners(entries.sharedDinners) ? entries.sharedDinners : undefined,
    followedBefore: typeof entries.followedBefore === "number" ? entries.followedBefore : device.followedBefore,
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
      : normalizeFoodPrefList(saved.dislikesPork ? withPorkDisliked(entries.foodDislikes) : entries.foodDislikes),
    foodLikes: entries.foodLikes === undefined
      ? normalizeFoodPrefList(device.foodLikes)
      : normalizeFoodPrefList(entries.foodLikes),
    customRecipes: normalizeCustomRecipes(device.customRecipes),
    recipePlanMode: device.recipePlanMode ?? null,
    pastRecipes: normalizeCustomRecipes(device.pastRecipes),
    recipePlanUnsent: device.recipePlanUnsent,
    recipesChanged: device.recipesChanged,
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
  return ["meal", "grocery", "adjust", "portion"].includes(kind) && plan !== planId;
}
const planOf = (e: Entries) => (e.core as { planId?: string } | null | undefined)?.planId;

/** Entries without the ones the account can't store yet. */
export const without = (entries: Entries, held: ReadonlySet<string>): Entries =>
  held.size ? Object.fromEntries(Object.entries(entries).filter(([key]) => !held.has(key))) : entries;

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
 * Whether this sync round must POST `/api/sync`.
 * Empty batches stay skipped after this page session has already read the account, which keeps
 * rapid taps to one request. A reload restores the localStorage marker but not that in-memory
 * read, so the first round still pulls: otherwise finishing onboarding never talks to the server.
 */
export function shouldPostSync(pending: boolean, readFrom: string | null, user: string): boolean {
  return pending || readFrom !== user;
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

const unsure = (v: unknown) => !!v && typeof v === "object" && !Array.isArray(v) && (v as { unsure?: unknown }).unsure === true;

/** Drop local meal slots that a full day pull no longer includes, so a deleted breakfast does not linger. */
function dropMissingMealSlots(now: Entries, received: Entries): void {
  const days = new Map<string, Set<string>>();
  for (const key of Object.keys(received)) {
    const [kind, plan, day, slot] = key.split(":");
    if (kind !== "meal" || !plan || !day || !slot) continue;
    const id = `${plan}:${day}`;
    const slots = days.get(id) ?? new Set<string>();
    slots.add(slot);
    days.set(id, slots);
  }
  if (!days.size) return;
  for (const key of Object.keys(now)) {
    const [kind, plan, day, slot] = key.split(":");
    if (kind !== "meal" || !plan || !day || !slot) continue;
    const slots = days.get(`${plan}:${day}`);
    if (slots && !slots.has(slot)) now[key] = null;
  }
}

/** True when anything still differs from the last acknowledged snapshot, including in-flight unsure keys. */
export function hasPendingSync(saved: Entries, state: AppState, held: ReadonlySet<string> = new Set()): boolean {
  return Object.keys(without(changesSince(saved, toEntries(state)), held)).length > 0 || Object.values(without(saved, held)).some(unsure);
}

/**
 * Takes in the server's answer. Pending local edits and in-flight changes stay, and are sent next time.
 * `changes` is the batch the server just acknowledged.
 */
export function merge(received: Entries, saved: Entries, sent: Entries, now: Entries, changes: Entries = {}): { saved: Entries; now: Entries } {
  const nextSaved = { ...saved, ...received };
  const nextNow = { ...now };
  for (const [k, v] of Object.entries(received)) {
    if (!same(now[k], sent[k])) continue; // changed here while the request was under way
    const snapshot = saved[k];
    // Last-synced snapshot still differs from this device: keep the local edit and push it next.
    if (!unsure(snapshot) && !same(now[k], snapshot) && !same(now[k], v)) continue;
    nextNow[k] = v;
  }
  dropMissingMealSlots(nextNow, received);
  // A 200 means every sent key is acknowledged, even when a deleted meal is no longer in local entries.
  for (const [k, sentVal] of Object.entries(changes)) {
    const acked = sentVal === null ? null : k in received ? received[k] : sentVal;
    nextSaved[k] = acked;
    const stillAsSent = sentVal === null ? !(k in now) || now[k] === null : same(now[k], sentVal);
    if (!stillAsSent) continue; // a later edit stays local and is queued against the acked value
    if (sentVal === null) delete nextNow[k];
    else if (k in received && same(nextNow[k], sent[k])) nextNow[k] = received[k];
  }
  for (const k of Object.keys(nextSaved)) if (outdated(k, planOf(nextSaved))) delete nextSaved[k];
  return { saved: nextSaved, now: nextNow };
}

/** Drop a server-rejected key from the unsure queue so it is not resent until the local value changes. */
export function dropRejectedEntry(saved: Entries, key: string, now: Entries): Entries {
  return { ...saved, [key]: key in now ? now[key] : null };
}
