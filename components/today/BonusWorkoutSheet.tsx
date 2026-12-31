"use client";

import { Check } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { WorkoutSafetyNote } from "@/components/legal/WorkoutSafetyNote";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import {
  WORKOUT_MODE_LABELS,
  moveTargetLabel,
  type GuidedRoutine,
  type WorkoutMode,
} from "@/lib/logic/workouts";
import { routineForDay, swapExercise } from "@/lib/logic/routines";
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
  const uid = useId();
  const labels = useMemo(() => ([
    ["home", "At-Home"],
    ["dumbbells", "Dumbbells"],
    ["gym", "Full Gym"],
    ["quick10", "Quick 10"],
  ] as const), []);

  // Marking it done swaps the button that was pressed for another one. Whoever was on it goes on at the new one.
  const footer = useRef<HTMLDivElement>(null);
  const wasDone = useRef(done);
  useEffect(() => {
    if (wasDone.current === done) return;
    wasDone.current = done;
    if (!document.activeElement || document.activeElement === document.body) [...(footer.current?.querySelectorAll("button") ?? [])].at(-1)?.focus({ preventScroll: true });
  }, [done]);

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
      <Sheet
        title="Bonus workout"
        onClose={onClose}
        // Two buttons, side by side at every width, on a solid footer: the routine above them is what the sheet is for.
        // Marking it done changes the words, never the height, so the list above does not move.
        footer={
          <div ref={footer} className="flex items-center gap-2">
            <Button className="min-w-0 flex-1 whitespace-nowrap !px-3 max-[359px]:!px-2 max-[359px]:!text-sm" onClick={() => setRunning(true)}>Start Workout</Button>
            {done ? (
              <div className="flex min-h-11 shrink-0 items-center justify-between gap-2 min-[360px]:gap-3">
                <p role="status" className="flex items-center gap-1.5 whitespace-nowrap pl-1 text-sm font-semibold text-link max-[359px]:gap-1 max-[359px]:pl-0 max-[359px]:text-caption"><Check size={16} strokeWidth={2.75} className="shrink-0" aria-hidden /> Marked Done</p>
                <Button variant="neutral" className="shrink-0 whitespace-nowrap !px-4 !text-sm max-[359px]:!px-3 max-[359px]:!text-caption !w-auto" onClick={() => onToggle(routine)}>Undo</Button>
              </div>
            ) : (
              <Button variant="neutral" className="shrink-0 whitespace-nowrap !px-4 !text-sm max-[359px]:!px-3 max-[359px]:!text-caption !w-auto" onClick={() => onToggle(routine)}>Mark Workout Done</Button>
            )}
          </div>
        }
      >
        <WorkoutSafetyNote className="mb-2" />
        <p className="mb-2 text-sm tabular-nums text-muted">Day {dayNumber} of 30 · optional extras</p>
        {/* Under 360px the four are one row that slides sideways, out to the sheet's edges, so the routine starts higher. */}
        <div className="mb-2 flex gap-1.5 overflow-x-auto overscroll-x-contain [scrollbar-width:none] max-[359px]:-mx-4 max-[359px]:px-4 min-[360px]:grid min-[360px]:grid-cols-4 [&::-webkit-scrollbar]:hidden">
          {labels.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={mode === id}
              aria-label={WORKOUT_MODE_LABELS[id]}
              onClick={() => changeMode(id)}
              className={`min-h-11 min-w-11 shrink-0 whitespace-nowrap rounded-full px-3 text-caption font-semibold min-[360px]:px-1 ${mode === id ? "bg-pale text-link shadow-[inset_0_0_0_1.5px_rgb(var(--action))]" : "btn-sheen border border-line text-ink"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <article className="surface-card rounded-card p-4">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">
            <span className="tabular-nums">{routine.durationMin}-min</span> {mode === "home" ? "no-gym circuit" : mode === "quick10" ? "walk/core" : "guided session"}
          </p>
          <h3 className="mt-1 font-serif text-lg font-medium tracking-[-0.03em]">{routine.title}</h3>
          <p className="mt-0.5 text-sm text-muted">
            Warm-up: {routine.warmup} <span className="block tabular-nums">~{routine.estKcal} kcal estimated</span>
          </p>
          <ol className="mt-2 space-y-1">
            {routine.moves.map((move, index) => (
              // By place, so Swap keeps its button, and the focus on it, when the exercise changes.
              <li key={index} className="flex items-center justify-between gap-2">
                <span className="min-w-0">
                  <span id={`${uid}-move-${index}`} className="block truncate text-sm font-medium">{move.name}</span>
                  <span className="block text-caption tabular-nums text-muted">{moveTargetLabel(move)}</span>
                </span>
                <button
                  type="button"
                  id={`${uid}-swap-${index}`}
                  aria-labelledby={`${uid}-swap-${index} ${uid}-move-${index}`}
                  className="min-h-11 min-w-11 shrink-0 rounded-full border border-line px-3 text-sm font-semibold text-action"
                  onClick={() => setRoutine((cur) => swapExercise(cur, index))}
                >
                  Swap
                </button>
              </li>
            ))}
          </ol>
        </article>
        <p className="mt-2 text-sm text-muted">
          Walks count, and you can mark this done after your own workout. Skipping extras is always fine.
        </p>
      </Sheet>
  );
}
