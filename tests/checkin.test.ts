import { describe, expect, it } from "vitest";
import { decide, getCheckIn, targetsOn } from "@/lib/checkin";
import { addDays } from "@/lib/dates";
import { createDemoState, createStalledDemoState } from "@/lib/demoSeed";
import type { AppState, Targets, UserProfile } from "@/lib/types";
import { lbToKg } from "@/lib/units";

const TODAY = "2027-01-20";
type Ready = AppState & { profile: UserProfile; targets: Targets };
const stalled = () => createStalledDemoState(TODAY) as Ready;

/** Same user, with each day's weight (lb) set by day index. */
function withWeights(lb: (i: number) => number | undefined): Ready {
  const s = stalled();
  Object.values(s.logs).forEach((l, i) => {
    const v = lb(i);
    l.weightKg = v === undefined ? undefined : lbToKg(v);
  });
  return s;
}

describe("plan check-in", () => {
  it("proposes 100 fewer calories when the plan was followed and weight is flat", () => {
    const c = getCheckIn(stalled(), TODAY)!;
    expect(c.kind).toBe("lower_calories");
    expect(c.current.calorieTarget).toBe(1660);
    expect(c.proposed).toEqual({ calorieTarget: 1560, stepTarget: 8000 });
  });

  it("says nothing while weight is coming down steadily", () => {
    expect(getCheckIn(withWeights((i) => 180 - i * 0.15), TODAY)).toBeNull();
  });

  it("adds food back when weight drops faster than 1% a week", () => {
    const c = getCheckIn(withWeights((i) => 180 - i * 0.4), TODAY)!;
    expect(c.kind).toBe("raise_calories");
    expect(c.proposed.calorieTarget).toBe(1760);
  });

  it("never cuts food when meals or steps were missed", () => {
    const meals = stalled();
    meals.plan.forEach((d) => d.meals.forEach((m, i) => { if (i < 1) m.eaten = false; }));
    const steps = stalled();
    Object.values(steps.logs).forEach((l, i) => { l.stepsDone = i % 2 === 0; });
    for (const s of [meals, steps]) {
      const c = getCheckIn(s, TODAY)!;
      expect(c.kind).toBe("stay_course");
      expect(c.proposed).toEqual(c.current);
    }
  });

  it("never goes below the calorie floor: steps next, then stops", () => {
    for (const [sex, calorieTarget] of [["female", 1440], ["male", 1690]] as const) {
      const s = stalled();
      s.profile.sex = sex;
      s.targets.calorieTarget = calorieTarget;
      const c = getCheckIn(s, TODAY)!;
      expect(c.kind).toBe("add_steps");
      expect(c.proposed).toEqual({ calorieTarget, stepTarget: 9500 });
      s.targets.stepTarget = 12000;
      expect(getCheckIn(s, TODAY)!.kind).toBe("at_limit");
    }
  });

  it("needs two weeks and at least four weigh-ins in each", () => {
    expect(getCheckIn(createDemoState(TODAY) as Ready, TODAY)).toBeNull();
    expect(getCheckIn(withWeights((i) => (i % 3 === 0 ? 178 : undefined)), TODAY)).toBeNull();
  });

  it("stops the deficit at the goal, and leaves people alone who are not trying to lose", () => {
    const atGoal = stalled();
    atGoal.profile.startWeightKg = lbToKg(184);
    atGoal.profile.goalWeightKg = lbToKg(180);
    const gaining = stalled();
    gaining.profile.goalWeightKg = gaining.profile.startWeightKg + 5;
    const c = getCheckIn(atGoal, TODAY)!;
    expect(c.kind).toBe("reached_goal");
    expect(Math.abs(c.proposed.calorieTarget - atGoal.targets.tdee)).toBeLessThanOrEqual(30);
    atGoal.targets.calorieTarget = c.proposed.calorieTarget;
    expect(getCheckIn(atGoal, TODAY)).toBeNull();
    expect(getCheckIn(gaining, TODAY)).toBeNull();
  });

  it("does not propose anything on the last day", () => {
    const s = stalled();
    expect(getCheckIn(s, addDays(s.profile.startDate, 29))).toBeNull();
  });

  it("applies an approved change from tomorrow and then waits two weeks", () => {
    const s = stalled();
    s.adjustments = [decide(getCheckIn(s, TODAY)!, true, TODAY)];
    expect(targetsOn(s, TODAY).calorieTarget).toBe(1660);
    expect(targetsOn(s, addDays(TODAY, 1)).calorieTarget).toBe(1560);
    expect(getCheckIn(s, TODAY)).toBeNull();
    expect(getCheckIn(s, addDays(TODAY, 1))).toBeNull();
  });

  it("changes nothing on “not now” and asks again after a week", () => {
    const s = stalled();
    s.adjustments = [decide(getCheckIn(s, TODAY)!, false, TODAY)];
    expect(targetsOn(s, addDays(TODAY, 5)).calorieTarget).toBe(1660);
    expect(getCheckIn(s, TODAY)).toBeNull();
    const later = addDays(TODAY, 7);
    for (let i = 0; i < 7; i++) {
      const date = addDays(TODAY, i);
      s.logs[date] = { date, stepsDone: true, weightKg: lbToKg(178.2) };
      s.plan.find((d) => d.date === date)!.meals.forEach((m) => { m.eaten = true; });
    }
    expect(getCheckIn(s, later)?.kind).toBe("lower_calories");
  });
});
