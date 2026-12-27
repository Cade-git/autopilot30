"use client";

import Link from "next/link";
import { Droplets } from "lucide-react";
import { buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { formatWaterAmount, hydrationSummary, type WaterUnit } from "@/lib/logic/water";
import type { DailyLog } from "@/lib/types";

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
  return (
    <Card className="rounded-[22px]">
      <h2 className="card-title">Hydration</h2>
      {summary.freshStart ? (
        <div className="mt-2 space-y-3">
          <p className="text-sm text-muted">Fresh start. Log a glass whenever you want — there is no catch-up.</p>
          <Link href="/today" className={`${buttonClass("outline", "md")} w-full`}>
            <Droplets size={16} aria-hidden /> Log water on Today
          </Link>
        </div>
      ) : (
        <>
          <p className="mt-1 text-sm tabular-nums text-muted">
            {summary.daysMet} of 7 days at target · {summary.streak}-day streak
            {summary.averageOz ? ` · avg ${formatWaterAmount(summary.averageOz, unit)}` : ""}
          </p>
          <div className="mt-3 grid grid-cols-7 gap-1">
            {summary.days.map((day) => (
              <div key={day.date} className="text-center">
                <div className="mx-auto flex h-16 w-full max-w-8 items-end overflow-hidden rounded-full bg-inset">
                  <div
                    className={`h-full w-full origin-bottom rounded-full transition-transform duration-300 ${day.met ? "bg-accent" : day.oz > 0 ? "bg-brand-bright" : "bg-transparent"}`}
                    style={{ transform: `scaleY(${Math.max(day.oz > 0 ? 0.12 : 0, Math.min(1, day.oz / Math.max(targetOz, 1)))})` }}
                  />
                </div>
                <p className="mt-1 text-[10px] tabular-nums text-muted">{day.date.slice(8)}</p>
              </div>
            ))}
          </div>
        </>
      )}
    </Card>
  );
}
