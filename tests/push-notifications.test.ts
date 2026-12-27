import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  dueSends,
  duePushSlots,
  localClock,
  normalizePushPreferences,
} from "@/lib/logic/pushSchedule";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

describe("notification time windows", () => {
  it("matches a 15-minute window and ignores times outside it", () => {
    const prefs = normalizePushPreferences({});
    const at = (time: string) => duePushSlots(prefs, { date: "2027-01-04", time, weekday: "Mon" }).includes("morning_summary");
    expect([at("07:29"), at("07:30"), at("07:44"), at("07:45")]).toEqual([false, true, true, false]);
  });

  it("returns due slots for local time, including Sunday groceries", () => {
    const prefs = normalizePushPreferences({ timezone: "UTC" });
    expect(duePushSlots(prefs, { date: "2027-01-03", time: "07:30", weekday: "Sun" })).toContain("morning_summary");
    expect(duePushSlots(prefs, { date: "2027-01-03", time: "08:00", weekday: "Sun" })).toContain("breakfast");
    expect(duePushSlots(prefs, { date: "2027-01-03", time: "10:05", weekday: "Sun" })).toContain("weekly_grocery");
    expect(duePushSlots(prefs, { date: "2027-01-04", time: "10:05", weekday: "Mon" })).not.toContain("weekly_grocery");
    expect(duePushSlots({ ...prefs, enabled: false }, { date: "2027-01-03", time: "07:30", weekday: "Sun" })).toEqual([]);
  });

  it("catches every reminder exactly once a day, however late an hourly job starts within its hour", () => {
    for (const timezone of ["UTC", "America/New_York", "Asia/Kolkata", "Pacific/Kiritimati"]) {
      const prefs = normalizePushPreferences({ timezone, eveningTime: "23:45", hydrationNudge: true });
      const sent = new Map<string, number>();
      for (let hour = 0; hour < 24 * 9; hour++) {
        const minute = [0, 59, 13, 59, 0][hour % 5];
        const now = new Date(Date.UTC(2027, 0, 1, hour, minute));
        for (const d of dueSends(prefs, now, 120)) sent.set(`${d.slot} ${d.date}`, 1);
      }
      // Whole days only: the first and last are cut by the timezone.
      for (let day = 3; day <= 8; day++) {
        const date = `2027-01-0${day}`;
        const slots = [...sent.keys()].filter((k) => k.endsWith(date)).map((k) => k.split(" ")[0]).sort();
        const sunday = date === "2027-01-03" ? ["weekly_grocery"] : [];
        expect(slots, `${timezone} ${date}`).toEqual(["afternoon_checkin", "breakfast", "dinner", "evening_nudge", "hydration_nudge", "lunch", "morning_summary", ...sunday].sort());
      }
    }
  });

  it("books a reminder from just before midnight to the day it was for", () => {
    const prefs = normalizePushPreferences({ timezone: "America/New_York", eveningTime: "23:30" });
    expect(dueSends(prefs, new Date("2027-01-05T05:20:00Z"), 120)).toEqual([{ slot: "evening_nudge", date: "2027-01-04" }]);
    const groceries = normalizePushPreferences({ weeklyGroceryTime: "23:30", eveningNudge: false });
    expect(dueSends(groceries, new Date("2027-01-04T00:10:00Z"), 120)).toEqual([{ slot: "weekly_grocery", date: "2027-01-03" }]);
  });

  it("follows daylight saving time", () => {
    const prefs = normalizePushPreferences({ timezone: "America/New_York" });
    const summaryAt = (iso: string) => dueSends(prefs, new Date(iso), 15).some((d) => d.slot === "morning_summary");
    expect([summaryAt("2027-03-13T12:30:00Z"), summaryAt("2027-03-15T11:30:00Z"), summaryAt("2027-03-15T12:30:00Z")]).toEqual([true, true, false]);
  });

  it("reads a timezone it doesn't know as UTC instead of failing", () => {
    expect(normalizePushPreferences({ timezone: "Mars/Base" }).timezone).toBe("UTC");
    expect(localClock(new Date("2027-01-03T15:30:00Z"), "Mars/Base").time).toBe("15:30");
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
    // Vercel's free plan refuses to deploy a job that runs more than once a day, so there is one per hour.
    const { crons } = JSON.parse(read("vercel.json")) as { crons: { path: string; schedule: string }[] };
    expect(crons).toEqual(Array.from({ length: 24 }, (_, h) => ({ path: "/api/cron/notifications", schedule: `0 ${h} * * *` })));
  });

  it("keeps Settings push off until a subscription exists and leaves saving reminders to the account sync", () => {
    const ui = read("components/settings/PushNotifications.tsx");
    expect(ui).toContain("enabled: false");
    expect(ui).not.toContain("fetch(\"/api/push/preferences\"");
    expect(ui).toContain("app.updateReminders(saved)");
    expect(ui).toContain("checked={subscribed && prefs.enabled}");
    expect(read("lib/store.tsx")).toContain("filming.current || isFilming(s)");
  });
});
