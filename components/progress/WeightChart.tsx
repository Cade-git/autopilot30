"use client";

import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { TooltipContentProps } from "recharts";
import Link from "next/link";
import { Scale } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import type { WeightPoint } from "@/lib/calc";
import { formatShortDate } from "@/lib/dates";
import type { UnitSystem } from "@/lib/types";
import { formatWeight, toDisplayWeight, weightUnit } from "@/lib/units";

interface Props {
  points: WeightPoint[];
  goalKg: number;
  units: UnitSystem;
}

interface Row {
  date: string;
  weight: number | null;
  avg: number | null;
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
  const reduce = useReducedMotion();
  const weighIns = points.flatMap((p) => (p.weightKg === null ? [] : [p.weightKg]));
  if (weighIns.length === 0) {
    return (
      <EmptyState
        icon={<Scale size={24} strokeWidth={1.75} />}
        title="Your trend starts with a weigh-in"
        body="Log this morning’s weight on Today. After a few mornings, the 7-day line appears here."
        action={<Link href="/today#weigh-in" className={`${buttonClass("outline", "md")} w-full`}>Log a weigh-in</Link>}
      />
    );
  }

  const show = (kg: number | null) => (kg === null ? null : toDisplayWeight(kg, units));
  const data: Row[] = points.map((p) => ({ date: p.date, weight: show(p.weightKg), avg: show(p.avgKg) }));
  const goalNear = Math.min(...weighIns) - goalKg <= GOAL_LINE_MAX_GAP_KG && goalKg - Math.max(...weighIns) <= GOAL_LINE_MAX_GAP_KG;
  const shown = [...weighIns, ...(goalNear ? [goalKg] : [])].map((kg) => toDisplayWeight(kg, units));
  const domain = [Math.floor(Math.min(...shown) - 0.5), Math.ceil(Math.max(...shown) + 0.5)];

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
      <div className="h-60">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="avg-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="rgb(0 122 255 / 0.16)" />
                <stop offset="100%" stopColor="rgb(0 122 255 / 0)" />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="rgb(var(--line))" strokeDasharray="2 4" />
            <XAxis dataKey="date" tickFormatter={formatShortDate} tick={{ fontSize: 12, fill: "rgb(var(--muted))" }} tickLine={false} axisLine={false} minTickGap={24} padding={{ left: 8, right: 8 }} />
            <YAxis domain={domain} allowDecimals={false} width={36} tick={{ fontSize: 12, fill: "rgb(var(--muted))" }} tickLine={false} axisLine={false} />
            <Tooltip content={ChartTooltip} cursor={{ stroke: "rgb(var(--disabled))" }} />
            {goalNear && (
              <ReferenceLine
                y={toDisplayWeight(goalKg, units)}
                stroke="rgb(var(--streak))"
                strokeDasharray="6 4"
                label={{ value: `Goal ${formatWeight(goalKg, units)}`, position: "right", fill: "rgb(var(--streak-dark))", fontSize: 12 }}
              />
            )}
            <Area dataKey="avg" type="monotone" connectNulls fill="url(#avg-fill)" stroke="none" isAnimationActive={!reduce} animationDuration={900} />
            <Line dataKey="weight" stroke="none" dot={{ r: 3.5, fill: "rgb(var(--detail))", stroke: "none" }} activeDot={{ r: 5, fill: "rgb(var(--detail))" }} isAnimationActive={false} />
            <Line dataKey="avg" type="monotone" connectNulls stroke="rgb(var(--accent))" strokeWidth={3} strokeLinecap="round" dot={false} activeDot={{ r: 5, fill: "rgb(var(--accent))" }} isAnimationActive={!reduce} animationDuration={900} animationEasing="ease-out" />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

function ChartTooltip({ active, payload }: TooltipContentProps) {
  const row = payload?.[0]?.payload as Row | undefined;
  if (!active || !row) return null;
  return (
    <div className="glass rounded-[14px] px-3 py-2 text-[12px] text-ink">
      <p className="font-semibold">{formatShortDate(row.date)}</p>
      {row.weight !== null && <p className="tabular-nums">Weigh-in {row.weight.toFixed(1)}</p>}
      {row.avg !== null && <p className="tabular-nums">7-day average {row.avg.toFixed(1)}</p>}
    </div>
  );
}
