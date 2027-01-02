import { describe, expect, it } from "vitest";
import { planPaceStatus } from "@/components/progress/pace";
import { kgToLb } from "@/lib/units";
import { isDemo, isFilming } from "@/lib/demo";
import { createDemoState, createFilmingState } from "@/lib/demoSeed";
import { filmingQueryOpen } from "@/lib/filming";
import { currentDayNumber } from "@/lib/plan";
import { adherence, dayChecklist, missedDays, streak } from "@/lib/progress";
import { isAppState } from "@/lib/storage/validate";

const TODAY = "2027-01-12";

describe("filming mode seed", () => {
  const filming = createFilmingState(TODAY);
  const todayLog = filming.logs[TODAY];
  const todayPlan = filming.plan[11];

  it("is a local Day 12 sample, not the public demo user", () => {
    expect(isAppState(filming)).toBe(true);
    expect(isFilming(filming)).toBe(true);
    expect(isDemo(filming)).toBe(false);
    expect(filming.access).toBe("paid");
    expect(currentDayNumber(filming.profile!.startDate, TODAY)).toBe(12);
    expect(filming.profile!.mealsPerDay).toBe(3);
    expect(todayPlan.meals).toHaveLength(4);
    expect(createDemoState(TODAY).profile!.id).toBe("demo");
    expect(filming.favoriteMealIds).toEqual(["m01", "m07", "m21"]);
  });

  it("leaves dinner open after 3 of 4 meals, with camera-ready extras", () => {
    expect(todayPlan.meals.filter((m) => m.eaten).map((m) => m.slot)).toEqual(["breakfast", "lunch", "snack"]);
    expect(todayPlan.meals.find((m) => m.slot === "dinner")?.eaten).toBe(false);
    expect(todayLog.steps).toBe(8400);
    expect(todayLog.stepsDone).toBe(true);
    expect(filming.targets!.stepTarget).toBe(8000);
    expect(todayLog.water).toBe(3);
    expect(todayLog.workout).toBe(false);
    expect(todayLog.weightKg).toBeDefined();
    expect(dayChecklist(todayPlan, todayLog)).toMatchObject({ mealsEaten: 3, mealsDone: false, doneCount: 1, complete: false });
  });

  it("keeps Days 1–11 complete so streak, adherence, and On pace stay consistent", () => {
    expect(filming.plan.slice(0, 11).every((d) => dayChecklist(d, filming.logs[d.date]).complete)).toBe(true);
    expect(missedDays(filming.plan, filming.logs, TODAY)).toEqual([]);
    expect(streak(filming.plan, filming.logs, TODAY)).toBe(11);
    expect(adherence(filming.plan, filming.logs, TODAY)).toBeGreaterThanOrEqual(90);
    expect(planPaceStatus(filming.plan, filming.logs, TODAY)).toBe("On pace");
  });

  it("shows about 6.4 lb down from Day 1 to Day 12", () => {
    const start = filming.logs[filming.profile!.startDate].weightKg!;
    const latest = todayLog.weightKg!;
    expect(kgToLb(start) - kgToLb(latest)).toBeCloseTo(6.4, 5);
    expect(Object.values(filming.logs).filter((l) => l.weightKg !== undefined)).toHaveLength(12);
  });
});

describe("filming query", () => {
  it("opens only for film=1", () => {
    expect(filmingQueryOpen("?film=1")).toBe(true);
    expect(filmingQueryOpen("film=1")).toBe(true);
    expect(filmingQueryOpen("?film=0")).toBe(false);
    expect(filmingQueryOpen("?demo=1")).toBe(false);
    expect(filmingQueryOpen("")).toBe(false);
    expect(filmingQueryOpen("?foo=1")).toBe(false);
  });
});
