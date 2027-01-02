"use client";

import { Droplets } from "lucide-react";
import { motion, useReducedMotion } from "@/components/ui/motion";
import { Card } from "@/components/ui/Card";
import { checkPop, checkSpring } from "@/components/ui/springs";
import {
  formatWaterAmount,
  latestWeightKg,
  resolveWaterTargetOz,
  undoWaterIntake,
  waterOzFromLog,
  waterPresets,
  type WaterUnit,
} from "@/lib/logic/water";
import { useApp } from "@/lib/store";
import { CARD_PAD } from "./todayLayout";

/** `onSaid` gets a line for screen readers after water was added or taken back. */
export function WaterCard({ date, onSaid }: { date: string; onSaid: (line: string) => void }) {
  const app = useApp();
  const state = app.state;
  const log = state?.logs[date];
  const unit: WaterUnit = state?.waterUnit ?? "oz";
  const oz = waterOzFromLog(log);
  const weightKg = state ? latestWeightKg(state.logs, state.profile?.startWeightKg, date) : undefined;
  const target = resolveWaterTargetOz(state?.waterTargetOz, weightKg);
  const pct = target > 0 ? Math.min(1, oz / target) : 0;
  const presets = waterPresets(unit);
  const canUndo = oz > 0;
  const reached = target > 0 && oz >= target;
  const radius = 34;
  const circ = 2 * Math.PI * radius;
  const reduce = useReducedMotion();

  return (
    <Card data-water-card="" className={`space-y-3 overflow-hidden ${CARD_PAD} ${reached ? "ring-1 ring-action/25" : ""}`}>
      <div className="flex items-center gap-3">
        <div className="relative -ml-1 grid size-[84px] shrink-0 place-items-center" aria-hidden>
          <svg viewBox="0 0 84 84" className="size-[84px] -rotate-90">
            <circle cx="42" cy="42" r={radius} fill="none" stroke="rgb(var(--inset))" strokeWidth="8" />
            <circle
              cx="42"
              cy="42"
              r={radius}
              fill="none"
              stroke="rgb(var(--accent))"
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={circ}
              strokeDashoffset={circ * (1 - pct)}
              className="transition-[stroke-dashoffset] duration-500 ease-out"
            />
          </svg>
          <motion.span
            key={reached ? "goal" : "sip"}
            initial={reduce || !reached ? false : { scale: 0.86 }}
            animate={reduce ? { scale: 1 } : reached ? checkPop : { scale: 1 }}
            transition={checkSpring}
            className="absolute"
          >
            <Droplets size={20} className="text-action" />
          </motion.span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">Optional water</p>
          <div className="-my-2 flex min-h-11 items-center justify-between gap-1">
            <p className="font-serif text-[22px] font-medium tracking-[-0.03em] tabular-nums">
              {formatWaterAmount(oz, unit)}
              <span className="text-base font-sans font-medium text-muted"> / {formatWaterAmount(target, unit)}</span>
            </p>
            {/* It keeps its place while there is nothing to take back, so nothing moves when it appears. */}
            <button
              type="button"
              disabled={!canUndo}
              onClick={(event) => {
                const left = undoWaterIntake(oz, log?.waterAdds ?? []).waterOz;
                // The button goes away with the last of the water: whoever was on it goes to the first amount.
                if (left <= 0) event.currentTarget.closest("[data-water-card]")?.querySelector<HTMLButtonElement>("[data-water-add]")?.focus({ preventScroll: true });
                app.undoWater(date);
                onSaid(`Water taken back, ${formatWaterAmount(left, unit)} of ${formatWaterAmount(target, unit)}`);
              }}
              className="-mr-2 min-h-11 min-w-11 shrink-0 rounded-full px-2 text-sm font-semibold text-link transition-transform duration-press active:scale-[0.978] disabled:invisible"
            >
              Undo
            </button>
          </div>
          <p className="text-xs text-muted">
            {reached ? "Daily water goal reached. Nice work." : "Skipping water is always fine."}
          </p>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {presets.map((preset) => (
          <button
            key={preset.label}
            type="button"
            data-water-add=""
            className="press flex min-h-11 min-w-11 flex-col items-center justify-center rounded-full border border-line bg-surface px-1 text-caption font-semibold tabular-nums text-ink"
            onClick={() => {
              app.addWater(date, preset.amountOz);
              onSaid(`Water added, ${formatWaterAmount(oz + preset.amountOz, unit)} of ${formatWaterAmount(target, unit)}`);
            }}
            aria-label={`${preset.label} ${preset.hint}`}
          >
            <span>{preset.label}</span>{" "}
            <span className="text-micro font-medium text-muted">{preset.hint}</span>
          </button>
        ))}
      </div>
    </Card>
  );
}
