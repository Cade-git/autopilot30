"use client";

import { Check, Minus } from "lucide-react";
import { useState } from "react";
import { checklistRows } from "@/components/today/DailyChecklist";
import { Card } from "@/components/ui/Card";
import { Sheet } from "@/components/ui/Sheet";
import { formatWeekday } from "@/lib/dates";
import { dayChecklist, dayStatus } from "@/lib/progress";
import type { DayStatus } from "@/lib/progress";
import type { DailyLog, DailyPlan, Targets, UnitSystem } from "@/lib/types";

/**
 * Partly done: a ring around a disc that is half filled. The same shape in the grid, in the key and in a day's sheet.
 * In the grid the fill is pale, because the day's number sits on it. The ring is the dark amber, which stands out on white.
 */
const HALF_DISC = "bg-[conic-gradient(rgb(var(--streak))_0_50%,rgb(var(--surface))_50%_100%)] shadow-[inset_0_0_0_1.5px_rgb(var(--streak-dark))]";
const HALF_DAY = "bg-[conic-gradient(rgb(var(--streak)/0.35)_0_50%,rgb(var(--surface))_50%_100%)] shadow-[inset_0_0_0_2px_rgb(var(--streak-dark))]";

/**
 * Each kind of day has its own shape as well as its own colour, so the grid reads without colour: a filled dot with a
 * check, a ring that is half filled, a dashed ring, a plain ring, a double ring, and a soft dot for days still to come.
 */
export const DAY_MARKS: Record<DayStatus, { className: string; ring?: string; label: string; check?: boolean; swatch?: string }> = {
  complete: { className: "bg-action text-white", label: "Complete", check: true },
  partial: { className: `${HALF_DAY} text-ink`, label: "Partial", swatch: HALF_DISC },
  missed: { className: "border-2 border-dashed border-muted bg-surface text-ink", label: "Missed" },
  forgiven: { className: "border-2 border-streak-dark bg-surface text-streak-dark", label: "Fresh start" },
  today: { className: "border-2 border-ink bg-surface text-ink", ring: "outline outline-ink", label: "Today" },
  future: { className: "bg-inset text-muted", label: "Coming up", swatch: "bg-inset shadow-[inset_0_0_0_1px_rgb(var(--disabled))]" },
};


export interface DaySheetRow {
  id: string;
  label: string;
  detail: string;
  /** Done, partly done (the half-filled disc the grid uses), or not started. */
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

/**
 * The key explains the marks that are on the grid, not every mark there could be: on Day 1 that is two, not six.
 * Today and Coming up are always in it.
 */
export function legendFor(onGrid: Iterable<DayStatus>): DayStatus[] {
  const present = new Set(onGrid);
  return LEGEND.filter((s) => s === "today" || s === "future" || present.has(s));
}

interface Props {
  plan: DailyPlan[];
  logs: Record<string, DailyLog>;
  today: string;
  targetsOn: (date: string) => Targets;
  units: UnitSystem;
}

export function AdherenceSummary({ plan, logs, today, targetsOn, units }: Props) {
  const [openDay, setOpenDay] = useState<DailyPlan | null>(null);
  const statuses = plan.map((d) => dayStatus(d, logs[d.date], today));
  return (
    <Card>
      <h2 className="card-title">Your 30 days</h2>
      {/* Six 44px targets need 264px. On the narrowest phones the grid borrows a little of the card's padding. */}
      <div className="mt-2 grid grid-cols-6 justify-items-center gap-y-1 max-[359px]:-mx-1.5">
        {plan.map((d, i) => {
          const { className, label, check } = DAY_MARKS[statuses[i]];
          // Today keeps its ring, and its name, once something on it is ticked.
          const isToday = d.date === today;
          return (
            <button key={d.date} type="button" aria-label={`Day ${d.dayNumber}: ${label}${isToday && statuses[i] !== "today" ? ", today" : ""}`} onClick={() => setOpenDay(d)} className="grid size-11 place-items-center rounded-full transition-transform duration-press active:scale-[0.94]">
              <span className={`relative grid size-9 place-items-center rounded-full text-micro font-semibold tabular-nums ${className} ${isToday ? `${DAY_MARKS.today.ring} outline-2 outline-offset-2` : ""}`}>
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
        {legendFor(statuses).map((s) => (
          <li key={s} className="flex items-center gap-2">
            <span className={`relative grid size-3.5 shrink-0 place-items-center rounded-full ${DAY_MARKS[s].swatch ?? DAY_MARKS[s].className} ${DAY_MARKS[s].ring ? `${DAY_MARKS[s].ring} outline-1 outline-offset-1` : ""}`} aria-hidden>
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
                {/* What happened, not something to tap: a check, a half-filled disc or a dash, with no box or ring around it. */}
                <span className="grid size-6 shrink-0 place-items-center" aria-hidden>
                  {r.mark === "done" ? (
                    <Check size={20} strokeWidth={2.75} className="text-action" />
                  ) : r.mark === "part" ? (
                    <span className={`size-4 rounded-full ${HALF_DISC}`} />
                  ) : (
                    <Minus size={18} strokeWidth={1.75} className="text-muted" />
                  )}
                </span>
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
