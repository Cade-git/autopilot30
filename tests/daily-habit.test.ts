import { readFileSync, existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SPLASH_SCREENS } from "@/lib/data/splash";
import {
  crowdedOut, DEFAULT_PUSH_PREFERENCES, dueSends, inQuietHours, MOST_A_DAY, normalizePushPreferences, pushesFor, pushPreferencesRow, pushSummary,
  startEarlyDue, tonightMessage, weekReadyMessage, type PushDay, type PushPreferences,
} from "@/lib/logic/pushSchedule";
import { daysFollowed } from "@/lib/progress";
import { installPlace } from "@/lib/pwa";
import type { AppState, DailyPlan } from "@/lib/types";

const prefs = (over: Partial<PushPreferences> = {}): PushPreferences => ({ ...DEFAULT_PUSH_PREFERENCES, timezone: "America/New_York", ...over });
const everything = prefs({ morningSummary: true, mealReminders: true, eveningNudge: true, afternoonCheckin: true, hydrationNudge: true });
const names = (p: PushPreferences, day: string) => pushesFor(p, day).map(({ slot }) => slot);

describe("which reminders go out", () => {
  it("starts with dinner and Sunday, and leaves the morning off", () => {
    expect(names(prefs(), "Tue")).toEqual(["tonight_dinner"]);
    expect(names(prefs(), "Sun")).toEqual(["week_ready", "tonight_dinner"]);
    expect(names(prefs({ enabled: false }), "Sun")).toEqual([]);
  });
  it("never plans more than two for one day, whatever is switched on", () => {
    for (const day of ["Sun", "Mon", "Sat"]) expect(pushesFor(everything, day)).toHaveLength(MOST_A_DAY);
    expect(names(everything, "Mon")).toEqual(["tonight_dinner", "morning_summary"]);
    expect(crowdedOut(everything)).toContain("lunch");
    expect(pushSummary(everything)).toContain("We never send more than 2 a day");
    // Every five minutes of a week, in the person's own time zone.
    const days = new Map<string, Set<string>>();
    for (let at = Date.parse("2027-01-03T00:00:00Z"); at < Date.parse("2027-01-10T00:00:00Z"); at += 300_000) {
      for (const { slot, date } of dueSends(everything, new Date(at), 15)) days.set(date, (days.get(date) ?? new Set()).add(slot));
    }
    expect(Math.max(...[...days.values()].map((slots) => slots.size))).toBe(2);
  });
  it("says in words what will arrive", () => {
    expect(pushSummary(prefs())).toBe("Every day: Tonight's dinner at 4:30 PM. Sundays: Your week is ready at 6:00 PM.");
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
    expect(names(early, "Mon")).toEqual(["morning_summary", "lunch"]);
    expect(dueSends(prefs({ quietStart: "16:00" }), new Date("2027-01-05T21:31:00Z"), 15)).toEqual([]);
  });
  it("don't take away a time somebody chose before they could be set", () => {
    const old = normalizePushPreferences({ timezone: "UTC", tonight_dinner: null, meal_reminders: true, morning_summary: true, morning_time: "06:30", weekly_grocery: false, quiet_start: null, quiet_end: null });
    expect(old.quietStart).toBeUndefined();
    expect(dueSends(old, new Date("2027-01-05T06:31:00Z"), 15)).toEqual([{ slot: "morning_summary", date: "2027-01-05" }]);
  });
});

describe("time zones", () => {
  it.each([
    ["America/New_York", "2027-01-05T21:30:00Z"], ["America/Los_Angeles", "2027-01-06T00:30:00Z"], ["Asia/Kolkata", "2027-01-05T11:00:00Z"],
    ["Australia/Sydney", "2027-01-05T05:30:00Z"], ["Pacific/Kiritimati", "2027-01-05T02:30:00Z"],
  ])("sends dinner at half past four in %s", (timezone, at) => {
    const p = prefs({ timezone });
    expect(dueSends(p, new Date(at), 15)).toEqual([{ slot: "tonight_dinner", date: "2027-01-05" }]);
    expect(dueSends(p, new Date(Date.parse(at) - 60_000), 15)).toEqual([]);
    expect(dueSends(p, new Date(Date.parse(at) + 15 * 60_000), 15)).toEqual([]);
  });
  it("keeps the local time when the clocks change", () => {
    expect(dueSends(prefs(), new Date("2027-03-12T21:30:00Z"), 15)).toHaveLength(1); // still winter time
    expect(dueSends(prefs(), new Date("2027-03-15T20:30:00Z"), 15)).toHaveLength(1); // summer time
    expect(dueSends(prefs(), new Date("2027-03-15T21:30:00Z"), 15)).toHaveLength(0);
  });
  it("knows it is Sunday there, not here", () => {
    const sydney = prefs({ timezone: "Australia/Sydney" });
    expect(dueSends(sydney, new Date("2027-01-03T07:00:00Z"), 15)).toEqual([{ slot: "week_ready", date: "2027-01-03" }]);
    expect(dueSends(sydney, new Date("2027-01-04T07:00:00Z"), 15)).toEqual([]);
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
    expect(startEarlyDue(prefs({ quietEnd: "10:00" }), new Date("2027-01-05T14:02:00Z"), 15)).toBeNull();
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
