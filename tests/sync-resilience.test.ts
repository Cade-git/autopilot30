import { describe, expect, it } from "vitest";
import { reviewDaysCopy } from "@/lib/review/prompt";
import { readFileSync } from "node:fs";
import path from "node:path";
import { changesSince, dropRejectedEntry, fromEntries, markSent, merge, toEntries } from "@/lib/sync";
import { dropUnsendable, hasPendingSync, sendableChanges } from "@/lib/syncSend";
import { rebuildUpcomingPlan } from "@/lib/demoPlan";
import { formatSyncAge } from "@/lib/syncLabel";
import { emptyState } from "@/lib/state";
import { calcTargets } from "@/lib/calc";
import { generatePlan } from "@/lib/plan";
import { raiseProtein } from "@/lib/protein";
import type { AppState, UserProfile } from "@/lib/types";

const profile: UserProfile = {
  id: "user-1",
  units: "imperial",
  sex: "female",
  age: 35,
  heightCm: 165,
  startWeightKg: 80,
  goalWeightKg: 70,
  activityLevel: "light",
  dietPreference: "everything",
  mealsPerDay: 3,
  startDate: "2027-01-01",
  createdAt: "2027-01-01T00:00:00.000Z",
};

function paidState(extra: Partial<AppState> = {}): AppState {
  const targets = calcTargets(profile);
  const plan = raiseProtein(generatePlan(profile), profile, targets);
  return { ...emptyState(), access: "paid", planId: "plan-1", profile, targets, plan, cycleStartDate: profile.startDate, ...extra };
}

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
const unsureLeft = (saved: Record<string, unknown>) =>
  Object.values(saved).filter((value) => !!value && typeof value === "object" && (value as { unsure?: unknown }).unsure === true);

