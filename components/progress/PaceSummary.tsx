"use client";

import { Card } from "@/components/ui/Card";
import { completedDays, isFreshStartDay, planPaceStatus, trendLine, weekTrend } from "@/components/progress/pace";
import { currentDayNumber } from "@/lib/plan";
import { adherence } from "@/lib/progress";
import type { DailyLog, DailyPlan, UnitSystem } from "@/lib/types";

interface Props {
  plan: DailyPlan[];
  logs: Record<string, DailyLog>;
  startDate: string;
  today: string;
  units: UnitSystem;
  /** The number the "Since start" tile shows under this card, when there is one. */
  sinceStart?: string;
}

/**
 * The line under "Day N of 30". Day 1 says what to do; after that it counts what is done. A count of nothing is
 * left out: "0 days complete · 0% adherence" reads as a failing grade and tells nobody anything. The line above
 * already says which day it is, so this one does not say it again.
 */
export function paceDetail(fresh: boolean, done: number, rate: number): string | null {
  if (fresh) return "Tick off your meals and steps";
  if (done <= 0) return null;
  return `${done} ${done === 1 ? "day" : "days"} complete · ${rate}% adherence`;
}

export function PaceSummary({ plan, logs, startDate, today, units, sinceStart }: Props) {
  const day = currentDayNumber(startDate, today);
  const done = completedDays(plan, logs, today);
  const rate = adherence(plan, logs, today);
  const status = planPaceStatus(plan, logs, today);
  const trend = trendLine(weekTrend(logs, today), units, sinceStart);
  const detail = paceDetail(isFreshStartDay(plan, logs, today), done, rate);
  // Until there is a trend the chart card below says what to do next. Saying it here as well asked three times.
  const weight = trend;

  return (
    <Card>
      <p className="text-sm font-semibold text-action">{status}</p>
      <p className="mt-1 font-serif text-[28px] font-medium leading-tight tracking-[-0.04em] tabular-nums">
        Day {day} of 30
      </p>
      {/* Where today sits in the 30 days. The line above says the same in words. */}
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-line" aria-hidden>
        <div className="h-full min-w-1.5 rounded-full bg-accent" style={{ width: `${(Math.min(30, Math.max(1, day)) / 30) * 100}%` }} />
      </div>
      {detail && <p className="mt-3 text-body-sm tabular-nums text-ink">{detail}</p>}
      {weight && <p className={`${detail ? "mt-1" : "mt-3"} text-sm tabular-nums text-muted`}>{weight}</p>}
      <p className={`${detail || weight ? "mt-2" : "mt-3"} text-micro text-muted`}>
        This tracks the plan you logged. Daily weight moves around, and results vary.
      </p>
    </Card>
  );
}
