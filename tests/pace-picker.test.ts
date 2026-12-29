import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PacePicker } from "@/components/plan/PacePicker";
import { calcTargets, effectivePace, FASTEST_SAFE_PACE, fasterPaceAvailable } from "@/lib/calc";
import { inToCm, lbToKg } from "@/lib/units";
import type { ActivityLevel, Pace, Sex } from "@/lib/types";

const equalCase = {
  sex: "female" as Sex,
  age: 45,
  heightCm: inToCm(5 * 12 + 5),
  startWeightKg: lbToKg(180),
  goalWeightKg: lbToKg(160),
  activityLevel: "light" as ActivityLevel,
};

const differentCase = {
  sex: "female" as Sex,
  age: 25,
  heightCm: 175,
  startWeightKg: 95,
  goalWeightKg: 80,
  activityLevel: "light" as ActivityLevel,
};

const html = (value: Pace, body: typeof equalCase) =>
  renderToStaticMarkup(createElement(PacePicker, { value, onChange: () => {}, body }));

describe("pace picker", () => {
  it("hides a second Faster number when the safety caps make Faster equal Steady", () => {
    expect(calcTargets({ ...equalCase, pace: "steady" }).calorieTarget).toBe(1610);
    expect(calcTargets({ ...equalCase, pace: "faster" }).calorieTarget).toBe(1610);
    expect(fasterPaceAvailable(equalCase)).toBe(false);
    expect(effectivePace({ ...equalCase, pace: "faster" })).toBe("steady");
    const markup = html("faster", equalCase);
    expect(markup).toContain("You&#x27;re already at the fastest safe pace for your body.");
    expect(markup).toContain('disabled=""');
    expect(markup).toContain("Faster");
    expect(markup).toMatch(/aria-checked="true"[^>]*>Steady|Steady<\/button>/);
    expect(markup).not.toMatch(/aria-checked="true"[^>]*>Faster/);
  });

  it("keeps Faster selectable when it still changes the calorie target", () => {
    const steady = calcTargets({ ...differentCase, pace: "steady" }).calorieTarget;
    const faster = calcTargets({ ...differentCase, pace: "faster" }).calorieTarget;
    expect(faster).not.toBe(steady);
    expect(fasterPaceAvailable(differentCase)).toBe(true);
    expect(effectivePace({ ...differentCase, pace: "faster" })).toBe("faster");
    const markup = html("faster", differentCase);
    expect(markup).not.toContain(FASTEST_SAFE_PACE);
    expect(markup).not.toContain('disabled=""');
    expect(markup).toMatch(/aria-checked="true"[^>]*>Faster|Faster<\/button>/);
  });
});
