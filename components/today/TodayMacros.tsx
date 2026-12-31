"use client";

import { ChevronDown } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "@/components/ui/motion";
import { useState } from "react";
import { formatKcal, formatMacroPair, roundMacro } from "@/components/meals/macroFormat";
import { spring } from "@/components/ui/springs";
import { computeDayMacros, computeEatenMacros } from "@/lib/logic";
import type { DailyLog, DailyPlan } from "@/lib/types";
import { CARD_INSET } from "./todayLayout";

const ROWS = [
  { key: "calories", label: "Calories", unit: "kcal" },
  { key: "proteinG", label: "Protein", unit: "g protein" },
  { key: "carbs", label: "Carbs", unit: "g carbs" },
  { key: "fat", label: "Fat", unit: "g fat" },
  { key: "fiber", label: "Fiber", unit: "g fiber" },
] as const;

/** Low-noise daily totals. Collapsed by default so Today stays calm. */
export function TodayMacros({ dayName, day, calorieTarget, proteinFloorG = 0, extraFoods }: { /** For a day that is over. */ dayName?: string; day: DailyPlan; calorieTarget: number; proteinFloorG?: number; extraFoods?: DailyLog["extraFoods"] }) {
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();
  const eaten = computeEatenMacros(day, calorieTarget, extraFoods, proteinFloorG);
  const planned = computeDayMacros(day, calorieTarget, proteinFloorG);

  return (
    <div className="glass overflow-hidden rounded-card">
      <button
        type="button"
        id="today-totals"
        aria-expanded={open}
        aria-controls="today-macros-drawer"
        onClick={() => setOpen((value) => !value)}
        className={`flex min-h-11 w-full items-center gap-3 ${CARD_INSET} py-2.5 text-left`}
      >
        <span className="min-w-0 flex-1">
          <span className="block text-body-sm font-semibold tracking-[-0.015em]">{dayName ? `${dayName}'s totals` : <>Today&apos;s totals</>}</span>
          <span className="mt-0.5 block text-caption tabular-nums text-muted">
            {/* Each figure keeps its unit, and no line ends or starts on a lone dot: under 360px the last part has its own line, without one. */}
            <span className="whitespace-nowrap">{formatKcal(eaten.calories)}</span>{" "}
            <span className="whitespace-nowrap">· {roundMacro(eaten.proteinG)} g protein</span>{" "}
            <span className="whitespace-nowrap max-[359px]:block"><span className="max-[359px]:hidden">· </span>Auto-calculated</span>
          </span>
        </span>
        <ChevronDown size={18} strokeWidth={1.75} className={`shrink-0 text-muted transition-transform duration-fast ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id="today-macros-drawer"
            initial={reduce ? false : { height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={reduce ? undefined : { height: 0, opacity: 0 }}
            transition={spring}
            className="overflow-hidden"
          >
            <dl className={`space-y-2 border-t border-white/50 ${CARD_INSET} py-3 text-sm`}>
              {ROWS.map((row) => (
                <div key={row.key} className="flex items-baseline justify-between gap-3">
                  <dt className="text-muted">{row.label}</dt>
                  <dd className="tabular-nums font-medium">
                    {row.key === "calories"
                      ? formatMacroPair(eaten.calories, planned.calories, "kcal")
                      : `${roundMacro(eaten[row.key]).toLocaleString("en-US")} g / ${roundMacro(planned[row.key]).toLocaleString("en-US")} g ${row.label.toLowerCase()}`}
                  </dd>
                </div>
              ))}
            </dl>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
