import { readFileSync, existsSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { QuietHours } from "@/components/settings/PushChoices";
import { SPLASH_SCREENS } from "@/lib/data/splash";
import {
  crowdedOut, DEFAULT_PUSH_PREFERENCES, dueSends, heldBack, inQuietHours, MOST_A_DAY, normalizePushPreferences, pushesFor, pushPreferencesRow, pushSummary,
  mergePushPreferences, missingPreferences, QUIET_END, QUIET_START, readHeldPreferences, readLocalPushPreferences, readPushAnswer, writeHeldPreferences, writeLocalPushPreferences, writePushAnswer,
  startEarlyDue, tonightMessage, weekReadyMessage, type PushDay, type PushPreferences,
} from "@/lib/logic/pushSchedule";
import { daysFollowed } from "@/lib/progress";
import { installPlace } from "@/lib/pwa";
import type { AppState, DailyPlan } from "@/lib/types";

const prefs = (over: Partial<PushPreferences> = {}): PushPreferences => ({ ...DEFAULT_PUSH_PREFERENCES, timezone: "America/New_York", ...over });
const everything = prefs({ morningSummary: true, breakfastReminder: true, lunchReminder: true, eveningNudge: true, afternoonCheckin: true, hydrationNudge: true });
const names = (p: PushPreferences, day: string) => pushesFor(p, day).map(({ slot }) => slot);

describe("which reminders go out", () => {
  it("starts with dinner and Sunday, and leaves the morning off", () => {
    expect(names(prefs(), "Tue")).toEqual(["tonight_dinner"]);
    expect(names(prefs(), "Sun")).toEqual(["week_ready", "tonight_dinner"]);
    expect(names(prefs({ enabled: false }), "Sun")).toEqual([]);
  });
  it("never plans more than one a day and one a week, whatever is switched on", () => {
    expect(MOST_A_DAY).toBe(1);
    for (const day of ["Mon", "Sat"]) expect(names(everything, day)).toEqual(["tonight_dinner"]);
    expect(names(everything, "Sun")).toEqual(["week_ready", "tonight_dinner"]);
    expect(crowdedOut(everything)).toContain("lunch");
    expect(pushSummary(everything)).toContain("We send one a day at most, plus your week");
    // Every five minutes of a week, in the person's own time zone.
    const days = new Map<string, Set<string>>();
    for (let at = Date.parse("2027-01-03T00:00:00Z"); at < Date.parse("2027-01-10T00:00:00Z"); at += 300_000) {
      for (const { slot, date } of dueSends(everything, new Date(at), 15)) days.set(date, (days.get(date) ?? new Set()).add(slot));
    }
    for (const slots of days.values()) expect([...slots].filter((slot) => slot !== "week_ready")).toHaveLength(1);
    expect([...days.values()].filter((slots) => slots.has("week_ready"))).toHaveLength(1);
  });
  it("says in words what will arrive", () => {
    expect(pushSummary(prefs())).toBe("Every day: Tonight's dinner at 5:00 PM. Sundays: Your week is ready at 6:00 PM.");
    expect(pushSummary(prefs({ tonightDinner: false, weekReady: false, useSoon: false }))).toBe("Nothing is switched on, so nothing will arrive.");
  });
});

describe("quiet hours", () => {
  it("can cross midnight, sit in the day, or be none at all", () => {
    expect([inQuietHours("21:00"), inQuietHours("06:59"), inQuietHours("07:00"), inQuietHours("20:59")]).toEqual([true, true, false, false]);
    expect([inQuietHours("13:30", "13:00", "15:00"), inQuietHours("22:00", "13:00", "15:00")]).toEqual([true, false]);
    expect(inQuietHours("03:00", "00:00", "00:00")).toBe(false);
  });
  it("hold everything back, and what is held back takes nobody else's place", () => {
    const early = { ...everything, quietStart: "16:00", quietEnd: "07:00" };
    expect(names(early, "Mon")).toEqual(["morning_summary"]);
    expect(dueSends(prefs({ quietStart: "16:00", quietEnd: "07:00" }), new Date("2027-01-05T22:01:00Z"), 15)).toEqual([]);
  });
  it("don't take away a time somebody chose before they could be set", () => {
    const old = normalizePushPreferences({ timezone: "UTC", tonight_dinner: null, meal_reminders: false, morning_summary: true, morning_time: "06:30", weekly_grocery: false, quiet_start: null, quiet_end: null });
    expect(old.quietStart).toBeUndefined();
    expect(dueSends(old, new Date("2027-01-05T06:31:00Z"), 15)).toEqual([{ slot: "morning_summary", date: "2027-01-05" }]);
  });
  it("stay off for fresh quiz defaults, and Settings shows the Off copy", () => {
    expect(DEFAULT_PUSH_PREFERENCES.quietStart ?? null).toBeNull();
    expect(DEFAULT_PUSH_PREFERENCES.quietEnd ?? null).toBeNull();
    const storage = { data: {} as Record<string, string>, getItem: (key: string) => storage.data[key] ?? null, setItem: (key: string, value: string) => { storage.data[key] = value; } };
    const quiz = writeLocalPushPreferences({ ...DEFAULT_PUSH_PREFERENCES }, storage);
    expect(quiz.quietStart).toBeUndefined();
    expect(quiz.quietEnd).toBeUndefined();
    expect(readLocalPushPreferences(storage)?.quietStart).toBeUndefined();
    expect(pushPreferencesRow(quiz)).toMatchObject({ quiet_start: null, quiet_end: null });
    expect(heldBack(quiz, "22:00")).toBe(false);
    const html = renderToStaticMarkup(createElement(QuietHours, { prefs: quiz, onChange: () => {} }));
    expect(html).toContain("Off. Reminders come at the times you chose.");
    expect(html).toContain('aria-checked="false"');
    expect(html).not.toContain("Nothing arrives between these times.");
    const unsaved = renderToStaticMarkup(createElement(QuietHours, { prefs: { ...DEFAULT_PUSH_PREFERENCES, quietStart: null, quietEnd: null }, onChange: () => {} }));
    expect(unsaved).toContain("Off. Reminders come at the times you chose.");
  });
  it("turn on when they are saved, and suggest 21:00 to 07:00", () => {
    const storage = { data: {} as Record<string, string>, getItem: (key: string) => storage.data[key] ?? null, setItem: (key: string, value: string) => { storage.data[key] = value; } };
    const saved = writeLocalPushPreferences({ ...DEFAULT_PUSH_PREFERENCES, quietStart: QUIET_START, quietEnd: QUIET_END }, storage);
    expect(saved).toMatchObject({ quietStart: "21:00", quietEnd: "07:00" });
    expect(readLocalPushPreferences(storage)).toMatchObject({ quietStart: "21:00", quietEnd: "07:00" });
    expect(heldBack(saved, "22:00")).toBe(true);
    const html = renderToStaticMarkup(createElement(QuietHours, { prefs: saved, onChange: () => {} }));
    expect(html).toContain("Nothing arrives between these times.");
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain('value="21:00"');
    expect(html).toContain('value="07:00"');
    const suggested = renderToStaticMarkup(createElement(QuietHours, { prefs: DEFAULT_PUSH_PREFERENCES, onChange: () => {} }));
    expect(suggested).toContain("Off. Reminders come at the times you chose.");
    expect(readFileSync(new URL("../components/settings/PushChoices.tsx", import.meta.url), "utf8")).toContain("next ? { quietStart, quietEnd }");
  });
  it("are ignored by the schedule when they were never saved", () => {
    const unsaved = normalizePushPreferences({ timezone: "UTC", tonightDinner: true, tonightTime: "20:55", weekReady: false, useSoon: false });
    expect(unsaved.quietStart).toBeUndefined();
    expect(dueSends(unsaved, new Date("2027-01-05T21:03:00Z"), 15)).toEqual([{ slot: "tonight_dinner", date: "2027-01-05" }]);
    expect(dueSends({ ...unsaved, quietStart: null, quietEnd: null }, new Date("2027-01-05T21:03:00Z"), 15)).toEqual([{ slot: "tonight_dinner", date: "2027-01-05" }]);
    const saved = { ...unsaved, quietStart: QUIET_START, quietEnd: QUIET_END };
    expect(dueSends(saved, new Date("2027-01-05T21:03:00Z"), 15)).toEqual([]);
  });
});

describe("time zones", () => {
  it.each([
    ["America/New_York", "2027-01-05T22:00:00Z"], ["America/Los_Angeles", "2027-01-06T01:00:00Z"], ["Asia/Kolkata", "2027-01-05T11:30:00Z"],
    ["Australia/Sydney", "2027-01-05T06:00:00Z"], ["Pacific/Kiritimati", "2027-01-05T03:00:00Z"],
  ])("sends dinner at five in %s", (timezone, at) => {
    const p = prefs({ timezone });
    expect(dueSends(p, new Date(at), 15)).toEqual([{ slot: "tonight_dinner", date: "2027-01-05" }]);
    expect(dueSends(p, new Date(Date.parse(at) - 60_000), 15)).toEqual([]);
    expect(dueSends(p, new Date(Date.parse(at) + 15 * 60_000), 15)).toEqual([]);
  });
  it("keeps the local time when the clocks change", () => {
    expect(dueSends(prefs(), new Date("2027-03-12T22:00:00Z"), 15)).toHaveLength(1); // still winter time
    expect(dueSends(prefs(), new Date("2027-03-15T21:00:00Z"), 15)).toHaveLength(1); // summer time
    expect(dueSends(prefs(), new Date("2027-03-15T22:00:00Z"), 15)).toHaveLength(0);
  });
  it("knows it is Sunday there, not here", () => {
    const sydney = prefs({ timezone: "Australia/Sydney" });
    expect(dueSends(sydney, new Date("2027-01-03T07:00:00Z"), 15)).toEqual([{ slot: "week_ready", date: "2027-01-03" }]);
    expect(dueSends(sydney, new Date("2027-01-04T07:00:00Z"), 15)).toEqual([]);
  });
});

describe("a break and another day", () => {
  it("sends the week on the day they chose", () => {
    const friday = prefs({ weekReadyDay: "Fri", weekReadyTime: "09:00", tonightDinner: false, useSoon: false });
    expect(names(friday, "Sun")).toEqual([]);
    expect(names(friday, "Fri")).toEqual(["week_ready"]);
    expect(pushSummary(friday)).toBe("Fridays: Your week is ready at 9:00 AM.");
  });
  it("is quiet while paused and starts again by itself", () => {
    const paused = prefs({ pausedUntil: "2027-01-05" });
    expect(dueSends(paused, new Date("2027-01-04T22:00:00Z"), 15)).toEqual([]);
    expect(startEarlyDue(paused, new Date("2027-01-04T14:00:00Z"), 15)).toBeNull();
    expect(dueSends(paused, new Date("2027-01-05T22:00:00Z"), 15)).toHaveLength(1);
  });
  it("gives breakfast and lunch each a switch, and keeps what the shared one said", () => {
    expect(normalizePushPreferences({ meal_reminders: true })).toMatchObject({ breakfastReminder: true, lunchReminder: true });
    expect(names(prefs({ tonightDinner: false, useSoon: false, breakfastReminder: true }), "Mon")).toEqual(["breakfast"]);
    // Switching tonight's dinner off is final: the old dinner reminder doesn't come back in its place.
    expect(names(prefs({ tonightDinner: false, useSoon: false, mealReminders: true }), "Mon")).toEqual([]);
  });
});

describe("choices the account has no place for yet", () => {
  const storage = () => { const data: Record<string, string> = {}; return { data, getItem: (key: string) => data[key] ?? null, setItem: (key: string, value: string) => { data[key] = value; } }; };
  const { tonight_dinner: _a, tonight_time: _b, week_ready: _c, week_ready_time: _d, week_ready_day: _e, paused_until: _f, breakfast_reminder: _g, lunch_reminder: _h, quiet_start: _i, quiet_end: _j, ...before118 } = pushPreferencesRow(prefs({ morningSummary: true })) as Record<string, unknown>;
  it("are named, and win over the account until it has them", () => {
    const held = missingPreferences(before118);
    expect(held).toEqual(["tonightDinner", "tonightTime", "weekReady", "weekReadyTime", "weekReadyDay", "pausedUntil", "breakfastReminder", "lunchReminder", "quietStart", "quietEnd"]);
    const mine = prefs({ tonightDinner: false, tonightTime: "16:15", quietStart: "20:00", quietEnd: "08:00", pausedUntil: "2027-02-01" });
    expect(mergePushPreferences(mine, before118, held)).toEqual({ ...mine, morningSummary: true });
    // Quiet hours switched off on the device stay off.
    const off = prefs(); delete off.quietStart; delete off.quietEnd;
    expect(mergePushPreferences(off, pushPreferencesRow(prefs()), held).quietStart).toBeUndefined();
    expect(missingPreferences(pushPreferencesRow(mine))).toEqual([]);
  });
  it("are remembered on the device", () => {
    const store = storage();
    writeHeldPreferences(["tonightTime", "quietStart"], store);
    expect(readHeldPreferences(store)).toEqual(["tonightTime", "quietStart"]);
    store.data["easylean:push-held"] = '["nonsense", 3]';
    expect(readHeldPreferences(store)).toEqual([]);
  });
});

describe("saved choices", () => {
  it("come back the same", () => {
    const mine = prefs({ tonightTime: "17:15", weekReady: false, quietStart: "20:00", quietEnd: "08:00", morningSummary: true });
    expect(normalizePushPreferences(pushPreferencesRow(mine))).toEqual(mine);
    expect(normalizePushPreferences(JSON.parse(JSON.stringify(mine)))).toEqual(mine);
  });
  it("carry over what somebody had before these reminders existed", () => {
    const morningOnly = { timezone: "UTC", enabled: true, morning_summary: true, meal_reminders: false, weekly_grocery: false };
    expect(names(normalizePushPreferences({ ...morningOnly, use_soon: false }), "Sun")).toEqual(["morning_summary"]);
    expect(names(normalizePushPreferences({ ...morningOnly, meal_reminders: true, weekly_grocery: true }), "Sun")).toEqual(["week_ready", "tonight_dinner"]);
  });
});

describe("the words", () => {
  const day = (dinner: Partial<PushDay["meals"][number]> = {}): PushDay => ({ dayNumber: 3, complete: false, meals: [{ slot: "dinner", eaten: false, name: "Honey Garlic Chicken", minutes: 25, ...dinner }] });
  it("say what is for dinner, how long it takes, and whether the food is there", () => {
    expect(tonightMessage(day(), { missing: [] })?.body).toBe("Tonight: Honey Garlic Chicken, 25 min. You've got everything on your list.");
    expect(tonightMessage(day(), { missing: ["broccoli", "rice"] })?.body).toBe("Tonight: Honey Garlic Chicken, 25 min. You still need broccoli and rice.");
    expect(tonightMessage(day(), { missing: ["a", "b", "c"] })?.body).toBe("Tonight: Honey Garlic Chicken, 25 min.");
    expect(tonightMessage(day())?.body).toBe("Tonight: Honey Garlic Chicken, 25 min.");
    expect(tonightMessage(day(), { missing: [], thaw: { foods: ["salmon"], meal: "Salmon Bowl" } })?.body).toContain("For tomorrow, move the salmon from the freezer to the fridge.");
  });
  it("stay quiet without a dinner to cook", () => {
    for (const none of [null, day({ eaten: true }), day({ out: true, name: undefined }), day({ name: undefined })]) expect(tonightMessage(none)).toBeNull();
  });
  it("announce a dinner that cooks all day while there is time to start it", () => {
    const slow = day({ name: "Pot Roast", minutes: undefined, hours: 8 });
    expect(tonightMessage(slow, null, true)?.body).toBe("Pot Roast takes about 8 hours, most of it on its own.");
    expect(tonightMessage(day(), null, true)).toBeNull();
    expect(tonightMessage(slow)).toMatchObject({ url: "/today?swap=dinner" });
    expect(startEarlyDue(prefs(), new Date("2027-01-05T14:02:00Z"), 15)).toBe("2027-01-05");
    expect(startEarlyDue(prefs(), new Date("2027-01-05T14:20:00Z"), 15)).toBeNull();
    expect(startEarlyDue(prefs({ tonightDinner: false }), new Date("2027-01-05T14:02:00Z"), 15)).toBeNull();
    expect(startEarlyDue(prefs({ quietStart: "21:00", quietEnd: "10:00" }), new Date("2027-01-05T14:02:00Z"), 15)).toBeNull();
  });
  it("preview the week and link to its grocery list", () => {
    const dinners = ["Chili", "Tacos", "Salmon Bowl", "Soup", "Pasta"].map((name, i) => ({ date: `2027-01-0${4 + i}`, name }));
    expect(weekReadyMessage({ dinners, week: 2 })).toMatchObject({
      title: "Your week is ready", body: "Mon Chili, Tue Tacos, Wed Salmon Bowl and 2 more. So is your grocery list.", url: "/today?week=1",
      actions: [{ url: "/today?week=1" }, { url: "/groceries?week=2" }],
    });
    expect(weekReadyMessage({ dinners: [{ date: "2027-01-04" }], week: 2 })).toBeNull();
    expect(weekReadyMessage(null)).toBeNull();
  });
  it("never blame anybody", () => {
    const said = readFileSync(new URL("../lib/logic/pushSchedule.ts", import.meta.url), "utf8") + readFileSync(new URL("../components/today/NextStepCard.tsx", import.meta.url), "utf8");
    expect(said).not.toMatch(/you missed|don't (lose|break)|keep (the|your) streak|fall(ing)? behind|failed|still haven't/i);
  });
});

describe("days followed", () => {
  const day = (dayNumber: number, eaten: number): DailyPlan => ({ dayNumber, date: `2027-01-${String(dayNumber).padStart(2, "0")}`, meals: (["breakfast", "lunch", "dinner", "snack"] as const).map((slot, i) => ({ slot, mealId: "el001", originalMealId: "el001", swapCount: 0, eaten: i < eaten })) });
  const settings = {} as AppState["settings"];
  it("counts up and never back", () => {
    expect(daysFollowed({ plan: [day(1, 4), day(2, 2), day(3, 1)], settings })).toBe(2);
    expect(daysFollowed({ plan: [day(1, 4), day(2, 0), day(3, 0), day(4, 3)], settings })).toBe(2);
  });
  it("goes on from the months before", () => {
    expect(daysFollowed({ plan: [day(1, 4)], settings, followedBefore: 21 })).toBe(22);
    expect(daysFollowed({ plan: [day(1, 4)], settings: { ...settings, streak: { through: "2026-12-31", days: 9 } } })).toBe(10);
  });
});

describe("the Home Screen", () => {
  const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ";
  it("knows where Share is, and when there is none", () => {
    expect(installPlace(iphone + "Version/18.5 Mobile/15E148 Safari/604.1")).toBe("iphone_safari");
    expect(installPlace(iphone + "CriOS/143.0 Mobile/15E148 Safari/604.1")).toBe("iphone_browser");
    expect(installPlace(iphone + "Mobile/15E148 Instagram 360.0")).toBe("iphone_in_app");
    expect(installPlace("Mozilla/5.0 (Linux; Android 15) Chrome/143.0 Mobile")).toBe("other");
    expect(installPlace("Mozilla/5.0 (Macintosh) Version/18.5 Safari/605.1", "MacIntel", 5)).toBe("iphone_safari");
  });
  it("has a start picture for every screen it names", () => {
    expect(SPLASH_SCREENS.length).toBeGreaterThanOrEqual(12);
    for (const { url } of SPLASH_SCREENS) expect(existsSync(new URL(`../public${url}`, import.meta.url)), url).toBe(true);
    expect(new Set(SPLASH_SCREENS.map(({ media }) => media)).size).toBe(SPLASH_SCREENS.length);
  });
});

describe("asking the account about reminders", () => {
  it("counts an answer for the same person on the same day only, until something is changed", () => {
    const data = new Map<string, string>();
    const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
    expect(readPushAnswer("a", "2026-12-30", store)).toBeNull();
    writePushAnswer({ user: "a", day: "2026-12-30", chosen: false }, store);
    expect(readPushAnswer("a", "2026-12-30", store)).toBe(false);
    expect(readPushAnswer("a", "2026-12-31", store)).toBeNull();
    expect(readPushAnswer("b", "2026-12-30", store)).toBeNull();
    expect(readPushAnswer(null, "2026-12-30", store)).toBeNull();
    writePushAnswer(null, store);
    expect(readPushAnswer("a", "2026-12-30", store)).toBeNull();
  });
});
