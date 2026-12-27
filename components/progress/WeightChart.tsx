"use client";

import Link from "next/link";
import { Scale } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { PointerEvent } from "react";
import { buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Segmented } from "@/components/ui/Segmented";
import { formatShortDate, formatYearDate } from "@/lib/dates";
import type { Projection } from "@/lib/progress";
import { dateTicks, niceTicks, trendData } from "@/lib/trendChart";
import type { TrendPoint, TrendView } from "@/lib/trendChart";
import type { DailyLog, UnitSystem } from "@/lib/types";
import { formatWeight, toDisplayWeight, weightUnit } from "@/lib/units";

interface Props {
  logs: Record<string, DailyLog>;
  startDate: string;
  today: string;
  goalKg: number;
  units: UnitSystem;
  projection: Projection;
  sample: boolean;
}

const HEIGHT = 232;
const PAD = { top: 14, right: 14, bottom: 26, left: 36 };
/** Further away than this, the goal line would squash the recent trend flat. */
const GOAL_NEAR_KG = 3;

export function WeightChart({ logs, startDate, today, goalKg, units, projection, sample }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(326);
  const [chosen, setChosen] = useState<TrendView>("recent");
  const [picked, setPicked] = useState<number | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watch = new ResizeObserver(([entry]) => setWidth(Math.max(240, Math.round(entry.contentRect.width))));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const weighIns = Object.values(logs).filter((l) => l.date <= today && l.weightKg !== undefined).length;
  const view: TrendView = weighIns < 2 ? "goal" : chosen;
  const { start, end, points, hasGoalView } = trendData(logs, startDate, today, goalKg, projection, view);
  const drawable = points.length > 1 && (weighIns >= 2 || projection.kind === "date");

  const show = (kg: number) => toDisplayWeight(kg, units);
  const drawn = points.flatMap((p) => [p.weightKg, p.avgKg, p.projectedKg].filter((v) => v !== null));
  const low = Math.min(...drawn);
  const goalShown = drawn.length > 0 && Math.abs(low - goalKg) <= (view === "goal" ? Infinity : GOAL_NEAR_KG);
  const values = (goalShown ? [...drawn, goalKg] : drawn).map(show);
  const ticks = drawable ? niceTicks(Math.min(...values), Math.max(...values)) : [0, 1];

  const inner = width - PAD.left - PAD.right;
  const plotBottom = HEIGHT - PAD.bottom;
  const x = (i: number) => PAD.left + (i / Math.max(points.length - 1, 1)) * inner;
  const y = (kg: number) => PAD.top + ((ticks.at(-1)! - show(kg)) / (ticks.at(-1)! - ticks[0])) * (plotBottom - PAD.top);
  const line = (key: "avgKg" | "projectedKg") =>
    points.flatMap((p, i) => (p[key] === null ? [] : [`${x(i).toFixed(1)},${y(p[key]).toFixed(1)}`]));
  const average = line("avgKg");
  const projected = line("projectedKg");
  const days = dateTicks(start, end, width > 520 ? 6 : 4);
  const dayIndex = new Map(points.map((p, i) => [p.date, i]));

  function pick(e: PointerEvent<SVGSVGElement>) {
    const at = ((e.clientX - e.currentTarget.getBoundingClientRect().left - PAD.left) / inner) * (points.length - 1);
    let best: number | null = null;
    points.forEach((p, i) => {
      if (p.weightKg === null && p.avgKg === null && p.projectedKg === null) return;
      if (best === null || Math.abs(i - at) < Math.abs(best - at)) best = i;
    });
    setPicked(best);
  }

  const active = picked === null ? undefined : points[picked];
  const rows = points.filter((p) => p.weightKg !== null).reverse();
  const summary = `Weight trend from ${formatShortDate(start)}. ${weighIns} weigh-ins, now ${formatWeight(projection.currentKg, units)}, goal ${formatWeight(goalKg, units)}${projection.kind === "date" ? `, projected around ${formatYearDate(projection.date, today)}` : ""}.`;

  return (
    <Card>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="card-title">Weight trend</h2>
        <span className="shrink-0 text-sm text-muted">{sample ? "Sample data" : weightUnit(units)}</span>
      </div>
      {weighIns >= 2 && hasGoalView && (
        <Segmented label="Chart range" options={[["recent", "Recent"], ["goal", "To goal"]]} value={view} onChange={(v) => { setChosen(v); setPicked(null); }} className="mt-3" />
      )}
      <div ref={box} className="relative mt-3">
        {drawable ? (
          <>
            <svg
              width={width} height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`} role="img" aria-label={summary}
              className="block max-w-full touch-pan-y select-none"
              onPointerDown={pick} onPointerMove={pick} onPointerLeave={() => setPicked(null)} onPointerCancel={() => setPicked(null)}
            >
              <defs>
                <linearGradient id="trend-fill" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0" stopColor="rgb(var(--accent))" stopOpacity="0.16" />
                  <stop offset="1" stopColor="rgb(var(--accent))" stopOpacity="0" />
                </linearGradient>
              </defs>
              {ticks.map((t) => {
                const ty = PAD.top + ((ticks.at(-1)! - t) / (ticks.at(-1)! - ticks[0])) * (plotBottom - PAD.top);
                return (
                  <g key={t}>
                    <line x1={PAD.left} x2={width - PAD.right} y1={ty} y2={ty} stroke="rgb(var(--line))" />
                    <text x={PAD.left - 8} y={ty + 4} textAnchor="end" className="fill-muted text-[12px] tabular-nums">{t}</text>
                  </g>
                );
              })}
              {days.map((d, i) => (
                <text key={d} x={x(dayIndex.get(d)!)} y={HEIGHT - 6} textAnchor={i === 0 ? "start" : i === days.length - 1 ? "end" : "middle"} className="fill-muted text-[12px]">{formatShortDate(d)}</text>
              ))}
              {goalShown && <line x1={PAD.left} x2={width - PAD.right} y1={y(goalKg)} y2={y(goalKg)} stroke="rgb(var(--detail))" strokeWidth={1.5} />}
              {average.length > 1 && (
                <>
                  <polygon fill="url(#trend-fill)" points={`${average[0].split(",")[0]},${plotBottom} ${average.join(" ")} ${average.at(-1)!.split(",")[0]},${plotBottom}`} />
                  <polyline fill="none" stroke="rgb(var(--accent))" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" points={average.join(" ")} />
                </>
              )}
              {projected.length > 1 && <polyline fill="none" stroke="rgb(var(--accent))" strokeWidth={2} strokeLinecap="round" strokeDasharray="2 6" points={projected.join(" ")} />}
              {points.map((p, i) => p.weightKg !== null && <circle key={p.date} cx={x(i)} cy={y(p.weightKg)} r={points.length > 90 ? 2.5 : 4} fill="rgb(var(--detail))" stroke="rgb(var(--surface))" strokeWidth={1.5} />)}
              {projection.kind === "date" && end === projection.date && <circle cx={x(points.length - 1)} cy={y(goalKg)} r={5} fill="rgb(var(--surface))" stroke="rgb(var(--accent))" strokeWidth={2.5} />}
              {active && (
                <g>
                  <line x1={x(picked!)} x2={x(picked!)} y1={PAD.top} y2={plotBottom} stroke="rgb(var(--disabled))" />
                  <circle cx={x(picked!)} cy={y((active.avgKg ?? active.projectedKg ?? active.weightKg)!)} r={5} fill="rgb(var(--accent))" stroke="rgb(var(--surface))" strokeWidth={2} />
                </g>
              )}
            </svg>
            {active && <Readout point={active} left={x(picked!)} width={width} units={units} today={today} />}
          </>
        ) : (
          <EmptyState
            icon={<Scale size={22} />}
            title="Your trend starts with a weigh-in"
            body={weighIns === 0 ? "Log this morning’s weight on Today. After a few mornings, the 7-day line appears here." : "One weigh-in is saved. Log another morning and the trend line will show up."}
            action={<Link href="/today#weigh-in" className={`${buttonClass("outline", "md")} w-full`}>Log a weigh-in</Link>}
          />
        )}
      </div>
      {drawable && (
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted">
          {weighIns > 0 && <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-detail" /> Weigh-in</span>}
          {average.length > 1 && <span className="flex items-center gap-1.5"><span className="h-[3px] w-4 rounded-full bg-accent" /> 7-day average</span>}
          {projected.length > 1 && <span className="flex items-center gap-1.5"><span className="w-4 border-t-2 border-dotted border-accent" /> Projected</span>}
          <span className="flex items-center gap-1.5">{goalShown && <span className="h-0.5 w-4 bg-detail" />} Goal {formatWeight(goalKg, units)}</span>
        </div>
      )}
      {drawable && weighIns < 2 && <p className="mt-2 text-sm text-muted">Weigh in for a few mornings and your real trend appears here.</p>}
      {rows.length > 1 && (
        <details className="mt-1">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium text-link">See the numbers</summary>
          <table className="w-full text-sm tabular-nums">
            <thead><tr className="text-left text-muted"><th className="py-1.5 font-medium">Date</th><th className="py-1.5 text-right font-medium">Weigh-in</th><th className="py-1.5 text-right font-medium">7-day average</th></tr></thead>
            <tbody className="divide-y divide-line">
              {rows.map((p) => (
                <tr key={p.date}><td className="py-2">{formatShortDate(p.date)}</td><td className="py-2 text-right">{formatWeight(p.weightKg!, units)}</td><td className="py-2 text-right">{p.avgKg === null ? "" : formatWeight(p.avgKg, units)}</td></tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </Card>
  );
}

const READOUT = 156;

function Readout({ point, left, width, units, today }: { point: TrendPoint; left: number; width: number; units: UnitSystem; today: string }) {
  const at = Math.min(Math.max(left - READOUT / 2, 0), width - READOUT);
  return (
    <div className="pointer-events-none absolute top-0 rounded-control bg-ink px-3 py-2 text-xs tabular-nums text-white shadow-phone" style={{ left: at, width: READOUT }}>
      <p className="font-semibold">{formatYearDate(point.date, today)}</p>
      {point.weightKg !== null && <p>Weigh-in {formatWeight(point.weightKg, units)}</p>}
      {point.avgKg !== null && <p>Average {formatWeight(point.avgKg, units)}</p>}
      {point.avgKg === null && point.projectedKg !== null && <p>Projected {formatWeight(point.projectedKg, units)}</p>}
    </div>
  );
}
