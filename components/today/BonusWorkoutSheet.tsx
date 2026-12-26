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
      <ol className="mt-3 space-y-2">
        {routine.moves.map((move) => (
          <li key={move.name} className="flex items-start justify-between gap-3 text-[15px]">
            <span className="font-medium">{move.name}</span>
            <span className="shrink-0 text-right text-sm tabular-nums text-muted">{move.detail}</span>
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
      <p className="mt-3 text-sm text-muted">
        Walks count, and you can mark this done after your own workout. Skipping extras never breaks your streak.
      </p>
      <Button className="mt-4" variant={done ? "outline" : "primary"} onClick={onToggle}>
        {done ? "Undo" : "Mark Workout Done"}
      </Button>
      {done && <p className="mt-2 text-center text-sm font-semibold text-action">Marked Done</p>}
    </Sheet>
  );
}
