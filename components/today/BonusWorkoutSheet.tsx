"use client";

import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { bonusWorkoutsForDay, type BonusWorkoutRoutine } from "@/lib/bonusWorkout";

function RoutineCard({ routine, kicker }: { routine: BonusWorkoutRoutine; kicker: string }) {
  return (
    <article className="surface-card rounded-card p-4">
      <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">{kicker}</p>
      <h3 className="mt-1 font-serif text-lg font-medium tracking-[-0.03em]">{routine.title}</h3>
      <p className="mt-0.5 text-sm text-muted">
        {routine.durationMin} min · {routine.equipment === "none" ? "No equipment" : "Dumbbells or machines"}
      </p>
      <ol className="mt-2.5 space-y-1.5">
        {routine.moves.map((move) => (
          <li key={move.name} className="flex items-start justify-between gap-3 text-[14px] leading-snug">
            <span className="font-medium">{move.name}</span>
            <span className="shrink-0 text-right text-[13px] tabular-nums text-muted">{move.detail}</span>
          </li>
        ))}
      </ol>
    </article>
  );
}

export function BonusWorkoutSheet({
  dayNumber,
  done,
  onToggle,
  onClose,
}: {
  dayNumber: number;
  done: boolean;
  onToggle: () => void;
  onClose: () => void;
}) {
  const { noGym, gym } = bonusWorkoutsForDay(dayNumber);

  return (
    <Sheet title="Bonus workout" onClose={onClose}>
      <p className="mb-3 text-sm text-muted">Day {dayNumber} of 30 · optional extras</p>
      <div className="space-y-3">
        <RoutineCard routine={noGym} kicker="Option 1 · 15-min no-gym circuit" />
        <RoutineCard routine={gym} kicker="Option 2 · 20-min quick gym" />
      </div>
      <div className="sticky bottom-0 -mx-4 mt-3 border-t border-white/70 bg-[rgb(255_255_255_/_0.86)] px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-3 shadow-[0_-8px_24px_rgb(15_23_42_/_0.06)] [-webkit-backdrop-filter:blur(16px)_saturate(1.4)] [backdrop-filter:blur(16px)_saturate(1.4)]">
        <p className="mb-3 text-sm text-muted">
          Walks count, and you can mark this done after your own workout. Skipping extras never breaks your streak.
        </p>
        <Button variant={done ? "outline" : "primary"} onClick={onToggle}>
          {done ? "Undo" : "Mark Workout Done"}
        </Button>
        {done && <p className="mt-2 text-center text-sm font-semibold text-action">Marked Done</p>}
      </div>
    </Sheet>
  );
}
