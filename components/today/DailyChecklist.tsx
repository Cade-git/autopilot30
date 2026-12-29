"use client";

import { Check } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { checkPop, checkSpring } from "@/components/ui/springs";
import type { ReactNode } from "react";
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
      detail: log?.weightKg === undefined ? "Not yet" : `Logged ${formatWeight(log.weightKg, units)}`,
      share: 0,
    },
  ];
}

const R = 19;
const AROUND = 2 * Math.PI * R;

/** Three rings that fill through the day. Tapping one jumps to its card. */
export function DailyChecklist({ rows, footer }: { rows: ReturnType<typeof checklistRows>; footer?: ReactNode }) {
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
              aria-label={`${r.id === "weigh-in" ? "Weigh-in" : r.label}: jump to card`}
              onClick={() => document.getElementById(r.id)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" })}
              className="flex min-h-11 min-w-11 w-full flex-col items-center gap-1 px-1 py-2.5 text-center transition-transform duration-150 active:scale-[0.98] sm:py-3"
            >
              <span className={`relative grid size-12 place-items-center rounded-full transition-colors ${r.done ? "bg-action text-white" : ""}`}>
                {r.done ? (
                  <motion.span initial={reduce ? false : { scale: 1 }} animate={reduce ? { scale: 1 } : checkPop} transition={checkSpring}>
                    <Check size={22} strokeWidth={3} aria-hidden />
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
              <span className="text-sm font-semibold leading-tight">{r.id === "weigh-in" ? "Weigh-in" : r.label}{r.done && <span className="sr-only"> (done)</span>}</span>
              <span className="text-xs tabular-nums text-muted">{r.detail.replace("Logged ", "")}</span>
            </button>
          </li>
        );
      })}
    </ul>
    {footer}
    </div>
  );
}
