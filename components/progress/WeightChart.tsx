"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { Scale } from "lucide-react";
import { buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import type { WeightPoint } from "@/lib/calc";
import type { UnitSystem } from "@/lib/types";
import { reloadIfOutdated } from "@/lib/update";
import { formatWeight, toDisplayWeight, weightUnit } from "@/lib/units";
import type { ChartRow } from "./WeightChartPlot";

const WeightChartPlot = dynamic(
  () => import("./WeightChartPlot").then((m) => m.WeightChartPlot).catch(() => {
    void reloadIfOutdated();
    return NoChart;
  }),
  { ssr: false },
);

/** The chart's code could not be fetched, which happens the first time without a connection. */
function NoChart() {
  return <p className="grid h-full place-items-center text-center text-sm text-muted">The chart opens when you have a connection.</p>;
}

interface Props {
  points: WeightPoint[];
  goalKg: number;
  units: UnitSystem;
}

/** Beyond this distance the goal line would squash the trend flat, so it is written out instead. */
const GOAL_LINE_MAX_GAP_KG = 3;

export function weightChartCopy(weighInCount: number): { title: string; body: string | null; showPoint: boolean } {
  if (weighInCount <= 0) {
    return {
      title: "Your trend starts with a weigh-in",
      body: "Log this morning’s weight on Today. After a few mornings, the 7-day line appears here.",
      showPoint: false,
    };
  }
  if (weighInCount === 1) {
    return {
      title: "Your trend starts here",
      body: "Add tomorrow's weigh-in to see the line.",
      showPoint: true,
    };
  }
  return { title: "Weight trend", body: null, showPoint: true };
}

export function WeightChart({ points, goalKg, units }: Props) {
  const weighIns = points.flatMap((p) => (p.weightKg === null ? [] : [p.weightKg]));
  if (weighIns.length === 0) {
    return (
      <EmptyState
        icon={<Scale size={22} />}
        title="Your trend starts with a weigh-in"
        body="Log this morning’s weight on Today. After a few mornings, the 7-day line appears here."
        action={<Link href="/today#weigh-in" className={`${buttonClass("outline", "md")} w-full`}>Log a weigh-in</Link>}
      />
    );
  }

  const show = (kg: number | null) => (kg === null ? null : toDisplayWeight(kg, units));
  const data: ChartRow[] = points.map((p) => ({ date: p.date, weight: show(p.weightKg), avg: show(p.avgKg) }));
  const goalNear = Math.min(...weighIns) - goalKg <= GOAL_LINE_MAX_GAP_KG && goalKg - Math.max(...weighIns) <= GOAL_LINE_MAX_GAP_KG;
  const shown = [...weighIns, ...(goalNear ? [goalKg] : [])].map((kg) => toDisplayWeight(kg, units));
  const domain: [number, number] = [Math.floor(Math.min(...shown) - 0.5), Math.ceil(Math.max(...shown) + 0.5)];

  return (
    <Card>
      <h2 className="card-title">{weighIns.length === 1 ? "Your trend starts here" : `Weight trend (${weightUnit(units)})`}</h2>
      {weighIns.length === 1 && (
        <p className="mt-1 text-sm text-muted">Add tomorrow&apos;s weigh-in to see the line.</p>
      )}
      <div className="mb-3 mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-dot" /> Daily weigh-in</span>
        {weighIns.length > 1 && <span className="flex items-center gap-1.5"><span className="h-[3px] w-4 rounded-full bg-brand" /> 7-day average</span>}
        <span className="flex items-center gap-1.5">
          {goalNear && <span className="w-4 border-t-2 border-dashed border-streak" />} Goal {formatWeight(goalKg, units)}
        </span>
      </div>
      <div className="h-56">
        <WeightChartPlot data={data} domain={domain} goal={goalNear ? toDisplayWeight(goalKg, units) : null} />
      </div>
    </Card>
  );
}
