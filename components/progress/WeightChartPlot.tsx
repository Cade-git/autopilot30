"use client";

import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { TooltipContentProps } from "recharts";
import { formatShortDate } from "@/lib/dates";

export interface ChartRow {
  date: string;
  weight: number | null;
  avg: number | null;
}

const CHART_HEIGHT = 224;

export default function WeightChartPlot({
  data,
  domain,
  goalNear,
  goalShown,
}: {
  data: ChartRow[];
  domain: [number, number];
  goalNear: boolean;
  goalShown: number;
}) {
  return (
    <div className="h-56">
      <ResponsiveContainer
        width="100%"
        height={CHART_HEIGHT}
        debounce={50}
        initialDimension={{ width: 320, height: CHART_HEIGHT }}
      >
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="rgb(var(--line))" />
          <XAxis dataKey="date" tickFormatter={formatShortDate} tick={{ fontSize: 12, fill: "rgb(var(--muted))" }} tickLine={false} axisLine={false} minTickGap={24} padding={{ left: 8, right: 8 }} />
          <YAxis domain={domain} allowDecimals={false} width={36} tick={{ fontSize: 12, fill: "rgb(var(--muted))" }} tickLine={false} axisLine={false} />
          <Tooltip content={ChartTooltip} cursor={{ stroke: "rgb(var(--disabled))" }} isAnimationActive={false} />
          {goalNear && <ReferenceLine y={goalShown} stroke="rgb(var(--streak))" strokeDasharray="6 4" />}
          <Line dataKey="weight" stroke="none" dot={{ r: 4, fill: "rgb(var(--detail))", stroke: "none" }} activeDot={{ r: 5, fill: "rgb(var(--detail))" }} isAnimationActive={false} />
          <Line dataKey="avg" type="monotone" connectNulls stroke="rgb(var(--accent))" strokeWidth={2.5} strokeLinecap="round" dot={false} activeDot={{ r: 5, fill: "rgb(var(--accent))" }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function ChartTooltip({ active, payload }: TooltipContentProps) {
  const row = payload?.[0]?.payload as ChartRow | undefined;
  if (!active || !row) return null;
  return (
    <div className="rounded-control bg-ink px-3 py-2 text-xs text-white shadow-phone">
      <p className="font-semibold">{formatShortDate(row.date)}</p>
      {row.weight !== null && <p className="tabular-nums">Weigh-in {row.weight.toFixed(1)}</p>}
      {row.avg !== null && <p className="tabular-nums">7-day average {row.avg.toFixed(1)}</p>}
    </div>
  );
}
