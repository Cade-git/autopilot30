"use client";

import { Check } from "lucide-react";
import { useState } from "react";
import { checklistRows } from "@/components/today/DailyChecklist";
import { Card } from "@/components/ui/Card";
import { CheckCircle } from "@/components/ui/CheckCircle";
import { Sheet } from "@/components/ui/Sheet";
import { formatWeekday } from "@/lib/dates";
import { dayChecklist, dayStatus } from "@/lib/progress";
import type { DayStatus } from "@/lib/progress";
import type { DailyLog, DailyPlan, Targets, UnitSystem } from "@/lib/types";

/**
 * Each kind of day has its own shape as well as its own colour, so the grid reads without colour: a filled dot with a
 * check, a ring that is half drawn, a dashed ring, a plain ring, a double ring, and a soft dot for days still to come.
 */
export const DAY_MARKS: Record<DayStatus, { className: string; ring?: string; label: string; check?: boolean }> = {
  complete: { className: "bg-action text-white", label: "Complete", check: true },
  partial: { className: "bg-[conic-gradient(rgb(var(--streak))_0_50%,rgb(var(--line))_50%_100%)] text-ink before:absolute before:inset-[3px] before:rounded-full before:bg-surface", label: "Partial" },
  missed: { className: "border-2 border-dashed border-muted bg-surface text-ink", label: "Missed" },
  forgiven: { className: "border-2 border-streak bg-surface text-streak-dark", label: "Fresh start" },
  today: { className: "border-2 border-ink bg-surface text-ink", ring: "outline outline-ink", label: "Today" },
  future: { className: "bg-inset text-muted", label: "Coming up" },
};

const PARTIAL_RING = "bg-[conic-gradient(rgb(var(--streak))_0_50%,rgb(var(--line))_50%_100%)]";

export interface DaySheetRow {
  id: string;
  label: string;
  detail: string;
  /** Done, partly done (the half-drawn ring the grid uses), or not started. */
  mark: "done" | "part" | "open";
}

/**
 * The rows of a day's sheet. A day that has not come yet shows what is planned, not a count of nothing done:
 * "0 of 4 eaten" on a day that has not happened reads as a miss.
 */
export function daySheetRows(day: DailyPlan, log: DailyLog | undefined, targets: Targets, units: UnitSystem, today: string): DaySheetRow[] {
  const ahead = day.date > today;
  return checklistRows(dayChecklist(day, log), log, targets, units).map((row) => ({
    id: row.id,
    label: row.label,
    detail: !ahead ? row.detail : row.id === "meals" ? `${day.meals.length} planned` : row.id === "steps" ? `${targets.stepTarget.toLocaleString("en-US")} target` : row.detail,
    mark: row.done ? "done" : !ahead && row.share > 0 ? "part" : "open",
  }));
}

/** The key under the grid, in the order a month usually runs. */
export const LEGEND: readonly DayStatus[] = ["complete", "partial", "missed", "forgiven", "today", "future"];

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
      {/* Six 44px targets need 264px. On the narrowest phones the grid borrows a little of the card's padding. */}
      <div className="mt-2 grid grid-cols-6 justify-items-center gap-y-1 max-[359px]:-mx-1.5">
        {plan.map((d) => {
          const { className, ring, label, check } = DAY_MARKS[dayStatus(d, logs[d.date], today)];
          return (
            <button key={d.date} type="button" aria-label={`Day ${d.dayNumber}: ${label}`} onClick={() => setOpenDay(d)} className="grid size-11 place-items-center rounded-full transition-transform duration-press active:scale-[0.94]">
              <span className={`relative grid size-9 place-items-center rounded-full text-micro font-semibold tabular-nums ${className} ${ring ? `${ring} outline-2 outline-offset-2` : ""}`}>
                <span className="relative">{d.dayNumber}</span>
                {check && (
                  <span className="absolute -right-1 -top-1 grid size-4 place-items-center rounded-full bg-surface text-action shadow-[0_0_0_1.5px_rgb(var(--action))]">
                    <Check size={10} strokeWidth={3.5} aria-hidden />
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-micro text-muted min-[360px]:grid-cols-3" aria-label="What the marks mean">
        {LEGEND.map((s) => (
          <li key={s} className="flex items-center gap-2">
            <span className={`relative grid size-3.5 shrink-0 place-items-center rounded-full ${DAY_MARKS[s].className} ${DAY_MARKS[s].ring ? `${DAY_MARKS[s].ring} outline-1 outline-offset-1` : ""}`} aria-hidden>
              {DAY_MARKS[s].check && <Check size={10} strokeWidth={3.5} />}
            </span>
            {DAY_MARKS[s].label}
          </li>
        ))}
      </ul>
      {openDay && (
        <Sheet title={`Day ${openDay.dayNumber}`} onClose={() => setOpenDay(null)}>
          <p className="mb-2 text-sm text-muted">{formatWeekday(openDay.date)}</p>
          <ul className="divide-y divide-line">
            {daySheetRows(openDay, logs[openDay.date], targetsOn(openDay.date), units, today).map((r) => (
              <li key={r.id} className="flex min-h-14 items-center gap-3">
                {r.mark === "part" ? (
                  <span className={`relative grid size-7 shrink-0 place-items-center rounded-full ${PARTIAL_RING} before:absolute before:inset-[3px] before:rounded-full before:bg-surface`} aria-hidden />
                ) : (
                  <CheckCircle done={r.mark === "done"} />
                )}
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
