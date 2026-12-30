import { addDays, parseDateKey } from "../dates";
import { weekRange } from "../groceries";
import { SLOT_LABEL } from "../plan";
import { nextShopWeek } from "../planView";
import type { MealSlot } from "../types";

export const PUSH_SLOTS = [
  "morning_summary",
  "breakfast",
  "lunch",
  "dinner",
  "afternoon_checkin",
  "hydration_nudge",
  "evening_nudge",
  "weekly_grocery",
  "use_soon",
] as const;

export type PushSlot = (typeof PUSH_SLOTS)[number];

export interface PushPreferences {
  timezone: string;
  enabled: boolean;
  morningSummary: boolean;
  morningTime: string;
  mealReminders: boolean;
  breakfastTime: string;
  lunchTime: string;
  dinnerTime: string;
  afternoonCheckin: boolean;
  afternoonTime: string;
  hydrationNudge: boolean;
  hydrationTime: string;
  eveningNudge: boolean;
  eveningTime: string;
  weeklyGrocery: boolean;
  weeklyGroceryTime: string;
  /** Food at home to use or thaw. Once a day at most, before dinner. */
  useSoon: boolean;
}

/** In time to cook with it tonight, or to move it out of the freezer for tomorrow. */
export const USE_SOON_TIME = "16:00";

export const DEFAULT_PUSH_PREFERENCES: PushPreferences = {
  timezone: "UTC",
  enabled: true,
  morningSummary: true,
  morningTime: "07:30",
  mealReminders: true,
  breakfastTime: "08:00",
  lunchTime: "12:30",
  dinnerTime: "18:30",
  afternoonCheckin: false,
  afternoonTime: "15:00",
  hydrationNudge: false,
  hydrationTime: "15:00",
  eveningNudge: true,
  eveningTime: "20:00",
  weeklyGrocery: true,
  weeklyGroceryTime: "10:00",
  useSoon: true,
};

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const TZ = /^[A-Za-z0-9_+\-/]{1,64}$/;

export const isClockTime = (v: unknown): v is string => typeof v === "string" && TIME.test(v);
export const isTimeZone = (v: unknown): v is string => typeof v === "string" && TZ.test(v);

