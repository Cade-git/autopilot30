import { addDays, parseDateKey } from "../dates";
import { SLOT_LABEL } from "../plan";
import type { MealSlot } from "../types";

export const PUSH_SLOTS = [
  "morning_summary",
  "breakfast",
  "lunch",
  "dinner",
  "afternoon_checkin",
  "hydration_nudge",
  "evening_nudge",
  "week_ready",
  "tonight_dinner",
  "use_soon",
] as const;

export type PushSlot = (typeof PUSH_SLOTS)[number];

export interface PushPreferences {
  timezone: string;
  enabled: boolean;
  /** What's for dinner, before anybody is hungry. */
  tonightDinner: boolean;
  tonightTime: string;
  /** Sunday evening: the dinners of the coming week and its grocery list. */
  weekReady: boolean;
  weekReadyTime: string;
  /** Nothing arrives in between. Left out for people who chose their times before this could be set. */
  quietStart?: string;
  quietEnd?: string;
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
  /** Food at home to use or thaw. Once a day at most, before dinner. */
  useSoon: boolean;
}

/** In time to cook with it tonight, or to move it out of the freezer for tomorrow. */
export const USE_SOON_TIME = "16:00";
/** A dinner that cooks for hours is announced in the morning instead, while there is still time to start it. */
export const START_EARLY_TIME = "09:00";
/** Never more than this many notifications on one day. The database holds to it too (claim_push). */
export const MOST_A_DAY = 2;
export const QUIET_START = "21:00";
export const QUIET_END = "07:00";

