"use client";

import { Check, Droplets, Dumbbell } from "lucide-react";
import { useRef, useState } from "react";
import { WATER_TARGET } from "@/lib/dayExtras";
import { BonusWorkoutSheet } from "./BonusWorkoutSheet";
import { useDayExtras } from "./useDayExtras";

const pill =
  "flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full border px-2.5 text-[13px] font-semibold tracking-[-0.01em] sm:px-3 sm:text-sm";

export function OptionalExtras({ date, dayNumber }: { date: string; dayNumber: number }) {
  const { extras, addWater, removeWater, toggleWorkout } = useDayExtras(date);
  const hold = useRef<number | null>(null);
  const held = useRef(false);
  const [workoutOpen, setWorkoutOpen] = useState(false);

  function clearHold() {
    if (hold.current !== null) window.clearTimeout(hold.current);
    hold.current = null;
  }

  return (
    <section aria-label="Optional extras" className="scroll-mb-28">
      <p className="mb-2 text-xs font-semibold uppercase tracking-[0.08em] text-muted">Optional extras</p>
      <div className="flex gap-2">
        <button
          type="button"
          className={`${pill} ${extras.water > 0 ? "border-action bg-pale text-action" : "border-line bg-surface text-ink"}`}
          aria-label={`Water, ${extras.water} of ${WATER_TARGET} bottles. Tap to add one. Hold to remove one.`}
          onPointerDown={() => {
            held.current = false;
            clearHold();
            hold.current = window.setTimeout(() => {
              held.current = true;
              removeWater();
            }, 450);
          }}
          onPointerUp={clearHold}
          onPointerLeave={clearHold}
          onPointerCancel={clearHold}
          onClick={() => {
            if (held.current) {
              held.current = false;
              return;
            }
            addWater();
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            removeWater();
          }}
        >
          <Droplets size={16} className="shrink-0" aria-hidden />
          <span className="truncate">+1 bottle</span>
          <span className="shrink-0 tabular-nums text-muted">
            {extras.water}/{WATER_TARGET}
          </span>
        </button>
        <button
          type="button"
          aria-pressed={extras.workout}
          aria-haspopup="dialog"
          aria-expanded={workoutOpen}
          className={`${pill} ${extras.workout ? "border-action bg-pale text-action" : "border-line bg-surface text-ink"}`}
          onClick={() => setWorkoutOpen(true)}
        >
          {extras.workout ? <Check size={16} strokeWidth={3} className="shrink-0" aria-hidden /> : <Dumbbell size={16} className="shrink-0" aria-hidden />}
          <span className="truncate">Bonus workout</span>
          {extras.workout && <span className="sr-only"> done</span>}
        </button>
      </div>
      <p className="mt-2 text-xs text-muted">Walks count. Gym sessions are optional. Skipping extras never breaks your streak.</p>
      {workoutOpen && (
        <BonusWorkoutSheet
          dayNumber={dayNumber}
          done={extras.workout}
          onToggle={toggleWorkout}
          onClose={() => setWorkoutOpen(false)}
        />
      )}
    </section>
  );
}
