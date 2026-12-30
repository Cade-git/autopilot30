import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  alreadySent,
  duePushSlots,
  inTimeWindow,
  localClock,
  normalizePushPreferences,
  sendKey,
} from "@/lib/logic/pushSchedule";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

describe("notification time windows", () => {
  it("matches a 15-minute window and ignores times outside it", () => {
    expect(inTimeWindow("07:30", "07:30")).toBe(true);
    expect(inTimeWindow("07:44", "07:30")).toBe(true);
    expect(inTimeWindow("07:45", "07:30")).toBe(false);
    expect(inTimeWindow("07:29", "07:30")).toBe(false);
  });

  it("returns due slots for local time, including the week on Sundays", () => {
    const prefs = normalizePushPreferences({ timezone: "UTC", tonightDinner: false, weekReady: true, morningSummary: true, mealReminders: true });
    expect(duePushSlots(prefs, { date: "2027-01-03", time: "07:30", weekday: "Sun" })).toContain("morning_summary");
    expect(duePushSlots(prefs, { date: "2027-01-04", time: "12:30", weekday: "Mon" })).toEqual([]); // the morning was today's one
    expect(duePushSlots(prefs, { date: "2027-01-03", time: "18:05", weekday: "Sun" })).toContain("week_ready");
    expect(duePushSlots(prefs, { date: "2027-01-04", time: "18:05", weekday: "Mon" })).not.toContain("week_ready");
    expect(duePushSlots({ ...prefs, enabled: false }, { date: "2027-01-03", time: "07:30", weekday: "Sun" })).toEqual([]);
  });

  it("deduplicates sends by user, slot, and local date", () => {
    const sent = new Set([sendKey("user-1", "lunch", "2027-01-03")]);
    expect(alreadySent(sent, "user-1", "lunch", "2027-01-03")).toBe(true);
    expect(alreadySent(sent, "user-1", "dinner", "2027-01-03")).toBe(false);
    expect(alreadySent(sent, "user-1", "lunch", "2027-01-04")).toBe(false);
  });

  it("reads a local clock in the stored timezone", () => {
    const clock = localClock(new Date("2027-01-03T15:30:00.000Z"), "UTC");
    expect(clock.date).toBe("2027-01-03");
    expect(clock.time).toBe("15:30");
  });
});

describe("push plumbing", () => {
  it("keeps standalone display and always shows a notification from the service worker", () => {
    expect(JSON.parse(read("public/manifest.json")).display).toBe("standalone");
    const sw = read("public/sw.js");
    expect(sw).toContain('self.addEventListener("push"');
    expect(sw).toContain("showNotification");
    expect(sw).toContain('self.addEventListener("notificationclick"');
    expect(sw).toContain("/icons/icon-192.png");
    expect(read("vercel.json")).toContain("0 13 * * *");
    expect(read("vercel.json")).not.toMatch(/\*\/15/);
  });

  it("keeps Settings push off until a subscription exists and skips unsigned preference fetches", () => {
    const ui = read("components/settings/PushNotifications.tsx");
    expect(ui).toContain("enabled: false");
    expect(ui).toContain("if (localOnly) return");
    expect(ui).toContain("checked={subscribed && prefs.enabled}");
    expect(read("lib/store.tsx")).toContain("filming.current || isFilming(s)");
  });
});
