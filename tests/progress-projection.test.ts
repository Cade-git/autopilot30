import { describe, expect, it } from "vitest";
import { calcTargets } from "@/lib/calc";
import { addDays, daysBetween } from "@/lib/dates";
import { createDemoState, createFilmingState } from "@/lib/demoSeed";
import { generatePlan } from "@/lib/plan";
import { paceBadge, projectGoal, weeklyConsistency, weightTrend } from "@/lib/progress";
import { needsSampleTrend, withSampleTrend } from "@/lib/sampleTrend";
import { emptyState } from "@/lib/state";
import { dateTicks, niceTicks, trendData } from "@/lib/trendChart";
import type { AppState, DailyLog, Targets, UserProfile } from "@/lib/types";

const START = "2027-01-01";
type Ready = AppState & { profile: UserProfile; targets: Targets };

function person(change: Partial<UserProfile> = {}): Ready {
  const profile = {
    id: "p", sex: "female", age: 38, heightCm: 168, startWeightKg: 84, goalWeightKg: 72, activityLevel: "light", dietPreference: "standard",
    mealsPerDay: 3, units: "imperial", startDate: START, createdAt: `${START}T00:00:00.000Z`, ...change,
  } as UserProfile;
  return { ...emptyState(), profile, targets: calcTargets(profile), plan: generatePlan({ dietPreference: "standard", mealsPerDay: 3, startDate: START }) };
}

/** `days` full days before today; `kg` gives the weight on each. */
function lived(days: number, kg: (i: number) => number | undefined, done = true, change: Partial<UserProfile> = {}) {
  const s = person(change);
  const logs: Record<string, DailyLog> = {};
  for (let i = 0; i < days; i++) {
    const date = addDays(START, i);
    const weightKg = kg(i);
    logs[date] = { date, stepsDone: done, water: done ? 4 : 0, ...(weightKg !== undefined && { weightKg }) };
  }
  const today = addDays(START, days);
  const plan = s.plan.map((d) => (d.date < today ? { ...d, meals: d.meals.map((m) => ({ ...m, eaten: done })) } : d));
  return { s: { ...s, logs, plan }, today };
}
const dated = (s: Ready, today: string) => {
  const p = projectGoal(s, today);
  if (p.kind !== "date") throw new Error(p.kind);
  return p;
};

describe("goal date", () => {
  it("starts from the plan's own pace on day one", () => {
    const s = person();
    const p = dated(s, START);
    expect(p.basis).toBe("plan");
    const daily = Math.min((s.targets.tdee - s.targets.calorieTarget) / 7700, 0.84 / 7);
    expect(daysBetween(START, p.date)).toBe(Math.ceil(12 / daily));
    expect(p.earliest < p.date && p.date < p.latest).toBe(true);
  });
  it("moves out when meals are skipped", () => {
    const full = lived(5, () => undefined);
    const half = { ...full.s, plan: full.s.plan.map((d) => ({ ...d, meals: d.meals.map((m, i) => ({ ...m, eaten: m.eaten && i === 0 })) })) };
    expect(dated(half, full.today).date > dated(full.s, full.today).date).toBe(true);
  });
  it("follows the scale once there are three weeks of weigh-ins", () => {
    const { s, today } = lived(22, (i) => 84 - i * 0.08);
    const p = dated(s, today);
    expect(p.basis).toBe("scale");
    expect(p.weeklyLossKg).toBeCloseTo(0.56, 5);
    expect(daysBetween(today, p.date)).toBe(Math.ceil((p.currentKg - 72) / 0.08));
  });
  it("never promises more than 1% of body weight a week", () => {
    const { s, today } = lived(22, (i) => 84 - i * 0.3);
    const p = dated(s, today);
    expect(p.weeklyLossKg).toBeCloseTo(p.currentKg * 0.01, 6);
  });
  it("gives no date when there is no honest one", () => {
    const flat = lived(25, () => 84);
    expect(projectGoal(flat.s, flat.today).kind).toBe("no_date");
    const up = lived(25, (i) => 84 + i * 0.05);
    expect(projectGoal(up.s, up.today).kind).toBe("no_date");
    const slow = lived(25, (i) => 84 - i * 0.01, true, { goalWeightKg: 60 });
    expect(projectGoal(slow.s, slow.today).kind).toBe("no_date");
    expect(projectGoal(person({ goalWeightKg: 84 }), START).kind).toBe("maintaining");
    const there = lived(10, () => 71.9);
    expect(projectGoal(there.s, there.today).kind).toBe("reached");
    expect(paceBadge(there.s, there.today).label).toBe("Goal reached");
  });
  it("needs four weigh-ins over a week before it trusts the scale, and ignores the future", () => {
    const three = lived(20, (i) => (i % 7 === 0 ? 84 : undefined));
    expect(weightTrend(three.s.logs, three.today)).toBeNull();
    const short = lived(6, (i) => 84 - i);
    expect(weightTrend(short.s.logs, short.today)).toBeNull();
    const ok = lived(20, (i) => 84 - i * 0.1);
    const later = { ...ok.s.logs, "2027-03-01": { date: "2027-03-01", stepsDone: false, weightKg: 40 } };
    expect(weightTrend(later, ok.today)).toEqual(weightTrend(ok.s.logs, ok.today));
  });
});

