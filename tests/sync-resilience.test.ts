import { describe, expect, it } from "vitest";
import { reviewDaysCopy } from "@/lib/review/prompt";
import { fromEntries, merge, toEntries } from "@/lib/sync";
import { sendableChanges } from "@/lib/syncSend";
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
  dietPreference: "standard",
  mealsPerDay: 3,
  startDate: "2027-01-01",
  createdAt: "2027-01-01T00:00:00.000Z",
};

function paidState(extra: Partial<AppState> = {}): AppState {
  const targets = calcTargets(profile);
  const plan = raiseProtein(generatePlan(profile), profile, targets);
  return { ...emptyState(), access: "paid", planId: "plan-1", profile, targets, plan, cycleStartDate: profile.startDate, ...extra };
}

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
