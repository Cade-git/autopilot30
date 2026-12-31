import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ProjectedCurve } from "@/components/onboarding/ProjectedCurve";
import { displayedWeeklyPace, whyThisTarget } from "@/lib/calorieWhy";
import {
  CURVE_CAPTION,
  curveGoalLabel,
  curveHeaderRight,
  curveIsMaintain,
  dropFraction,
  formatCurveWeight,
  thirtyDayEstimate,
} from "@/lib/ui/planCurve";
import { lbToKg } from "@/lib/units";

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

  it("rounds curve labels to whole units and keeps a decimal goal", () => {
    const estimate = thirtyDayEstimate(180, 160, 0.8);
    expect(Math.round(estimate)).toBe(177);
    expect(curveHeaderRight(lbToKg(180), lbToKg(estimate), "imperial", false)).toBe("180 lb → ~177 lb (estimate)");
    expect(curveHeaderRight(80, 78.4, "metric", false)).toBe("80 kg → ~78 kg (estimate)");
    expect(curveGoalLabel(lbToKg(160), "imperial")).toBe("Goal 160 lb");
    expect(curveGoalLabel(lbToKg(160.5), "imperial")).toBe("Goal 160.5 lb");
    expect(formatCurveWeight(lbToKg(160.5), "imperial", true)).toBe("160.5 lb");
  });

  it("raises the line toward a gain goal and caps it there", () => {
    const estimate = thirtyDayEstimate(140, 160, -0.7);
    expect(estimate).toBeGreaterThan(140);
    expect(estimate).toBeLessThanOrEqual(160);
    expect(estimate).toBeCloseTo(140 + 0.7 * 30 / 7, 5);
    expect(thirtyDayEstimate(140, 142, -0.7)).toBe(142);
    expect(curveHeaderRight(lbToKg(140), lbToKg(estimate), "imperial", false)).toBe("140 lb → ~143 lb (estimate)");
    const curve = read("components/onboarding/ProjectedCurve.tsx");
    expect(curve).toContain("startY + fraction * (goalY - startY)");
    expect(curve).toContain("gaining ? START_Y : FLAT_Y");
  });

  it("shows a flat maintain state without a goal line or estimate arrow", () => {
    expect(curveIsMaintain(180, 180, 0.8)).toBe(true);
    expect(curveIsMaintain(180, 160, 0)).toBe(true);
    expect(curveIsMaintain(180, 160, 0.8)).toBe(false);
    expect(curveHeaderRight(lbToKg(180), lbToKg(180), "imperial", true)).toBe("Stay around 180 lb");
    expect(read("components/onboarding/ProjectedCurve.tsx")).toContain("!maintain &&");
  });

  it("uses Legal's caption and draws no date", () => {
    const curve = read("components/onboarding/ProjectedCurve.tsx");
    expect(CURVE_CAPTION).toBe("Estimate based on your plan's pace, not a promise. Results vary.");
    expect(curve).toContain("CURVE_CAPTION");
    // The caption is on the card in full, once, as words on the page.
    const card = renderToStaticMarkup(createElement(ProjectedCurve, { startKg: lbToKg(180), goalKg: lbToKg(160), units: "imperial", targets: { tdee: 2200, calorieTarget: 1800 } }));
    const text = card.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'");
    expect(text.split(CURVE_CAPTION).length - 1).toBe(1);
    expect(text).toMatch(/180 lb → ~\d+ lb \(estimate\)/);
    expect(curve).not.toContain("Illustration of your goal, not a prediction.");
    expect(curve).not.toMatch(/Day 30|by [A-Z][a-z]+ \d|\bToday\b|January|February|March|April|May|June|July|August|September|October|November|December/);
  });

  it("uses the same displayed weekly pace as Why this number?", () => {
    const pace = displayedWeeklyPace({ tdee: 2200, calorieTarget: 1800 }, "imperial");
    const why = whyThisTarget({ tdee: 2200, calorieTarget: 1800 }, { sex: "male", startWeightKg: lbToKg(180), goalWeightKg: lbToKg(160), units: "imperial" });
    expect(why).toContain(`around ${pace.toFixed(1)} lb a week`);
    expect(read("components/onboarding/ProjectedCurve.tsx")).toContain("displayedWeeklyPace(targets, units)");
    expect(pace).toBe(Number((((2200 - 1800) * 7) / 7700 / 0.45359237).toFixed(1)));
  });
});