describe("weekly consistency", () => {
  it("scores meals, steps and water over seven days", () => {
    const { s, today } = lived(10, () => undefined);
    expect(weeklyConsistency(s.plan, s.logs, today)).toEqual({ score: 100, meals: 100, steps: 100, water: 100 });
    const logs = { ...s.logs };
    for (let i = 1; i <= 3; i++) logs[addDays(today, -i)] = { ...logs[addDays(today, -i)], stepsDone: false };
    expect(weeklyConsistency(s.plan, logs, today)).toEqual({ score: 83, meals: 100, steps: 50, water: 100 });
  });
  it("does not hold an open day, a fresh start or unused water against anyone", () => {
    const { s, today } = lived(4, () => undefined, false);
    expect(weeklyConsistency(s.plan, s.logs, today)).toEqual({ score: 0, meals: 0, steps: 0, water: null });
    const forgiven = Object.fromEntries(Object.entries(s.logs).map(([d, l]) => [d, { ...l, forgiven: true }]));
    expect(weeklyConsistency(s.plan, forgiven, today).score).toBeNull();
    expect(weeklyConsistency(person().plan, {}, START).score).toBeNull();
    expect(weeklyConsistency(person().plan, { [START]: { date: START, stepsDone: true } }, START).steps).toBe(100);
  });
});

describe("pace badge", () => {
  it("waits for three days, then says on track or what to adjust", () => {
    expect(paceBadge(person(), START).label).toBe("Just started");
    const good = lived(22, (i) => 84 - i * 0.08);
    expect(paceBadge(good.s, good.today).label).toBe("On Track");
    const skipped = lived(10, () => undefined, false);
    expect(paceBadge(skipped.s, skipped.today)).toMatchObject({ label: "Adjust Pace", reason: expect.stringContaining("Marking meals") });
    const fast = lived(22, (i) => 84 - i * 0.3);
    expect(paceBadge(fast.s, fast.today).reason).toContain("faster than 1%");
    const flat = lived(22, () => 84);
    expect(paceBadge(flat.s, flat.today).reason).toContain("held steady");
  });
  it("does not judge the scale in the first two weeks", () => {
    const { s, today } = lived(12, (i) => 84 - i * 0.3);
    expect(paceBadge(s, today).label).toBe("On Track");
  });
});

