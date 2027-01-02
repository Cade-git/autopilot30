"use client";

import Link from "next/link";
import { Droplets } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { weekdayOf } from "@/lib/dates";
import { formatWaterAmount, hydrationSummary, type HydrationSummary as Summary, type WaterUnit } from "@/lib/logic/water";
import type { DailyLog } from "@/lib/types";

/**
 * The week in one line. A count of nothing is left out: "0 of 7 days at target · 0 in a row" reads as a failing grade
 * next to water that was logged. Null when there is nothing worth a line.
 */
export function hydrationLine(summary: Pick<Summary, "daysMet" | "streak" | "averageOz">, unit: WaterUnit): string | null {
  const parts: string[] = [];
  if (summary.daysMet > 0) parts.push(`${summary.daysMet} of 7 days at target`);
  if (summary.streak > 0) parts.push(`${summary.streak} in a row`);
  if (summary.averageOz > 0) parts.push(`avg ${formatWaterAmount(summary.averageOz, unit)}`);
  return parts.length ? parts.join(" · ") : null;
}

export function HydrationSummary({
  logs,
  today,
  targetOz,
  unit,
}: {
  logs: Record<string, DailyLog>;
  today: string;
  targetOz: number;
  unit: WaterUnit;
}) {
  const summary = hydrationSummary(logs, today, targetOz);
  const line = hydrationLine(summary, unit);
  return (
    <Card>
      <h2 className="card-title">Hydration</h2>
      {summary.freshStart ? (
        <>
          <p className="mt-1 text-pretty text-sm text-muted">Log a glass whenever you want. There is no catch-up.</p>
          <Link href="/today" className="-mb-2 mt-1 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-action transition-transform duration-press active:scale-[0.978]">
            <Droplets size={16} strokeWidth={1.75} aria-hidden /> Log water on Today
          </Link>
        </>
      ) : (
        <>
          {line && <p className="mt-1 text-balance text-sm tabular-nums text-muted">{line}</p>}
          <ul className="mt-3 grid grid-cols-7 gap-1">
            {summary.days.map((day) => {
              const weekday = weekdayOf(day.date);
              return (
                <li key={day.date} className="text-center">
                  <div className="mx-auto flex h-16 w-full max-w-8 items-end overflow-hidden rounded-full bg-inset" aria-hidden>
                    <div
                      className={`w-full rounded-full transition-[height] duration-base ${day.met ? "bg-accent" : day.oz > 0 ? "bg-brand-bright" : "bg-transparent"}`}
                      style={{ height: `${Math.max(day.oz > 0 ? 12 : 0, Math.min(100, (day.oz / Math.max(targetOz, 1)) * 100))}%` }}
                    />
                  </div>
                  {/* The weekday, the way a calendar heads its columns. Today is heavier as well as darker. */}
                  <p className={`mt-1 text-micro ${day.date === today ? "font-bold text-ink" : "text-muted"}`} aria-hidden>{weekday.charAt(0)}</p>
                  <span className="sr-only">{weekday}: {formatWaterAmount(day.oz, unit)}{day.met ? ", target met" : ""}</span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Card>
  );
}
