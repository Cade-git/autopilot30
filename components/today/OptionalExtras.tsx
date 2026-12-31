"use client";

import { Check, Dumbbell } from "lucide-react";
import { useEffect, useState } from "react";
import { afterIdle } from "@/lib/idle";
import { useApp } from "@/lib/store";
import { onDemand } from "@/lib/ui/onDemand";
import { CARD_INSET } from "./todayLayout";
import { WaterCard } from "./WaterCard";
import { useDayExtras } from "./useDayExtras";

const pill =
  "flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full border px-2.5 text-caption font-semibold tracking-[-0.01em] sm:px-3 sm:text-sm";

const { OnDemand: BonusWorkoutSheet, warm } = onDemand(() => import("./BonusWorkoutSheet").then((mod) => mod.BonusWorkoutSheet));

export function OptionalExtras({ date, dayNumber, onSaid }: { date: string; dayNumber: number; onSaid: (line: string) => void }) {
  const app = useApp();
  const { extras } = useDayExtras(date);
  const [workoutOpen, setWorkoutOpen] = useState(false);
  const mode = app.state?.workoutMode ?? "home";
  useEffect(() => afterIdle(warm, 4000), []);

  return (
    <section aria-label="Optional extras" className="space-y-3">
      <p className={`${CARD_INSET} text-xs font-semibold uppercase tracking-[0.08em] text-muted`}>Optional extras</p>
      <WaterCard date={date} onSaid={onSaid} />
      <button
        type="button"
        aria-pressed={extras.workout}
        aria-haspopup="dialog"
        aria-expanded={workoutOpen}
        className={`press ${pill} w-full ${extras.workout ? "border-action bg-pale text-link" : "border-line bg-surface text-ink"}`}
        onClick={() => setWorkoutOpen(true)}
      >
        {extras.workout ? <Check size={16} strokeWidth={2.75} className="shrink-0" aria-hidden /> : <Dumbbell size={16} strokeWidth={1.75} className="shrink-0" aria-hidden />}
        <span className="truncate">Bonus workout</span>
        {extras.workout && <span className="sr-only"> done</span>}
      </button>
      <p className={`${CARD_INSET} text-xs text-muted`}>Walks count. Gym sessions are optional. Skipping extras is always fine.</p>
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