export function minutesOf(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

/** Quiet hours: 21:00–07:00 local. Optional hydration nudges stay silent then. */
export function inQuietHours(localHHmm: string): boolean {
  if (!isClockTime(localHHmm)) return false;
  const now = minutesOf(localHHmm);
  return now >= 21 * 60 || now < 7 * 60;
}

/** True when `localHHmm` falls in [scheduled, scheduled + windowMinutes). */
export function inTimeWindow(localHHmm: string, scheduled: string, windowMinutes = 15): boolean {
  if (!isClockTime(localHHmm) || !isClockTime(scheduled)) return false;
  const now = minutesOf(localHHmm);
  const start = minutesOf(scheduled);
  return now >= start && now < start + windowMinutes;
}

export function normalizePushPreferences(v: unknown): PushPreferences {
  const src = typeof v === "object" && v !== null ? (v as Record<string, unknown>) : {};
  const bool = (key: string, snake: string, fallback: boolean) => {
    const value = src[key] ?? src[snake];
    return typeof value === "boolean" ? value : fallback;
  };
  const time = (key: string, snake: string, fallback: string) => {
    const value = src[key] ?? src[snake];
    return isClockTime(value) ? value : fallback;
  };
  return {
    timezone: isTimeZone(src.timezone) ? src.timezone : DEFAULT_PUSH_PREFERENCES.timezone,
    enabled: bool("enabled", "enabled", DEFAULT_PUSH_PREFERENCES.enabled),
    morningSummary: bool("morningSummary", "morning_summary", DEFAULT_PUSH_PREFERENCES.morningSummary),
    morningTime: time("morningTime", "morning_time", DEFAULT_PUSH_PREFERENCES.morningTime),
    mealReminders: bool("mealReminders", "meal_reminders", DEFAULT_PUSH_PREFERENCES.mealReminders),
    breakfastTime: time("breakfastTime", "breakfast_time", DEFAULT_PUSH_PREFERENCES.breakfastTime),
    lunchTime: time("lunchTime", "lunch_time", DEFAULT_PUSH_PREFERENCES.lunchTime),
    dinnerTime: time("dinnerTime", "dinner_time", DEFAULT_PUSH_PREFERENCES.dinnerTime),
    afternoonCheckin: bool("afternoonCheckin", "afternoon_checkin", DEFAULT_PUSH_PREFERENCES.afternoonCheckin),
    afternoonTime: time("afternoonTime", "afternoon_time", DEFAULT_PUSH_PREFERENCES.afternoonTime),
    hydrationNudge: bool("hydrationNudge", "hydration_nudge", DEFAULT_PUSH_PREFERENCES.hydrationNudge),
    hydrationTime: time("hydrationTime", "hydration_time", DEFAULT_PUSH_PREFERENCES.hydrationTime),
    eveningNudge: bool("eveningNudge", "evening_nudge", DEFAULT_PUSH_PREFERENCES.eveningNudge),
    eveningTime: time("eveningTime", "evening_time", DEFAULT_PUSH_PREFERENCES.eveningTime),
    weeklyGrocery: bool("weeklyGrocery", "weekly_grocery", DEFAULT_PUSH_PREFERENCES.weeklyGrocery),
    weeklyGroceryTime: time("weeklyGroceryTime", "weekly_grocery_time", DEFAULT_PUSH_PREFERENCES.weeklyGroceryTime),
    useSoon: bool("useSoon", "use_soon", DEFAULT_PUSH_PREFERENCES.useSoon),
  };
}

export function pushPreferencesRow(prefs: PushPreferences): Record<string, unknown> {
  return {
    timezone: prefs.timezone,
    enabled: prefs.enabled,
    morning_summary: prefs.morningSummary,
    morning_time: prefs.morningTime,
    meal_reminders: prefs.mealReminders,
    breakfast_time: prefs.breakfastTime,
    lunch_time: prefs.lunchTime,
    dinner_time: prefs.dinnerTime,
    afternoon_checkin: prefs.afternoonCheckin,
    afternoon_time: prefs.afternoonTime,
    hydration_nudge: prefs.hydrationNudge,
    hydration_time: prefs.hydrationTime,
    evening_nudge: prefs.eveningNudge,
    evening_time: prefs.eveningTime,
    weekly_grocery: prefs.weeklyGrocery,
    weekly_grocery_time: prefs.weeklyGroceryTime,
    use_soon: prefs.useSoon,
    updated_at: new Date().toISOString(),
  };
}

export interface LocalClock {
  date: string;
  time: string;
  weekday: string;
}

export function localClock(now: Date, timeZone: string): LocalClock {
  const zone = isTimeZone(timeZone) ? timeZone : "UTC";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    time: `${get("hour")}:${get("minute")}`,
    weekday: get("weekday"),
  };
}

