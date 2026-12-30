"use client";

import { Droplets, Undo2 } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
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
    <Card className={`space-y-3 overflow-hidden rounded-[22px] ${reached ? "ring-1 ring-action/25" : ""}`}>
      <div className="flex items-center gap-3">
        <div className="relative grid size-[84px] shrink-0 place-items-center" aria-hidden>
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
          <p className="mt-0.5 font-serif text-[22px] font-medium tracking-[-0.03em] tabular-nums">
            {formatWaterAmount(oz, unit)}
            <span className="text-base font-sans font-medium text-muted"> / {formatWaterAmount(target, unit)}</span>
          </p>
          <p className="text-xs text-muted">
            {reached ? "Daily water goal reached. Nice work." : "Skipping water never breaks your streak."}
          </p>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {presets.map((preset) => (
          <button
            key={preset.label}
            type="button"
            className="press flex min-h-11 min-w-11 flex-col items-center justify-center rounded-full border border-line bg-surface px-1 text-[13px] font-semibold tabular-nums text-ink"
            onClick={() => {
              app.addWater(date, preset.amountOz);
              onSaid(`Water added, ${formatWaterAmount(oz + preset.amountOz, unit)} of ${formatWaterAmount(target, unit)}`);
            }}
            aria-label={`${preset.label} ${preset.hint}`}
          >
            <span>{preset.label}</span>
            <span className="text-[11px] font-medium text-muted">{preset.hint}</span>
          </button>
        ))}
      </div>
      <button
        type="button"
        disabled={!canUndo}
        onClick={() => {
          app.undoWater(date);
          onSaid(`Water taken back, ${formatWaterAmount(undoWaterIntake(oz, log?.waterAdds ?? []).waterOz, unit)} of ${formatWaterAmount(target, unit)}`);
        }}
        className="press flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-line bg-surface text-sm font-semibold text-ink disabled:text-dot"
      >
        <Undo2 size={16} aria-hidden />
        Undo
      </button>
    </Card>
  );
}
