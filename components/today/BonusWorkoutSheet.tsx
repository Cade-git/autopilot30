"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { WorkoutSafetyNote } from "@/components/legal/WorkoutSafetyNote";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import {
  WORKOUT_MODE_LABELS,
  moveTargetLabel,
  routineForDay,
  swapExercise,
  type GuidedRoutine,
  type WorkoutMode,
} from "@/lib/logic/workouts";
import { WorkoutRunner } from "./WorkoutRunner";

export function BonusWorkoutSheet({
  dayNumber,
  done,
  mode,
  onMode,
  onToggle,
  onSave,
  onClose,
}: {
  dayNumber: number;
  done: boolean;
  mode: WorkoutMode;
  onMode: (mode: WorkoutMode) => void;
  onToggle: (routine: GuidedRoutine) => void;
  onSave: (summary: { durationSec: number; completedSets: number; estKcal: number; routine: GuidedRoutine }) => void;
  onClose: () => void;
}) {
  const [routine, setRoutine] = useState<GuidedRoutine>(() => routineForDay(mode, dayNumber));
  const [running, setRunning] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);
  const [barHeight, setBarHeight] = useState(176);

  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const sync = () => setBarHeight(bar.offsetHeight);
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(bar);
    return () => observer.disconnect();
  }, [done, running]);
  const labels = useMemo(() => ([
    ["home", "At-Home"],
    ["dumbbells", "Dumbbells"],
    ["gym", "Full Gym"],
    ["quick10", "Quick 10"],
  ] as const), []);

  function changeMode(next: WorkoutMode) {
    onMode(next);
    setRoutine(routineForDay(next, dayNumber));
  }

  if (running) {
    return (
      <WorkoutRunner
        routine={routine}
        onClose={() => setRunning(false)}
        onSave={(summary) => {
          onSave({ ...summary, routine });
          setRunning(false);
          onClose();
        }}
      />
    );
  }

  return (
      <Sheet title="Bonus workout" onClose={onClose}>
        <WorkoutSafetyNote className="mb-3" />
        <p className="mb-3 text-sm tabular-nums text-muted">Day {dayNumber} of 30 · optional extras</p>
        <div className="mb-3 grid grid-cols-2 gap-2">
          {labels.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={mode === id}
              aria-label={WORKOUT_MODE_LABELS[id]}
              onClick={() => changeMode(id)}
              className={`min-h-11 min-w-11 rounded-full px-3 text-[13px] font-semibold ${mode === id ? "bg-pale text-link" : "btn-sheen border border-line text-ink"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <article className="surface-card rounded-card p-4" style={{ marginBottom: barHeight }}>
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">
            <span className="tabular-nums">{routine.durationMin}-min</span> {mode === "home" ? "no-gym circuit" : mode === "quick10" ? "walk/core" : "guided session"}
          </p>
          <h3 className="mt-1 font-serif text-lg font-medium tracking-[-0.03em]">{routine.title}</h3>
          <p className="mt-0.5 text-sm text-muted">
            Warm-up: {routine.warmup} · <span className="tabular-nums">~{routine.estKcal} kcal</span> estimated
          </p>
          <ol className="mt-2.5 space-y-2">
            {routine.moves.map((move, index) => (
              <li key={`${move.id}-${index}`} className="flex items-center justify-between gap-2">
                <span className="min-w-0">
                  <span className="block truncate text-[14px] font-medium">{move.name}</span>
                  <span className="block text-[13px] tabular-nums text-muted">{moveTargetLabel(move)}</span>
                </span>
                <button
                  type="button"
                  className="min-h-11 min-w-11 shrink-0 rounded-full border border-line px-3 text-sm font-semibold text-action"
                  onClick={() => setRoutine((cur) => swapExercise(cur, index))}
                >
                  Swap
                </button>
              </li>
            ))}
          </ol>
        </article>
        <div ref={barRef} className="sticky bottom-0 -mx-4 mt-3 border-t border-white/70 bg-[rgb(255_255_255_/_0.86)] px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-3 shadow-[0_-8px_24px_rgb(15_23_42_/_0.06)] [-webkit-backdrop-filter:blur(16px)_saturate(1.4)] [backdrop-filter:blur(16px)_saturate(1.4)]">
          <p className="mb-3 text-sm text-muted">
            Walks count, and you can mark this done after your own workout. Skipping extras never breaks your streak.
          </p>
          <Button className="mb-2" onClick={() => setRunning(true)}>Start Workout</Button>
          <Button
            variant="neutral"
            className="min-h-11 border-line bg-[rgb(255_255_255_/_0.72)] text-ink [-webkit-backdrop-filter:blur(16px)_saturate(1.4)] [backdrop-filter:blur(16px)_saturate(1.4)]"
            onClick={() => onToggle(routine)}
          >
            {done ? "Undo" : "Mark Workout Done"}
          </Button>
          {done && <p className="mt-2 text-center text-sm font-semibold text-action">Marked Done</p>}
        </div>
      </Sheet>
  );
}
