"use client";

import { Card } from "@/components/ui/Card";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { todayPaceStatus, trendLabel, weekTrend } from "@/components/progress/pace";
import type { DayChecklist } from "@/lib/progress";
import type { DailyLog, UnitSystem } from "@/lib/types";

interface Props {
  checklist: DayChecklist;
  logs: Record<string, DailyLog>;
  today: string;
  units: UnitSystem;
}

export function PaceCard({ checklist, logs, today, units }: Props) {
  const status = todayPaceStatus(checklist.doneCount, checklist.mealsEaten, checklist.complete);
  const trend = trendLabel(weekTrend(logs, today), units);
  const hasWeighIn = Object.values(logs).some((l) => l.weightKg !== undefined);

  return (
    <Card className="p-3.5 sm:p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-action">{status}</p>
          <p className="mt-1 text-[15px] tabular-nums text-ink">
            {checklist.doneCount} of 3 core targets
            {checklist.mealsEaten > 0 && !checklist.mealsDone ? ` · ${checklist.mealsEaten} of ${checklist.mealsTotal} meals` : ""}
          </p>
        </div>
        <p className="shrink-0 text-[28px] font-bold leading-none tracking-tight tabular-nums text-ink">
          {checklist.doneCount}/3
        </p>
      </div>
      <ProgressBar className="mt-2.5 h-2" value={checklist.doneCount} max={3} label="Today's core targets" />
      <p className="mt-2 text-sm tabular-nums text-muted">
        {trend ?? (hasWeighIn ? "Log another weigh-in to see the trend." : "Weigh in to start a 7-day trend.")}
      </p>
    </Card>
  );
}
