"use client";

import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { TooltipContentProps } from "recharts";
import { formatShortDate } from "@/lib/dates";

export interface ChartRow {
  date: string;
  weight: number | null;
  avg: number | null;
}

/** The drawing itself. It brings the chart library, so WeightChart loads it only when there is a weigh-in. */
export function WeightChartPlot({ data, domain, goal, unit }: { data: ChartRow[]; domain: [number, number]; goal: number | null; unit: string }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      {/* No keyboard layer: it draws a focus box on every tap, and the card already gives a screen reader the summary. */}
      <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }} accessibilityLayer={false}>
        <CartesianGrid vertical={false} stroke="rgb(var(--line))" />
        <XAxis dataKey="date" tickFormatter={formatShortDate} tick={{ fontSize: 12, fill: "rgb(var(--muted))" }} tickLine={false} axisLine={false} minTickGap={24} padding={{ left: 8, right: 8 }} />
        <YAxis domain={domain} allowDecimals={false} width={36} tick={{ fontSize: 12, fill: "rgb(var(--muted))" }} tickLine={false} axisLine={false} />
        <Tooltip content={(props: TooltipContentProps) => <ChartTooltip {...props} unit={unit} />} cursor={{ stroke: "rgb(var(--disabled))" }} />
        {goal !== null && <ReferenceLine y={goal} stroke="rgb(var(--streak))" strokeDasharray="6 4" />}
        <Line dataKey="weight" stroke="none" dot={{ r: 4, fill: "rgb(var(--muted))", stroke: "none" }} activeDot={{ r: 5, fill: "rgb(var(--muted))" }} isAnimationActive={false} />
        <Line dataKey="avg" type="monotone" connectNulls stroke="rgb(var(--accent))" strokeWidth={2.5} strokeLinecap="round" dot={false} activeDot={{ r: 5, fill: "rgb(var(--accent))" }} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}

/** What the two numbers under a finger say. Each carries its unit: the card's title may be off the screen. */
export const tooltipLines = (row: Pick<ChartRow, "weight" | "avg">, unit: string): string[] => [
  ...(row.weight === null ? [] : [`Weigh-in ${row.weight.toFixed(1)} ${unit}`]),
  ...(row.avg === null ? [] : [`7-day average ${row.avg.toFixed(1)} ${unit}`]),
];

function ChartTooltip({ active, payload, unit }: TooltipContentProps & { unit: string }) {
  const row = payload?.[0]?.payload as ChartRow | undefined;
  if (!active || !row) return null;
  return (
    <div className="rounded-control bg-ink px-3 py-2 text-micro text-white shadow-float">
      <p className="font-semibold">{formatShortDate(row.date)}</p>
      {tooltipLines(row, unit).map((line) => <p key={line} className="tabular-nums">{line}</p>)}
    </div>
  );
}
