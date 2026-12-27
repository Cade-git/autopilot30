"use client";

import Link from "next/link";
import { buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { completedDays, isFreshStartDay, planPaceStatus, trendLabel, weekTrend } from "@/components/progress/pace";
import { currentDayNumber } from "@/lib/plan";
import { adherence } from "@/lib/progress";
import type { DailyLog, DailyPlan, UnitSystem } from "@/lib/types";

interface Props {
  plan: DailyPlan[];
  logs: Record<string, DailyLog>;
  startDate: string;
  today: string;
  units: UnitSystem;
}

export function PaceSummary({ plan, logs, startDate, today, units }: Props) {
  const day = currentDayNumber(startDate, today);
  const done = completedDays(plan, logs, today);
  const rate = adherence(plan, logs, today);
  const status = planPaceStatus(plan, logs, today);
  const trend = trendLabel(weekTrend(logs, today), units);
  const hasWeighIn = Object.values(logs).some((l) => l.weightKg !== undefined);
  const fresh = isFreshStartDay(plan, logs, today);

  return (
    <Card>
      <p className="text-sm font-semibold text-action">{status}</p>
      <p className="mt-1 font-serif text-[28px] font-medium leading-tight tracking-[-0.04em] tabular-nums">
        Day {day} of 30
      </p>
      <p className="mt-2 text-[15px] tabular-nums text-ink">
        {fresh ? "Day 1 · tick off meals, steps, and a weigh-in" : `${done} ${done === 1 ? "day" : "days"} complete · ${rate}% adherence`}
      </p>
      <p className="mt-1 text-sm tabular-nums text-muted">
        {trend ?? (hasWeighIn ? "Log another weigh-in to see the trend." : "Weigh in to start a 7-day trend.")}
      </p>
      <p className="mt-2 text-xs leading-snug text-muted">
        This tracks the plan you logged. Daily weight moves around, and results vary.
      </p>
      {!hasWeighIn && (
        <Link href="/today#weigh-in" className={`${buttonClass("outline", "md")} mt-3 w-full`}>
          Log this morning’s weigh-in
        </Link>
      )}
    </Card>
  );
}
