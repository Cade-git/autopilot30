"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import type { WeightPoint } from "@/lib/calc";
import { formatShortDate } from "@/lib/dates";
import type { UnitSystem } from "@/lib/types";
import { reloadIfOutdated } from "@/lib/update";
import { formatWeight, toDisplayWeight, weightUnit } from "@/lib/units";
import type { ChartRow } from "./WeightChartPlot";

const WeightChartPlot = dynamic(
  () => import("./WeightChartPlot").then((m) => m.WeightChartPlot).catch(() => {
    void reloadIfOutdated();
    return NoChart;
  }),
  // The card keeps its shape while the drawing code arrives, instead of showing a hole.
  { ssr: false, loading: () => <div className="h-full animate-pulse rounded-inner bg-inset" role="status" aria-label="Loading" /> },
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

/**
 * What the chart shows, in a sentence, for someone who cannot see it. Only what was logged: no goal, nothing ahead.
 */
export function weightChartSummary(points: WeightPoint[], units: UnitSystem): string {
  const logged = points.filter((p): p is WeightPoint & { weightKg: number } => p.weightKg !== null);
  if (!logged.length) return "No weigh-ins yet.";
  const last = logged[logged.length - 1];
  const latest = `Latest weigh-in ${formatWeight(last.weightKg, units)} on ${formatShortDate(last.date)}.`;
  if (logged.length === 1) return `Weight chart. 1 weigh-in. ${latest}`;
  const average = points.flatMap((p) => (p.avgKg === null ? [] : [p.avgKg])).at(-1);
  return [
    `Weight chart. ${logged.length} weigh-ins from ${formatShortDate(logged[0].date)} to ${formatShortDate(last.date)}.`,
    latest,
    ...(average === undefined ? [] : [`7-day average ${formatWeight(average, units)}.`]),
  ].join(" ");
}

/** Before the first weigh-in: where the first dot will go. A level row, because nothing is promised. */
function FirstDot() {
  return (
    <svg viewBox="0 0 240 56" className="h-14 w-full max-w-60 text-disabled [@media(max-height:600px)]:hidden" fill="none" aria-hidden>
      <path d="M8 28h224" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2 7" strokeLinecap="round" />
      <circle cx="28" cy="28" r="11" className="fill-pale" />
      <circle cx="28" cy="28" r="5.5" className="fill-accent" />
      {[80, 132, 184].map((x) => <circle key={x} cx={x} cy="28" r="4.5" className="fill-surface" stroke="currentColor" strokeWidth="1.5" />)}
    </svg>
  );
}

export function WeightChart({ points, goalKg, units }: Props) {
  const weighIns = points.flatMap((p) => (p.weightKg === null ? [] : [p.weightKg]));
  if (weighIns.length === 0) {
    const copy = weightChartCopy(0);
    return (
      // On the shortest phones the drawing steps aside, so the one button on the screen opens above the tab bar.
      <Card className="flex flex-col items-center px-5 py-6 text-center [@media(max-height:600px)]:px-3 [@media(max-height:600px)]:py-3">
        <FirstDot />
        <h2 className="card-title mt-2 text-balance [@media(max-height:600px)]:mt-0 [@media(max-height:600px)]:text-callout">{copy.title}</h2>
        <p className="mt-1.5 max-w-[30ch] text-balance text-sm leading-snug text-muted [@media(max-height:600px)]:mt-1 [@media(max-height:600px)]:max-w-none">{copy.body}</p>
        <div className="mt-4 w-full max-w-xs [@media(max-height:600px)]:mt-2.5">
          <Link href="/today#weigh-in" className={`${buttonClass("outline", "md")} w-full`}>Log a weigh-in</Link>
        </div>
      </Card>
    );
  }

  const show = (kg: number | null) => (kg === null ? null : toDisplayWeight(kg, units));
  // One weigh-in is one dot. Its "average" is the same number, and drawing it too would put a second mark on the
  // chart that the key under the title does not explain.
  const single = weighIns.length === 1;
  const data: ChartRow[] = points.map((p) => ({ date: p.date, weight: show(p.weightKg), avg: single ? null : show(p.avgKg) }));
  const goalNear = Math.min(...weighIns) - goalKg <= GOAL_LINE_MAX_GAP_KG && goalKg - Math.max(...weighIns) <= GOAL_LINE_MAX_GAP_KG;
  const shown = [...weighIns, ...(goalNear ? [goalKg] : [])].map((kg) => toDisplayWeight(kg, units));
  const domain: [number, number] = [Math.floor(Math.min(...shown) - 0.5), Math.ceil(Math.max(...shown) + 0.5)];

  return (
    <Card>
      <h2 className="card-title">{single ? "Your trend starts here" : `Weight trend (${weightUnit(units)})`}</h2>
      {single && (
        <p className="mt-1 text-sm text-muted">Add tomorrow&apos;s weigh-in to see the line.</p>
      )}
      <div className="mb-3 mt-2 flex flex-wrap gap-x-4 gap-y-1 text-micro text-muted">
        <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-muted" /> Daily weigh-in</span>
        {!single && <span className="flex items-center gap-1.5"><span className="h-[3px] w-4 rounded-full bg-brand" /> 7-day average</span>}
        <span className="flex items-center gap-1.5">
          {goalNear && <span className="w-4 border-t-2 border-dashed border-streak" />} Goal {formatWeight(goalKg, units)}
        </span>
      </div>
      {/* One sentence for a screen reader. The drawing itself is for the eye and the finger. */}
      <div className={single ? "h-32" : "h-56"} role="img" aria-label={weightChartSummary(points, units)}>
        <WeightChartPlot data={data} domain={domain} goal={goalNear ? toDisplayWeight(goalKg, units) : null} unit={weightUnit(units)} />
      </div>
    </Card>
  );
}
