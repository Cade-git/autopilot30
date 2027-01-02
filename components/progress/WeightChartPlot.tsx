"use client";

import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { formatShortDate } from "@/lib/dates";
import { dateTicks, smoothPath, valueTicks } from "@/lib/logic/chartScale";

export interface ChartRow {
  date: string;
  weight: number | null;
  avg: number | null;
}

const TOP = 8;
const RIGHT = 12;
const LEFT = 36;
/** Under the drawing, for the dates. */
const FOOT = 30;
/** Between the edge of the drawing and its first and last day. */
const INSET = 8;
const TIP_GAP = 12;

interface Props {
  data: ChartRow[];
  domain: [number, number];
  goal: number | null;
  unit: string;
}

/** The drawing itself, for the eye and the finger. The card around it says the same in one sentence. */
export function WeightChartPlot({ data, domain, goal, unit }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [at, setAt] = useState<number | null>(null);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const { clientWidth: width, clientHeight: height } = el;
      // A tab in the background has no size. The drawing keeps the one it had.
      if (width && height) setSize((old) => (old?.width === width && old.height === height ? old : { width, height }));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  // A finger leaves its day marked, until the next touch somewhere else.
  const open = at !== null;
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) setAt(null);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  const [low, high] = domain;
  const right = (size?.width ?? 0) - RIGHT;
  const bottom = (size?.height ?? 0) - FOOT;
  const inner = right - LEFT - 2 * INSET;
  // A single day sits in the middle.
  const x = (i: number) => LEFT + INSET + (data.length > 1 ? (i / (data.length - 1)) * inner : inner / 2);
  const y = (v: number) => bottom - ((v - low) / (high - low || 1)) * (bottom - TOP);

  const point = (e: PointerEvent<HTMLDivElement>) => {
    if (e.type === "pointermove" && e.pointerType === "touch" && !e.buttons) return;
    const { left } = e.currentTarget.getBoundingClientRect();
    const along = (e.clientX - left - LEFT - INSET) / (inner || 1);
    // The nearest day with something to say.
    const wanted = along * (data.length - 1);
    let best: number | null = null;
    data.forEach((row, i) => {
      if ((row.weight !== null || row.avg !== null) && (best === null || Math.abs(i - wanted) < Math.abs(best - wanted))) best = i;
    });
    setAt(best);
  };

  const row = at === null ? undefined : data[at];
  const trend = data.flatMap((d, i) => (d.avg === null ? [] : [{ x: x(i), y: y(d.avg) }]));

  return (
    <div
      ref={box}
      data-no-swipe=""
      className="relative size-full touch-pan-y select-none"
      onPointerDown={point}
      onPointerMove={point}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse") setAt(null);
      }}
    >
      {size && (
        <svg width={size.width} height={size.height} className="absolute inset-0 overflow-visible" aria-hidden>
          {valueTicks(domain).map((v) => (
            <g key={v}>
              <line x1={LEFT} x2={right} y1={y(v)} y2={y(v)} stroke="rgb(var(--line))" />
              <text x={LEFT - 8} y={y(v)} dy="0.355em" textAnchor="end" fontSize="12" fill="rgb(var(--muted))" className="tabular-nums">{v}</text>
            </g>
          ))}
          {dateTicks(data.length, inner).map((i) => (
            <text key={data[i].date} x={x(i)} y={bottom + 19} textAnchor={data.length > 1 && i === data.length - 1 ? "end" : "middle"} dx={data.length > 1 && i === data.length - 1 ? INSET + RIGHT : 0} fontSize="12" fill="rgb(var(--muted))">{formatShortDate(data[i].date)}</text>
          ))}
          {goal !== null && <line data-goal="" x1={LEFT} x2={right} y1={y(goal)} y2={y(goal)} stroke="rgb(var(--streak))" strokeDasharray="6 4" />}
          {at !== null && <line x1={x(at)} x2={x(at)} y1={TOP} y2={bottom} stroke="rgb(var(--disabled))" />}
          {data.map((d, i) => d.weight !== null && <circle key={d.date} cx={x(i)} cy={y(d.weight)} r={i === at ? 5 : 4} fill="rgb(var(--muted))" />)}
          <path data-trend="" d={smoothPath(trend)} fill="none" stroke="rgb(var(--accent))" strokeWidth="2.5" strokeLinecap="round" />
          {at !== null && row && row.avg !== null && <circle cx={x(at)} cy={y(row.avg)} r="5" fill="rgb(var(--accent))" />}
        </svg>
      )}
      {size && at !== null && row && (
        <div
          className="pointer-events-none absolute top-2 whitespace-nowrap rounded-control bg-ink px-3 py-2 text-micro text-white shadow-float"
          // On the side with more room, so it is never cut off or under the day it speaks for.
          style={x(at) > size.width / 2 ? { right: size.width - x(at) + TIP_GAP } : { left: x(at) + TIP_GAP }}
        >
          <p className="font-semibold">{formatShortDate(row.date)}</p>
          {tooltipLines(row, unit).map((line) => <p key={line} className="tabular-nums">{line}</p>)}
        </div>
      )}
    </div>
  );
}

/** What the two numbers under a finger say. Each carries its unit: the card's title may be off the screen. */
export const tooltipLines = (row: Pick<ChartRow, "weight" | "avg">, unit: string): string[] => [
  ...(row.weight === null ? [] : [`Weigh-in ${row.weight.toFixed(1)} ${unit}`]),
  ...(row.avg === null ? [] : [`7-day average ${row.avg.toFixed(1)} ${unit}`]),
];