describe("chart data", () => {
  it("joins weigh-ins, average and projection up to the goal", () => {
    const { s, today } = lived(22, (i) => 84 - i * 0.08);
    const p = dated(s, today);
    const goal = trendData(s.logs, START, today, 72, p, "goal");
    expect(goal).toMatchObject({ start: START, end: p.date, hasGoalView: true });
    expect(goal.points.filter((x) => x.weightKg !== null)).toHaveLength(22);
    expect(goal.points.at(-1)!.projectedKg).toBeCloseTo(72, 6);
    const last = goal.points.find((x) => x.date === addDays(START, 21))!;
    expect(last.projectedKg).toBeCloseTo(last.avgKg!, 6); // the lines meet
    expect(trendData(s.logs, START, today, 72, p, "recent").end).toBe(addDays(today, 14));
  });
  it("draws nothing ahead without a date, and works with no weigh-ins at all", () => {
    const flat = lived(25, () => 84);
    expect(trendData(flat.s.logs, START, flat.today, 72, projectGoal(flat.s, flat.today), "goal").points.every((p) => p.projectedKg === null)).toBe(true);
    const s = person();
    const day1 = trendData({}, START, START, 72, projectGoal(s, START), "goal");
    expect(day1.points[0].projectedKg).toBe(84);
    expect(day1.points.every((p) => p.weightKg === null && p.avgKg === null)).toBe(true);
  });
  it("picks readable axis steps", () => {
    expect(niceTicks(181.2, 184.9)).toEqual([181, 182, 183, 184, 185]);
    for (const [a, b] of [[160, 186], [80, 80], [59.7, 60.2], [100, 300]]) {
      const t = niceTicks(a, b);
      expect(t[0]).toBeLessThanOrEqual(a);
      expect(t.at(-1)).toBeGreaterThanOrEqual(b);
      expect(t.length).toBeGreaterThanOrEqual(3);
      expect(t.length).toBeLessThanOrEqual(6);
    }
    expect(dateTicks(START, addDays(START, 9), 4)).toEqual([START, addDays(START, 3), addDays(START, 6), addDays(START, 9)]);
    expect(dateTicks(START, START, 4)).toEqual([START]);
  });
});

describe("sample history in the demos", () => {
  it.each([
    ["typical", {}], ["small", { startWeightKg: 58, goalWeightKg: 53, heightCm: 158, age: 60 }], ["large", { sex: "male", startWeightKg: 150, goalWeightKg: 100, heightCm: 188 }], ["gentle", { pace: "gentle" }],
  ] as [string, Partial<UserProfile>][])("%s: several weeks, on track, with a goal date, the same every time", (_, change) => {
    const s = person(change);
    expect(needsSampleTrend(s, START)).toBe(true);
    const v = withSampleTrend(s, START);
    expect(withSampleTrend(s, START)).toEqual(v);
    const weighIns = Object.values(v.logs).filter((l) => l.weightKg !== undefined);
    expect(weighIns.length).toBeGreaterThanOrEqual(18);
    expect(daysBetween(weighIns[0].date, weighIns.at(-1)!.date)).toBeGreaterThanOrEqual(21);
    expect(paceBadge(v, START).label).toBe("On Track");
    expect(projectGoal(v, START).kind).toBe("date");
    expect(weeklyConsistency(v.plan, v.logs, START).score).toBeGreaterThan(80);
  });
  it("keeps what the visitor logs today, and leaves real histories alone", () => {
    const s = person();
    const log = { date: START, stepsDone: true, weightKg: 83.5 };
    expect(withSampleTrend({ ...s, logs: { [START]: log } }, START).logs[START]).toEqual(log);
    expect(s.logs).toEqual({});
    const real = lived(6, (i) => 84 - i * 0.1);
    expect(needsSampleTrend(real.s, real.today)).toBe(false);
  });
  it("gives the ready-made demo and the film a date and a chart", () => {
    for (const made of [createDemoState("2027-01-12"), createFilmingState("2027-01-12")]) {
      const s = made as Ready;
      const p = dated(s, "2027-01-12");
      const chart = trendData(s.logs, s.profile.startDate, "2027-01-12", s.profile.goalWeightKg, p, "goal");
      expect(chart.points.length).toBeGreaterThan(28);
    }
    expect(paceBadge(createFilmingState("2027-01-12") as Ready, "2027-01-12").label).toBe("On Track");
  });
});
