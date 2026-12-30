import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { displayedWeeklyPace } from "@/lib/calorieWhy";
import { dropFraction, thirtyDayEstimate } from "@/lib/ui/planCurve";
import { formatWeight, lbToKg } from "@/lib/units";

const read = (path: string) => readFileSync(path, "utf8");

describe("projected curve geometry", () => {
  it("drops only as far as 30 days of the displayed pace, and never past the goal", () => {
    const start = 180;
    const goal = 160;
    const pace = 0.8;
    const fraction = dropFraction(start, goal, pace);
    expect(fraction).toBe(Math.min(1, (pace * 30) / 7 / (start - goal)));
    expect(thirtyDayEstimate(start, goal, pace)).toBeCloseTo(start - (pace * 30) / 7, 5);
    expect(thirtyDayEstimate(start, goal, pace)).toBeGreaterThan(goal);
    expect(thirtyDayEstimate(180, 179, 0.8)).toBe(179);
  });

  it("labels the 30-day estimate and draws no date", () => {
    const curve = read("components/onboarding/ProjectedCurve.tsx");
    const startKg = lbToKg(180);
    const estimateKg = lbToKg(thirtyDayEstimate(180, 160, 0.8));
    expect(curve).toContain("Your first 30 days");
    expect(curve).toContain("(estimate)");
    expect(curve).toContain("Goal {formatWeight(goalKg, units)}");
    expect(`${formatWeight(startKg, "imperial")} → ~${formatWeight(estimateKg, "imperial")} (estimate)`).toBe(
      "180.0 lb → ~176.6 lb (estimate)",
    );
    expect(curve).toContain("Illustration of your goal, not a prediction. Results vary.");
    expect(curve).toContain("text-[12px]");
    expect(curve).not.toMatch(/Day 30|by [A-Z][a-z]+ \d|\bToday\b|January|February|March|April|May|June|July|August|September|October|November|December/);
  });

  it("uses the same displayed weekly pace as Why this number?", () => {
    const pace = displayedWeeklyPace({ tdee: 2200, calorieTarget: 1800 }, "imperial");
    const why = read("lib/calorieWhy.ts");
    expect(why).toContain("displayedWeeklyPace(targets, profile.units)");
    expect(read("components/onboarding/ProjectedCurve.tsx")).toContain("displayedWeeklyPace(targets, units)");
    expect(pace).toBe(Number((((2200 - 1800) * 7) / 7700 / 0.45359237).toFixed(1)));
  });
});
