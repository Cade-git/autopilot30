import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CALORIE_FLOOR, calcTargets, KCAL_PER_KG } from "@/lib/calc";
import { WhyThisNumber } from "@/components/ui/WhyThisNumber";
import { whyThisTarget } from "@/lib/calorieWhy";
import type { ActivityLevel, Pace, Sex } from "@/lib/types";

const person = (over: object = {}) => ({
  sex: "female" as Sex, age: 55, heightCm: 163, startWeightKg: 82, goalWeightKg: 70, activityLevel: "light" as ActivityLevel, units: "imperial" as const, ...over,
});
const everyone = function* () {
  for (const sex of ["female", "male"] as const)
    for (const age of [18, 35, 55, 75])
      for (const heightCm of [150, 165, 185])
        for (const startWeightKg of [45, 60, 80, 110, 160])
          for (const activityLevel of ["sedentary", "light", "moderate", "very"] as const)
            for (const pace of [undefined, "gentle", "steady", "faster"] as (Pace | undefined)[])
              yield person({ sex, age, heightCm, startWeightKg, goalWeightKg: startWeightKg - 5, activityLevel, pace });
};
/** The rule before this change: 450 or 500 a day, 300 gentle, 600 faster, whatever the person's size. */
const before = (p: ReturnType<typeof person> & { pace?: Pace }) => {
  const { tdee } = calcTargets(p);
  const cut = p.pace === "gentle" ? 300 : p.pace === "faster" ? 600 : p.activityLevel === "moderate" || p.activityLevel === "very" ? 500 : 450;
  return Math.max(tdee - cut, CALORIE_FLOOR[p.sex]);
};

describe("the daily calorie target", () => {
  it("is a moderate cut for everyone: near 500, at most a fifth, at most 1% of body weight a week, never under the floor", () => {
    for (const p of everyone()) {
      const t = calcTargets(p);
      const cut = t.tdee - t.calorieTarget;
      expect(cut).toBeLessThanOrEqual(556);
      expect(cut).toBeLessThanOrEqual(t.tdee * 0.2 + 6);
      expect((cut * 7) / KCAL_PER_KG).toBeLessThanOrEqual(p.startWeightKg * 0.01 + 0.01);
      expect(t.calorieTarget).toBeGreaterThanOrEqual(p.sex === "female" ? 1200 : 1500);
      expect(t.calorieTarget).toBeGreaterThanOrEqual(CALORIE_FLOOR[p.sex]);
    }
  });

  it("is never lower than it was before", () => {
    for (const p of everyone()) expect(calcTargets(p).calorieTarget).toBeGreaterThanOrEqual(before(p) - 6);
  });

  it("goes up most for smaller people", () => {
    const small = person({ startWeightKg: 68, goalWeightKg: 60, activityLevel: "light" });
    expect([Math.round(before(small)), calcTargets(small).calorieTarget]).toEqual([1350, 1390]);
    const large = person({ sex: "male", startWeightKg: 120, goalWeightKg: 95, heightCm: 185, activityLevel: "moderate" });
    expect(calcTargets(large).tdee - calcTargets(large).calorieTarget).toBeCloseTo(500, -1);
  });

  it("holds steady for somebody at their goal", () => {
    const t = calcTargets(person({ goalWeightKg: 82 }));
    expect(Math.abs(t.tdee - t.calorieTarget)).toBeLessThanOrEqual(5);
  });
});

describe("why this number", () => {
  const why = (over: object = {}) => { const p = person(over); return whyThisTarget(calcTargets(p), p); };
  it("says what the body uses, how far below the target is, and the pace on paper", () => {
    expect(why()).toMatch(/uses about [\d,]+ kcal a day.*about \d{3} below that, a moderate cut.*around 0\.\d lb a week\. Real weeks vary\.$/);
    expect(why({ units: "metric" })).toMatch(/0\.\d kg a week/);
  });
  it("explains the floor, a steady target and a raised one", () => {
    expect(why({ startWeightKg: 55, goalWeightKg: 51, activityLevel: "sedentary" })).toContain("1,350, the lowest we set for women");
    expect(why({ goalWeightKg: 82 })).toContain("hold your weight steady");
    expect(whyThisTarget({ tdee: 1800, calorieTarget: 1900 }, person())).toContain("Your target is about 100 above that.");
    // Holding a low weight: the floor can sit well above what the body uses, and the text says by how much.
    expect(whyThisTarget({ tdee: 1050, calorieTarget: 1350 }, person({ startWeightKg: 45, goalWeightKg: 45 }))).toContain("Your target is about 300 above that.");
  });
  it("says where the number comes from, and that it is not medical advice", () => {
    const p = person();
    const html = renderToStaticMarkup(createElement(WhyThisNumber, { targets: calcTargets(p), profile: p }));
    expect(html).toContain("Estimated with the Mifflin-St Jeor formula, your activity level, and safe calorie floors. This is an estimate, not medical advice.");
  });
  it("follows an approved check-in", () => {
    const p = person();
    const t = calcTargets(p);
    expect(whyThisTarget({ tdee: 2100, calorieTarget: 1600 }, p)).toContain("about 500 below");
    expect(whyThisTarget(t, p)).not.toContain("about 500 below");
  });
});
