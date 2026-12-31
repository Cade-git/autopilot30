"use client";

import Link from "next/link";
import { Dumbbell } from "lucide-react";
import { buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { WORKOUT_MODE_LABELS, workoutStats, type WorkoutLog } from "@/lib/logic/workouts";

export function WorkoutHistory({ logs, today }: { logs: readonly WorkoutLog[]; today: string }) {
  const stats = workoutStats(logs, today);
  return (
    <Card className="rounded-[22px]">
      <h2 className="card-title">Workouts</h2>
      {stats.freshStart ? (
        <div className="mt-2 space-y-3">
          <p className="text-sm text-muted">Fresh start. Bonus workouts are always optional.</p>
          <Link href="/today" className={`${buttonClass("outline", "md")} w-full`}>
            <Dumbbell size={16} aria-hidden /> Open today’s bonus workout
          </Link>
        </div>
      ) : (
        <p className="mt-1 text-sm tabular-nums text-muted">
          {stats.weekCount} this week · {stats.streak} {stats.streak === 1 ? "day" : "days"} in a row
        </p>
      )}
      {stats.recent.length > 0 && (
        <ul className="mt-3 divide-y divide-line">
          {stats.recent.map((row) => (
            <li key={row.id} className="flex min-h-11 items-center justify-between gap-3 py-2">
              <span className="min-w-0">
                <span className="block truncate font-medium">{row.title}</span>
                <span className="block text-xs text-muted">{row.date} · {WORKOUT_MODE_LABELS[row.mode]}</span>
              </span>
              <span className="shrink-0 text-right text-xs tabular-nums text-muted">
                {Math.round(row.durationSec / 60)} min · ~{row.estKcal} kcal
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
