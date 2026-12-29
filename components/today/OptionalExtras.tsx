"use client";

import { Check, Dumbbell } from "lucide-react";
import { useEffect, useState } from "react";
import { lazyClient, retryableImport } from "@/components/ui/LazyChunk";
import { afterLoadIdle } from "@/lib/idle";
import { useApp } from "@/lib/store";
import { WaterCard } from "./WaterCard";
import { useDayExtras } from "./useDayExtras";

const loadBonusWorkout = retryableImport(() =>
  import("./BonusWorkoutSheet").then((mod) => mod.BonusWorkoutSheet),
);
const BonusWorkoutSheet = lazyClient(loadBonusWorkout);

const pill =
  "flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full border px-2.5 text-[13px] font-semibold tracking-[-0.01em] sm:px-3 sm:text-sm";

export function OptionalExtras({ date, dayNumber }: { date: string; dayNumber: number }) {
  const app = useApp();
  const { extras } = useDayExtras(date);
  const [workoutOpen, setWorkoutOpen] = useState(false);
  const mode = app.state?.workoutMode ?? "home";

  useEffect(() => afterLoadIdle(() => loadBonusWorkout.prefetch()), []);

  return (
    <section aria-label="Optional extras" className="scroll-mb-28 space-y-3">
      <p className="px-1 text-xs font-semibold uppercase tracking-[0.08em] text-muted">Optional extras</p>
      <WaterCard date={date} />
      <button
        type="button"
        aria-pressed={extras.workout}
        aria-haspopup="dialog"
        aria-expanded={workoutOpen}
        className={`press ${pill} w-full ${extras.workout ? "border-action bg-pale text-action" : "border-line bg-surface text-ink"}`}
        onClick={() => setWorkoutOpen(true)}
      >
        {extras.workout ? <Check size={16} strokeWidth={3} className="shrink-0" aria-hidden /> : <Dumbbell size={16} className="shrink-0" aria-hidden />}
        <span className="truncate">Bonus workout</span>
        {extras.workout && <span className="sr-only"> done</span>}
      </button>
      <p className="text-xs text-muted">Walks count. Gym sessions are optional. Skipping extras never breaks your streak.</p>
      {workoutOpen && (
        <BonusWorkoutSheet
          dayNumber={dayNumber}
          done={extras.workout}
          mode={mode}
          onMode={(next) => app.setWorkoutMode(next)}
          onToggle={(routine) => {
            if (extras.workout) app.unmarkWorkout(date);
            else app.markWorkoutDone(date, routine);
          }}
          onSave={({ durationSec, completedSets, estKcal, routine }) => {
            app.saveWorkoutLog({
              date,
              mode: routine.mode,
              title: routine.title,
              durationSec,
              completedSets,
              estKcal,
            });
          }}
          onClose={() => setWorkoutOpen(false)}
        />
      )}
    </section>
  );
}
