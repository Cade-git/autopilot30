"use client";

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
    <div className="border-t border-line px-4 py-3">
      <p className="text-[14px] font-semibold text-action">{status}</p>
      <p className="mt-1 text-[13px] tabular-nums text-muted">
        {checklist.doneCount} of 3 core targets
        {checklist.mealsEaten > 0 && !checklist.mealsDone ? ` · ${checklist.mealsEaten} of ${checklist.mealsTotal} meals` : ""}
        {" · "}
        {trend ?? (hasWeighIn ? "Log another weigh-in to see the trend." : "Weigh in to start a 7-day trend.")}
      </p>
    </div>
  );
}