export const DEFAULT_PUSH_PREFERENCES: PushPreferences = {
  timezone: "UTC",
  enabled: true,
  tonightDinner: true,
  tonightTime: "16:30",
  weekReady: true,
  weekReadyTime: "18:00",
  quietStart: QUIET_START,
  quietEnd: QUIET_END,
  morningSummary: false,
  morningTime: "07:30",
  mealReminders: false,
  breakfastTime: "08:00",
  lunchTime: "12:30",
  dinnerTime: "18:30",
  afternoonCheckin: false,
  afternoonTime: "15:00",
  hydrationNudge: false,
  hydrationTime: "15:00",
  eveningNudge: false,
  eveningTime: "20:00",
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

/** Quiet hours on the person's own clock, 9 pm to 7 am unless they chose others. The same time twice means none. */
export function inQuietHours(localHHmm: string, start: string = QUIET_START, end: string = QUIET_END): boolean {
  if (!isClockTime(localHHmm)) return false;
  const [now, from, to] = [localHHmm, start, end].map(minutesOf);
  return from <= to ? now >= from && now < to : now >= from || now < to;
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
  // Rows from before these reminders: dinner and Sunday stay as that person had them.
  const tonight = bool("mealReminders", "meal_reminders", DEFAULT_PUSH_PREFERENCES.tonightDinner);
  const sunday = bool("weeklyGrocery", "weekly_grocery", DEFAULT_PUSH_PREFERENCES.weekReady);
  const quietStart = src.quietStart ?? src.quiet_start;
  const quietEnd = src.quietEnd ?? src.quiet_end;
  return {
    timezone: isTimeZone(src.timezone) ? src.timezone : DEFAULT_PUSH_PREFERENCES.timezone,
    enabled: bool("enabled", "enabled", DEFAULT_PUSH_PREFERENCES.enabled),
    tonightDinner: bool("tonightDinner", "tonight_dinner", tonight),
    tonightTime: time("tonightTime", "tonight_time", DEFAULT_PUSH_PREFERENCES.tonightTime),
    weekReady: bool("weekReady", "week_ready", sunday),
    weekReadyTime: time("weekReadyTime", "week_ready_time", DEFAULT_PUSH_PREFERENCES.weekReadyTime),
    ...(isClockTime(quietStart) && isClockTime(quietEnd) ? { quietStart, quietEnd } : {}),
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
    use_soon: prefs.useSoon,
    tonight_dinner: prefs.tonightDinner,
    tonight_time: prefs.tonightTime,
    week_ready: prefs.weekReady,
    week_ready_time: prefs.weekReadyTime,
    quiet_start: prefs.quietStart ?? null,
    quiet_end: prefs.quietEnd ?? null,
    updated_at: new Date().toISOString(),
  };
}

/** The columns each later migration added, newest first. A database without them still saves the rest. */
export const LATER_PUSH_COLUMNS = [
  ["tonight_dinner", "tonight_time", "week_ready", "week_ready_time", "quiet_start", "quiet_end"], // 118
  ["use_soon"], // 112
];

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

/** Everything they switched on for that day of the week, most useful first. */
function chosenPushes(prefs: PushPreferences, weekday: string): { slot: PushSlot; time: string }[] {
  const { tonightDinner } = prefs;
  const slots: [PushSlot, boolean, string][] = [
    ["week_ready", prefs.weekReady && weekday === "Sun", prefs.weekReadyTime],
    ["tonight_dinner", tonightDinner, prefs.tonightTime],
    ["morning_summary", prefs.morningSummary, prefs.morningTime],
    // This one and "Use it soon" are part of "Tonight's dinner" while that is on.
    ["dinner", prefs.mealReminders && !tonightDinner, prefs.dinnerTime],
    ["lunch", prefs.mealReminders, prefs.lunchTime],
    ["breakfast", prefs.mealReminders, prefs.breakfastTime],
    ["use_soon", prefs.useSoon && !tonightDinner, USE_SOON_TIME],
    ["evening_nudge", prefs.eveningNudge, prefs.eveningTime],
    ["afternoon_checkin", prefs.afternoonCheckin, prefs.afternoonTime],
    ["hydration_nudge", prefs.hydrationNudge, prefs.hydrationTime],
  ];
  return prefs.enabled ? slots.filter(([, on]) => on).map(([slot, , time]) => ({ slot, time })) : [];
}

/** Whether a reminder set for this time would be held back by their quiet hours. */
export function heldBack(prefs: PushPreferences, time: string): boolean {
  return !!prefs.quietStart && !!prefs.quietEnd && inQuietHours(time, prefs.quietStart, prefs.quietEnd);
}

/** What really goes out on that day of the week: the first two they chose, outside their quiet hours. */
export function pushesFor(prefs: PushPreferences, weekday: string): { slot: PushSlot; time: string }[] {
  return chosenPushes(prefs, weekday).filter(({ slot, time }) =>
    !heldBack(prefs, time) && !(slot === "hydration_nudge" && inQuietHours(time))).slice(0, MOST_A_DAY);
}

/** What they switched on that never fits into a day, so Settings can say so. */
export function crowdedOut(prefs: PushPreferences): PushSlot[] {
  const sent = new Set(["Sun", "Mon"].flatMap((day) => pushesFor(prefs, day).map(({ slot }) => slot)));
  return [...new Set(chosenPushes(prefs, "Sun").filter(({ slot, time }) => !sent.has(slot) && !heldBack(prefs, time)).map(({ slot }) => slot))];
}

/** Quiet hours win over a reminder that is running late. A time chosen before quiet hours could be set is kept. */
export function duePushSlots(prefs: PushPreferences, clock: LocalClock, windowMinutes = 15, addMinutes = 0): PushSlot[] {
  if (!prefs.enabled || !isClockTime(clock.time)) return [];
  const now = minutesOf(clock.time) + addMinutes;
  const quiet = inQuietHours(clock.time, prefs.quietStart, prefs.quietEnd);
  const due = (time: string) =>
    now >= minutesOf(time) && now < minutesOf(time) + windowMinutes && (!quiet || inQuietHours(time, prefs.quietStart, prefs.quietEnd));
  return pushesFor(prefs, clock.weekday).filter(({ time }) => due(time)).map(({ slot }) => slot);
}

/** The morning chance to announce a dinner that cooks for hours. It is the same reminder, so it only comes once. */
export function startEarlyDue(prefs: PushPreferences, now: Date, latest: number): string | null {
  const clock = localClock(now, prefs.timezone);
  const at = minutesOf(clock.time) - minutesOf(START_EARLY_TIME);
  const wanted = pushesFor(prefs, clock.weekday).some(({ slot, time }) => slot === "tonight_dinner" && time > START_EARLY_TIME);
  return wanted && at >= 0 && at < latest && !heldBack(prefs, clock.time) ? clock.date : null;
}

export function sendKey(userId: string, slot: PushSlot, localDate: string): string {
  return `${userId}|${slot}|${localDate}`;
}

export function alreadySent(sent: ReadonlySet<string>, userId: string, slot: PushSlot, localDate: string): boolean {
  return sent.has(sendKey(userId, slot, localDate));
}

export interface PushMessage {
  title: string;
  body: string;
  url: string;
  /** Buttons under the notification, where the phone shows them. */
  actions?: { title: string; url: string }[];
}

/** These have no general words. Without something real to say they stay quiet. */
export type SpecificSlot = "use_soon" | "tonight_dinner" | "week_ready";
export const PUSH_COPY: Record<Exclude<PushSlot, SpecificSlot>, PushMessage> = {
  morning_summary: { title: "Here's today", body: "Your meals for today are planned.", url: "/today" },
  breakfast: { title: "Breakfast reminder", body: "Your planned breakfast is ready when you are.", url: "/today" },
  lunch: { title: "Lunch reminder", body: "Your planned lunch is waiting on Today.", url: "/today" },
  dinner: { title: "Dinner reminder", body: "Your planned dinner is waiting on Today.", url: "/today" },
  afternoon_checkin: { title: "Steps and water check-in", body: "A quick look at steps and water, if you like.", url: "/today" },
  hydration_nudge: { title: "Afternoon hydration", body: "A glass of water is an easy extra if you want it. Skipping is fine.", url: "/today" },
  evening_nudge: { title: "Evening check-in", body: "Mark off today's meals if you like. A weigh-in is up to you.", url: "/today" },
};

/** What the server knows about somebody's day when a reminder is due. */
export interface PushDay {
  dayNumber: number;
  /** Without a name the reminder stays general. Minutes are left out when they would mislead. */
  meals: { slot: MealSlot; eaten: boolean; name?: string; minutes?: number; hours?: number; out?: boolean }[];
  /** Meals and steps are done. The weigh-in is a bonus. */
  complete: boolean;
}

/** The words of a reminder, or null when what it is about is already done. Without a day it stays general. */
export function pushMessage(slot: Exclude<PushSlot, SpecificSlot>, day: PushDay | null): PushMessage | null {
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
  return copy;
}

/** What is known about the food at home for tonight. Left out when there is none on record. */
export interface TonightKitchen {
  /** Foods for dinner that aren't at home. */
  missing: string[];
  thaw?: { foods: string[]; meal: string };
}

const listed = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/** Tonight's dinner in one line. `early`: the morning chance, only for what has to cook for hours. */
export function tonightMessage(day: PushDay | null, kitchen: TonightKitchen | null = null, early = false): PushMessage | null {
  const dinner = day?.meals.find((m) => m.slot === "dinner");
  if (!dinner?.name || dinner.eaten || dinner.out) return null;
  const hours = dinner.hours ? `about ${dinner.hours} hours` : "";
  if (early) {
    return hours ? { title: "Start dinner early today", body: `${dinner.name} takes ${hours}, most of it on its own.`, url: "/today" } : null;
  }
  if (hours) {
    return { title: "Tonight's dinner", body: `Tonight: ${dinner.name}. It takes ${hours}, so if it isn't on yet, you can swap it for something quick.`, url: "/today?swap=dinner" };
  }
  const food = !kitchen ? "" : !kitchen.missing.length ? " You've got everything on your list."
    : kitchen.missing.length <= 2 ? ` You still need ${listed(kitchen.missing)}.` : "";
  const thaw = kitchen?.thaw ? ` For tomorrow, move the ${listed(kitchen.thaw.foods)} from the freezer to the fridge.` : "";
  return { title: "Tonight's dinner", body: `Tonight: ${dinner.name}${dinner.minutes ? `, ${dinner.minutes} min` : ""}.${food}${thaw}`, url: "/today" };
}

/** The dinners of the coming days, as the server knows them on a Sunday evening. */
export interface WeekAhead {
  /** In order. An evening out has no name. */
  dinners: { date: string; name?: string }[];
  /** The grocery week those days begin in, counted from 1. */
  week: number;
}

export function weekReadyMessage(ahead: WeekAhead | "next_month" | null): PushMessage | null {
  if (!ahead) return null;
  if (ahead === "next_month") return { title: "Your next month is ready", body: "Open EasyLean and your next 30 days of meals are planned.", url: "/today" };
  const named = ahead.dinners.filter((d) => d.name).map((d) => `${parseDateKey(d.date).toLocaleDateString("en-US", { weekday: "short" })} ${d.name}`);
  if (!named.length) return null;
  const more = named.length - 3;
  const body = more > 0 ? `${named.slice(0, 3).join(", ")} and ${more} more.` : `${listed(named)}.`;
  const groceries = `/groceries?week=${ahead.week}`;
  return { title: "Your week is ready", body: `${body} So is your grocery list.`, url: "/today?week=1", actions: [{ title: "See the week", url: "/today?week=1" }, { title: "Grocery list", url: groceries }] };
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
  "tonightTime",
  "weekReadyTime",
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
  const { timezone: _timezone, ...defaults } = DEFAULT_PUSH_PREFERENCES;
  return Object.entries(defaults).every(([key, value]) => prefs[key as keyof PushPreferences] === value);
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

export const PUSH_NAMES: Record<PushSlot, string> = {
  tonight_dinner: "Tonight's dinner",
  week_ready: "Your week is ready",
  morning_summary: "Here's today",
  breakfast: "the breakfast reminder",
  lunch: "the lunch reminder",
  dinner: "the dinner reminder",
  afternoon_checkin: "the afternoon check-in",
  hydration_nudge: "the water reminder",
  evening_nudge: "the evening check-in",
  use_soon: "Use it soon",
};

/** "16:30" as "4:30 PM". */
export function clockLabel(time: string): string {
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** What their choices add up to, in one or two sentences. */
export function pushSummary(prefs: PushPreferences): string {
  const on = { ...prefs, enabled: true };
  const say = (day: string) => pushesFor(on, day).sort((a, b) => a.time.localeCompare(b.time)).map(({ slot, time }) => `${PUSH_NAMES[slot]} at ${clockLabel(time)}`);
  const [weekday, sunday] = [say("Mon"), say("Sun")];
  const daily = weekday.filter((push) => sunday.includes(push));
  const notSunday = weekday.filter((push) => !sunday.includes(push));
  const onlySunday = sunday.filter((push) => !weekday.includes(push));
  if (!weekday.length && !sunday.length) return "Nothing is switched on, so nothing will arrive.";
  const crowded = crowdedOut(on).map((slot) => PUSH_NAMES[slot]);
  return [
    daily.length > 0 && `Every day: ${listed(daily)}.`,
    notSunday.length > 0 && `Monday to Saturday: ${listed(notSunday)}.`,
    onlySunday.length > 0 && `Sundays: ${listed(onlySunday)}.`,
    crowded.length > 0 && `We never send more than ${MOST_A_DAY} a day, so ${listed(crowded)} won't come unless you switch another one off.`,
  ].filter(Boolean).join(" ");
}
