"use client";

import { useState } from "react";
import { checklistRows } from "@/components/today/DailyChecklist";
import { Card } from "@/components/ui/Card";
import { CheckCircle } from "@/components/ui/CheckCircle";
import { Sheet } from "@/components/ui/Sheet";
import { formatWeekday } from "@/lib/dates";
import { dayChecklist, dayStatus } from "@/lib/progress";
import type { DayStatus } from "@/lib/progress";
import type { DailyLog, DailyPlan, Targets, UnitSystem } from "@/lib/types";

const DOT: Record<DayStatus, { className: string; label: string }> = {
  complete: { className: "bg-action text-white", label: "Complete" },
  partial: { className: "bg-streak text-ink", label: "Partial" },
  missed: { className: "bg-disabled text-muted", label: "Missed" },
  forgiven: { className: "border-2 border-streak bg-white text-streak-dark", label: "Fresh start" },
  today: { className: "border-2 border-ink bg-white text-ink", label: "Today" },
  future: { className: "bg-inset text-dot", label: "Coming up" },
};

interface Props {
  plan: DailyPlan[];
  logs: Record<string, DailyLog>;
  today: string;
  targetsOn: (date: string) => Targets;
  units: UnitSystem;
}

export function AdherenceSummary({ plan, logs, today, targetsOn, units }: Props) {
  const [openDay, setOpenDay] = useState<DailyPlan | null>(null);
  return (
    <Card>
      <h2 className="card-title">Your 30 days</h2>
      <div className="mt-2 grid grid-cols-6 justify-items-center gap-y-1">
        {plan.map((d) => {
          const { className, label } = DOT[dayStatus(d, logs[d.date], today)];
          return (
            <button key={d.date} type="button" aria-label={`Day ${d.dayNumber}: ${label}`} onClick={() => setOpenDay(d)} className="grid size-11 place-items-center">
              <span className={`grid size-9 place-items-center rounded-full text-xs font-semibold tabular-nums ${className}`}>{d.dayNumber}</span>
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted">
        {(["complete", "partial", "missed", "forgiven"] as const).map((s) => (
          <span key={s} className="flex items-center gap-1.5"><span className={`size-3 rounded-full ${DOT[s].className}`} /> {DOT[s].label}</span>
        ))}
      </div>
      {openDay && (
        <Sheet title={`Day ${openDay.dayNumber}`} onClose={() => setOpenDay(null)}>
          <p className="mb-2 text-sm text-muted">{formatWeekday(openDay.date)}</p>
          <ul className="divide-y divide-line">
            {checklistRows(dayChecklist(openDay, logs[openDay.date]), logs[openDay.date], targetsOn(openDay.date), units).map((r) => (
              <li key={r.id} className="flex min-h-14 items-center gap-3">
                <CheckCircle done={r.done} />
                <span className="flex-1 font-medium">{r.label}</span>
                <span className="text-sm tabular-nums text-muted">{r.detail}</span>
              </li>
            ))}
          </ul>
        </Sheet>
      )}
    </Card>
  );
}