export interface DueSend {
  slot: PushSlot;
  /** The local day it belongs to: yesterday's when a late reminder goes out after midnight. */
  date: string;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** The reminders whose time came less than `latest` minutes ago, on the person's own clock. */
export function dueSends(prefs: PushPreferences, now: Date, latest: number): DueSend[] {
  const clock = localClock(now, prefs.timezone);
  const yesterday = addDays(clock.date, -1);
  const before = { date: yesterday, time: clock.time, weekday: WEEKDAYS[parseDateKey(yesterday).getDay()] };
  return [
    ...duePushSlots(prefs, clock, latest).map((slot) => ({ slot, date: clock.date })),
    ...duePushSlots(prefs, before, latest, 24 * 60).map((slot) => ({ slot, date: yesterday })),
  ];
}

/**
 * Quiet hours win over a reminder that is running late, and over the optional hydration nudge always. A time the
 * person picked inside them (an early breakfast, a late check-in) is their choice and is kept.
 */
export function duePushSlots(prefs: PushPreferences, clock: LocalClock, windowMinutes = 15, addMinutes = 0): PushSlot[] {
  if (!prefs.enabled || !isClockTime(clock.time)) return [];
  const now = minutesOf(clock.time) + addMinutes;
  const quiet = inQuietHours(clock.time);
  const due = (time: string) =>
    now >= minutesOf(time) && now < minutesOf(time) + windowMinutes && (!quiet || inQuietHours(time));
  const slots: [PushSlot, boolean, string][] = [
    ["morning_summary", prefs.morningSummary, prefs.morningTime],
    ["breakfast", prefs.mealReminders, prefs.breakfastTime],
    ["lunch", prefs.mealReminders, prefs.lunchTime],
    ["dinner", prefs.mealReminders, prefs.dinnerTime],
    ["afternoon_checkin", prefs.afternoonCheckin, prefs.afternoonTime],
    ["hydration_nudge", prefs.hydrationNudge && !quiet, prefs.hydrationTime],
    ["evening_nudge", prefs.eveningNudge, prefs.eveningTime],
    ["weekly_grocery", prefs.weeklyGrocery && clock.weekday === "Sun", prefs.weeklyGroceryTime],
    ["use_soon", prefs.useSoon, USE_SOON_TIME],
  ];
  return slots.filter(([, on, time]) => on && due(time)).map(([slot]) => slot);
}

export function sendKey(userId: string, slot: PushSlot, localDate: string): string {
  return `${userId}|${slot}|${localDate}`;
}

export function alreadySent(sent: ReadonlySet<string>, userId: string, slot: PushSlot, localDate: string): boolean {
  return sent.has(sendKey(userId, slot, localDate));
}

/** The food reminder has no fixed words: lib/smartReminder.ts writes it, or decides there is nothing to say. */
export const PUSH_COPY: Record<Exclude<PushSlot, "use_soon">, { title: string; body: string; url: string }> = {
  morning_summary: { title: "Today's EasyLean plan", body: "Open Today for meals, calories, and your step target.", url: "/today" },
  breakfast: { title: "Breakfast reminder", body: "Your planned breakfast is ready when you are.", url: "/today" },
  lunch: { title: "Lunch reminder", body: "Your planned lunch is waiting on Today.", url: "/today" },
  dinner: { title: "Dinner reminder", body: "Your planned dinner is waiting on Today.", url: "/today" },
  afternoon_checkin: { title: "Steps and water check-in", body: "A quick look at steps and water keeps the day on track.", url: "/today" },
  hydration_nudge: { title: "Afternoon hydration", body: "A glass of water is an easy extra if you want it. Skipping never breaks your streak.", url: "/today" },
  evening_nudge: { title: "Evening check-in", body: "Log weight, keep the streak, or add a bonus workout.", url: "/today" },
  weekly_grocery: { title: "Grocery list ready", body: "This week's groceries are ready to shop.", url: "/groceries" },
};

/** What the server knows about somebody's day when a reminder is due. */
export interface PushDay {
  dayNumber: number;
  /** Without a name the reminder stays general. Minutes are left out when they would mislead. */
  meals: { slot: MealSlot; eaten: boolean; name?: string; minutes?: number }[];
  /** Meals and steps are done. The weigh-in is a bonus. */
  complete: boolean;
}

/** The words of a reminder, or null when what it is about is already done. Without a day it stays general. */
export function pushMessage(slot: Exclude<PushSlot, "use_soon">, day: PushDay | null): { title: string; body: string; url: string } | null {
  const copy = PUSH_COPY[slot];
  if (!day) return copy;
  if (slot === "breakfast" || slot === "lunch" || slot === "dinner") {
    const meal = day.meals.find((m) => m.slot === slot);
    if (!meal || meal.eaten) return null;
    if (!meal.name) return copy;
    const minutes = meal.minutes ? ` ${meal.minutes} ${meal.minutes === 1 ? "minute" : "minutes"} to make.` : "";
    return { ...copy, body: `${SLOT_LABEL[slot]} is ${meal.name}.${minutes}` };
  }
  if (slot === "morning_summary") {
    const names = day.meals.filter((m) => m.slot !== "snack").map((m) => m.name);
    if (names.length < 2 || !names.every(Boolean)) return copy;
    return { ...copy, body: `Today: ${names.slice(0, -1).join(", ")} and ${names.at(-1)}.` };
  }
  if (slot === "evening_nudge" || slot === "afternoon_checkin") return day.complete ? null : copy;
  if (slot === "weekly_grocery") {
    const next = nextShopWeek(day.dayNumber);
    if (next === null) return copy;
    const { from, to } = weekRange(next);
    return { ...copy, body: `Your list for days ${from} to ${to} is ready to shop.`, url: `/groceries?week=${next + 1}` };
  }
  return copy;
}

/** Device copy of reminder times so Settings survives reload even when unsigned. */
export const PUSH_PREFS_STORAGE_KEY = "autopilot30:notification_preferences";

export interface PrefsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const TIME_KEYS = [
  "morningTime",
  "breakfastTime",
  "lunchTime",
  "dinnerTime",
  "afternoonTime",
  "hydrationTime",
  "eveningTime",
  "weeklyGroceryTime",
] as const;

function browserStorage(): PrefsStorage | null {
  try {
    if (typeof localStorage === "undefined") return null;
    return localStorage;
  } catch {
    return null;
  }
}

export function isDefaultPushPreferences(prefs: PushPreferences): boolean {
  return (
    prefs.enabled === DEFAULT_PUSH_PREFERENCES.enabled &&
    prefs.morningSummary === DEFAULT_PUSH_PREFERENCES.morningSummary &&
    prefs.morningTime === DEFAULT_PUSH_PREFERENCES.morningTime &&
    prefs.mealReminders === DEFAULT_PUSH_PREFERENCES.mealReminders &&
    prefs.breakfastTime === DEFAULT_PUSH_PREFERENCES.breakfastTime &&
    prefs.lunchTime === DEFAULT_PUSH_PREFERENCES.lunchTime &&
    prefs.dinnerTime === DEFAULT_PUSH_PREFERENCES.dinnerTime &&
    prefs.afternoonCheckin === DEFAULT_PUSH_PREFERENCES.afternoonCheckin &&
    prefs.afternoonTime === DEFAULT_PUSH_PREFERENCES.afternoonTime &&
    prefs.hydrationNudge === DEFAULT_PUSH_PREFERENCES.hydrationNudge &&
    prefs.hydrationTime === DEFAULT_PUSH_PREFERENCES.hydrationTime &&
    prefs.eveningNudge === DEFAULT_PUSH_PREFERENCES.eveningNudge &&
    prefs.eveningTime === DEFAULT_PUSH_PREFERENCES.eveningTime &&
    prefs.weeklyGrocery === DEFAULT_PUSH_PREFERENCES.weeklyGrocery &&
    prefs.weeklyGroceryTime === DEFAULT_PUSH_PREFERENCES.weeklyGroceryTime
  );
}

export function readLocalPushPreferences(storage: PrefsStorage | null = browserStorage()): PushPreferences | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(PUSH_PREFS_STORAGE_KEY);
    if (!raw) return null;
    return normalizePushPreferences(JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

export function writeLocalPushPreferences(prefs: PushPreferences, storage: PrefsStorage | null = browserStorage()): PushPreferences {
  const next = normalizePushPreferences(prefs);
  if (!storage) return next;
  try {
    storage.setItem(PUSH_PREFS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Private mode or blocked storage: keep the in-memory value.
  }
  return next;
}

/** Keep a saved local time when the remote payload is only the default schedule. */
export function mergePushPreferences(local: unknown, remote: unknown): PushPreferences {
  const localPrefs = local == null ? null : normalizePushPreferences(local);
  const remotePrefs = remote == null ? null : normalizePushPreferences(remote);
  if (localPrefs && remotePrefs) {
    if (isDefaultPushPreferences(remotePrefs) && !isDefaultPushPreferences(localPrefs)) return localPrefs;
    return remotePrefs;
  }
  return localPrefs ?? remotePrefs ?? { ...DEFAULT_PUSH_PREFERENCES };
}

export function applyReminderTime(prefs: PushPreferences, key: (typeof TIME_KEYS)[number], time: string): PushPreferences {
  if (!isClockTime(time)) return prefs;
  return { ...prefs, [key]: time };
}
