"use client";

import Link from "next/link";
import { Dumbbell } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { formatShortDate } from "@/lib/dates";
import { WORKOUT_MODE_LABELS, workoutStats, type WorkoutLog } from "@/lib/logic/workouts";

export function WorkoutHistory({ logs, today }: { logs: readonly WorkoutLog[]; today: string }) {
  const stats = workoutStats(logs, today);
  // Workouts are optional, so a count of nothing is left out.
  const line = [stats.weekCount > 0 && `${stats.weekCount} this week`, stats.streak > 1 && `${stats.streak} days in a row`].filter(Boolean).join(" · ");
  return (
    <Card>
      <h2 className="card-title">Workouts</h2>
      {stats.freshStart ? (
        <>
          <p className="mt-1 text-sm text-muted">Bonus workouts are always optional.</p>
          <Link href="/today" className="-mb-2 mt-1 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-action transition-transform duration-press active:scale-[0.978]">
            <Dumbbell size={16} strokeWidth={1.75} aria-hidden /> Open today’s bonus workout
          </Link>
        </>
      ) : (
        <p className="mt-1 text-sm tabular-nums text-muted">
          {line || "Bonus workouts are always optional."}
        </p>
      )}
      {stats.recent.length > 0 && (
        <ul className="mt-3 divide-y divide-line">
          {stats.recent.map((row) => (
            <li key={row.id} className="flex min-h-11 items-center justify-between gap-3 py-2">
              <span className="min-w-0">
                <span className="block truncate font-medium">{row.title}</span>
                <span className="block text-micro text-muted">{formatShortDate(row.date)} · {WORKOUT_MODE_LABELS[row.mode]}</span>
              </span>
              <span className="shrink-0 text-right text-micro tabular-nums text-muted">
                {Math.round(row.durationSec / 60)} min · ~{row.estKcal} kcal
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