describe("sync resilience", () => {
  it("skips an invalid entry and still keeps the rest of the batch", () => {
    const logged: string[] = [];
    const sent = sendableChanges(
      { junk: 1, waterTargetOz: 80, foodLikes: ["Salmon"], "meal:plan-1:8:breakfast": null },
      (message) => logged.push(message),
    );
    expect(sent).toEqual({ waterTargetOz: 80, foodLikes: ["Salmon"], "meal:plan-1:8:breakfast": null });
    expect(logged).toEqual(["sync skipped invalid entry junk"]);
    expect(logged.join(" ")).not.toContain("Salmon");
  });

  it("keeps pending local food likes when a reload pull returns the last synced snapshot", () => {
    const synced = paidState({ foodLikes: [], foodDislikes: [] });
    const saved = toEntries(synced);
    const local = { ...synced, foodLikes: ["Salmon", "Pasta"], foodDislikes: ["Mushrooms"] };
    const now = toEntries(local);
    const merged = merge({ foodLikes: [], foodDislikes: [] }, saved, now, now);
    const restored = fromEntries(merged.now, local);
    expect(restored.foodLikes).toEqual(["Salmon", "Pasta"]);
    expect(restored.foodDislikes).toEqual(["Mushrooms"]);
  });

  it("clears acknowledged breakfast deletions so reloads send nothing", () => {
    const start = paidState();
    let saved = toEntries(start);
    const two = rebuildUpcomingPlan(start, "2027-01-07", { ...profile, mealsPerDay: 2 });
    if (typeof two === "string") throw new Error("unhealthy");
    const sent = toEntries(start);
    const now = toEntries(two);
    const changes = changesSince(saved, now);
    expect(changes["meal:plan-1:7:breakfast"]).toBeNull();
    saved = markSent(saved, changes);
    const merged = merge({}, saved, sent, now, changes);
    expect(unsureLeft(merged.saved)).toEqual([]);
    expect(changesSince(merged.saved, merged.now)).toEqual({});
    expect(hasPendingSync(merged.saved, fromEntries(merged.now, two))).toBe(false);
    let calls = 0;
    const reload = () => {
      const pending = changesSince(merged.saved, toEntries(fromEntries(merged.now, two)));
      if (Object.keys(pending).length) calls += 1;
    };
    reload();
    reload();
    expect(calls).toBe(0);
  });

  it("still queues a slot that was deleted and then restored before the ack", () => {
    const start = paidState();
    const saved0 = toEntries(start);
    const two = rebuildUpcomingPlan(start, "2027-01-01", { ...profile, mealsPerDay: 2 });
    if (typeof two === "string") throw new Error("unhealthy");
    const sent = toEntries(start);
    const deleted = toEntries(two);
    const changes = changesSince(saved0, deleted);
    const saved = markSent(saved0, changes);
    const restored = toEntries(start);
    const merged = merge({}, saved, sent, restored, changes);
    expect(unsureLeft(merged.saved)).toEqual([]);
    expect(merged.saved["meal:plan-1:1:breakfast"]).toBeNull();
    expect(changesSince(merged.saved, restored)["meal:plan-1:1:breakfast"]).toEqual(restored["meal:plan-1:1:breakfast"]);
  });

  it("drops a bad_entry key from the unsure queue", () => {
    const now = { waterTargetOz: 80, junk: 1 };
    const saved = markSent({ waterTargetOz: 64 }, { junk: 1, waterTargetOz: 80 });
    const next = dropRejectedEntry(saved, "junk", now);
    expect(next.junk).toBe(1);
    expect(changesSince(next, { waterTargetOz: 80, junk: 1 }).junk).toBeUndefined();
    expect(changesSince(next, { waterTargetOz: 80, junk: 2 }).junk).toBe(2);
  });

  it("forgets an entry that can never be sent, and keeps what the person logged", () => {
    const start = paidState({ waterTargetOz: 64 });
    const bad = "bogus:qa-bad-key";
    const local = { ...start, waterTargetOz: 80 };
    const now = toEntries(local);
    const saved = { ...toEntries(start), [bad]: { unsure: true }, favorites: { unsure: true } };
    const kept = dropUnsendable(saved, now);
    expect(bad in kept).toBe(false);
    expect(kept.favorites).toEqual({ unsure: true }); // went out once and may still be needed
    expect(hasPendingSync(kept, local)).toBe(true);
    expect(sendableChanges(changesSince(kept, now), () => {})).toMatchObject({ waterTargetOz: 80 });
    // Everything else arrived: nothing is waiting, whether or not the bad one is still in the marker.
    const done = { ...now, [bad]: { unsure: true } };
    expect(hasPendingSync(done, local)).toBe(false);
    expect(dropUnsendable(now, now)).toBe(now);
  });

  it("does not wait for a value the server would refuse, and leaves it on the device", () => {
    const local = paidState({ logs: { "2026-12-30": { date: "2026-12-30", stepsDone: false, weightKg: -5 } } });
    const now = toEntries(local);
    expect(now["log:2026-12-30:weightKg"]).toBe(-5);
    const { "log:2026-12-30:weightKg": _, ...rest } = now;
    expect(hasPendingSync(rest, local)).toBe(false);
    expect(dropUnsendable({ ...rest, "log:2026-12-30:weightKg": { unsure: true } }, now)).toEqual(rest);
    expect(local.logs["2026-12-30"].weightKg).toBe(-5);
  });

  it("writes food likes locally before asking /api/plan", () => {
    const store = read("lib/store.tsx");
    const start = store.indexOf("saveFoodPrefs:");
    const body = store.slice(start, store.indexOf("updatePlanSettings:", start));
    const planRun = store.slice(store.indexOf("runFoodPrefPlanRef.current = async"), store.indexOf("return useMemo"));
    expect(body.indexOf("update((cur) => ({ ...cur, foodDislikes: nextDislikes, foodLikes: nextLikes }))")).toBeGreaterThan(-1);
    expect(planRun.indexOf("update((cur) => ({ ...cur, foodDislikes: nextDislikes, foodLikes: nextLikes }))")).toBeGreaterThan(-1);
    expect(planRun.indexOf("update((cur) => ({ ...cur, foodDislikes: nextDislikes, foodLikes: nextLikes }))")).toBeLessThan(planRun.indexOf("fetchPlan("));
    const local = paidState({ foodLikes: ["Salmon"] });
    expect(local.foodLikes).toEqual(["Salmon"]);
  });
});

describe("review prompt day copy", () => {
  it("pluralizes 0, 1, and N days", () => {
    expect(reviewDaysCopy(0)).toBe("You're just getting started. A quick rating helps us make your plan better.");
    expect(reviewDaysCopy(1)).toBe("You're 1 day in. A quick rating helps us make your plan better.");
    expect(reviewDaysCopy(4)).toBe("You're 4 days in. A quick rating helps us make your plan better.");
  });
});

describe("settings sync label", () => {
  it("uses a short relative format", () => {
    const now = Date.parse("2027-01-07T12:00:00.000Z");
    expect(formatSyncAge("2027-01-07T11:59:30.000Z", now)).toBe("Just now");
    expect(formatSyncAge("2027-01-07T11:55:00.000Z", now)).toBe("5 min ago");
  });
});
