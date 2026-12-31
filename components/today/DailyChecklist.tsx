"use client";

import { Check } from "lucide-react";
import { motion, useReducedMotion } from "@/components/ui/motion";
import { checkPop, checkSpring } from "@/components/ui/springs";
import { todayPaceStatus, trendLabel, weekTrend } from "@/components/progress/pace";
import type { DayChecklist } from "@/lib/progress";
import type { DailyLog, Targets, UnitSystem } from "@/lib/types";
import { formatWeight } from "@/lib/units";

export function checklistRows(c: DayChecklist, log: DailyLog | undefined, targets: Targets, units: UnitSystem) {
  const n = (v: number) => v.toLocaleString("en-US");
  return [
    { id: "meals", label: "Meals", done: c.mealsDone, detail: `${c.mealsEaten} of ${c.mealsTotal} eaten`, share: c.mealsEaten / c.mealsTotal },
    { id: "steps", label: "Steps", done: c.stepsDone, detail: `${n(log?.steps ?? 0)} / ${n(targets.stepTarget)}`, share: (log?.steps ?? 0) / targets.stepTarget },
    {
      id: "weigh-in",
      label: "Morning Weigh-In",
      done: c.weighInDone,
      detail: log?.weightKg === undefined ? "When you like" : `Logged ${formatWeight(log.weightKg, units)}`,
      share: 0,
    },
  ];
}

/** With its 6px stroke the ring is 48px across, the same as the filled disc of a finished one. */
const R = 21;
const AROUND = 2 * Math.PI * R;

/** How today and the week are going, in one line. */
export function paceLine(c: DayChecklist, logs: Record<string, DailyLog>, today: string, units: UnitSystem): string {
  const trend = trendLabel(weekTrend(logs, today), units);
  if (trend) return `${todayPaceStatus(c.doneCount, c.mealsEaten, c.complete)} · ${trend}`;
  return Object.values(logs).some((l) => l.weightKg !== undefined) ? "Log another weigh-in to see the trend." : "Weigh in to start a 7-day trend.";
}

/** Meals and steps make the day. The weigh-in is a bonus. Tapping one jumps to its card. */
export function DailyChecklist({ rows, footer }: { rows: ReturnType<typeof checklistRows>; footer?: string }) {
  const reduce = useReducedMotion();
  return (
    <div className="surface-card rounded-card">
      <ul className="grid grid-cols-3 py-0.5 sm:py-1">
        {rows.map((r) => {
          const share = r.done ? 1 : Math.min(r.share, 0.97);
          return (
            <li key={r.id} className="border-line [&+li]:border-l">
              <button
                type="button"
                aria-label={`${r.id === "weigh-in" ? "Weigh-in" : r.label}: jump to card, ${r.detail.replace("Logged ", "")}${r.done ? " (done)" : ""}`}
                onClick={() => document.getElementById(r.id)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" })}
                className="flex min-h-11 min-w-11 w-full flex-col items-center gap-1 px-1 py-2.5 text-center transition-transform duration-press active:scale-[0.978] sm:py-3"
              >
                <span className={`relative grid size-12 place-items-center rounded-full transition-colors ${r.done ? "bg-action text-white" : ""}`}>
                  {r.done ? (
                    <motion.span initial={reduce ? false : { scale: 1 }} animate={reduce ? { scale: 1 } : checkPop} transition={checkSpring}>
                      <Check size={22} strokeWidth={2.75} aria-hidden />
                    </motion.span>
                  ) : (
                    <svg viewBox="0 0 48 48" className="absolute inset-0 -rotate-90" aria-hidden>
                      <circle cx="24" cy="24" r={R} fill="none" stroke="rgb(var(--inset))" strokeWidth="6" />
                      {share > 0 && (
                        <circle cx="24" cy="24" r={R} fill="none" stroke="rgb(var(--accent))" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${share * AROUND} ${AROUND}`} className="transition-[stroke-dasharray] duration-300" />
                      )}
                    </svg>
                  )}
                </span>
                <span className="text-sm font-semibold leading-tight">{r.id === "weigh-in" ? "Weigh-in" : r.label}</span>
                <span className="text-xs tabular-nums text-muted">{r.detail.replace("Logged ", "")}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {footer && <p className="border-t border-line px-3 py-2 text-center text-caption tabular-nums text-muted">{footer}</p>}
    </div>
  );
}
