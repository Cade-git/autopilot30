"use client";

import { motion, useReducedMotion } from "motion/react";
import { startTransition, useEffect, useState } from "react";
import { checkSpring } from "@/components/ui/springs";
import { displayedWeeklyPace } from "@/lib/calorieWhy";
import { CURVE_CAPTION, curveGoalLabel, curveHeaderRight, curveIsMaintain, dropFraction, thirtyDayEstimate } from "@/lib/ui/planCurve";
import { fromDisplayWeight, toDisplayWeight } from "@/lib/units";
import type { Targets, UnitSystem } from "@/lib/types";

const START_Y = 28;
const GOAL_Y = 112;
const FLAT_Y = 70;
const X0 = 16;
const X1 = 304;

const CONFETTI = [
  { x: -36, y: -16, r: 24, c: "rgb(var(--accent))" },
  { x: 34, y: -10, r: -28, c: "rgb(var(--streak))" },
  { x: -22, y: 28, r: 40, c: "rgb(var(--action))" },
  { x: 40, y: 22, r: -16, c: "rgb(var(--accent))" },
  { x: -8, y: -30, r: 12, c: "rgb(var(--streak))" },
  { x: 16, y: 36, r: -34, c: "rgb(var(--action))" },
];

export function ProjectedCurve({
  startKg,
  goalKg,
  units,
  targets,
  animate = true,
  onLanded,
}: {
  startKg: number;
  goalKg: number;
  units: UnitSystem;
  targets: Pick<Targets, "tdee" | "calorieTarget">;
  animate?: boolean;
  onLanded?: () => void;
}) {
  const reduce = useReducedMotion();
  const play = animate && !reduce;
  const [chartReady, setChartReady] = useState(false);
  const [drawn, setDrawn] = useState(!play);
  const [burst, setBurst] = useState(false);

  const start = toDisplayWeight(startKg, units);
  const goal = toDisplayWeight(goalKg, units);
  const pace = displayedWeeklyPace(targets, units);
  const estimate = thirtyDayEstimate(start, goal, pace);
  const fraction = dropFraction(start, goal, pace);
  const maintain = curveIsMaintain(start, goal, pace);
  const losing = !maintain && goal < start;
  const gaining = !maintain && goal > start;
  const goalY = losing ? GOAL_Y : gaining ? START_Y : FLAT_Y;
  const startY = losing ? START_Y : gaining ? GOAL_Y : FLAT_Y;
  const estimateY = maintain ? FLAT_Y : startY + fraction * (goalY - startY);
  const line = `M${X0} ${startY} L${X1} ${estimateY}`;
  const estimateKg = fromDisplayWeight(estimate, units);

  useEffect(() => {
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        startTransition(() => setChartReady(true));
      });
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, []);

  useEffect(() => {
    if (!chartReady) return;
    if (!play) {
      setDrawn(true);
      onLanded?.();
      return;
    }
    const t = window.setTimeout(() => {
      setDrawn(true);
      setBurst(true);
      onLanded?.();
    }, 1600);
    return () => window.clearTimeout(t);
  }, [chartReady, onLanded, play]);

  return (
    <div className="surface-card mt-4 rounded-card p-4">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <p className="shrink-0 text-[15px] font-semibold">Your first 30 days</p>
        <p className="text-right text-[13px] tabular-nums text-muted">
          {curveHeaderRight(startKg, estimateKg, units, maintain)}
        </p>
      </div>
      <div className="relative min-h-[100px] overflow-hidden">
        {chartReady && (
          <svg viewBox="0 0 320 140" className="h-[100px] w-full" role="img" aria-label={CURVE_CAPTION}>
            {!maintain && (
              <line
                x1={X0}
                y1={goalY}
                x2={X1}
                y2={goalY}
                stroke="rgb(var(--muted))"
                strokeWidth="1.5"
                strokeDasharray="4 4"
              />
            )}
            <path
              d={line}
              fill="none"
              stroke="rgb(var(--accent))"
              strokeWidth="3"
              strokeLinecap="round"
              opacity={drawn || !play ? 1 : 0.35}
            />
            <circle cx={X0} cy={startY} r="4" fill="rgb(var(--surface))" stroke="rgb(var(--accent))" strokeWidth="3" />
            <motion.circle
              cx={X1}
              cy={estimateY}
              r="5"
              fill="rgb(var(--action))"
              stroke="rgb(var(--pale))"
              strokeWidth="4"
              initial={play ? { scale: 0.6, opacity: 0 } : false}
              animate={{ scale: drawn || !play ? 1 : 0.6, opacity: drawn || !play ? 1 : 0 }}
              transition={!play ? { duration: 0 } : checkSpring}
              style={{ transformOrigin: `${X1}px ${estimateY}px` }}
            />
          </svg>
        )}
        {chartReady && !maintain && (
          <p
            className="pointer-events-none absolute left-0 text-[12px] leading-none text-muted"
            style={{ top: `calc(${(goalY / 140) * 100}% + 4px)` }}
          >
            {curveGoalLabel(goalKg, units)}
          </p>
        )}
        {chartReady && play && !drawn && (
          <motion.div
            aria-hidden
            className="pointer-events-none absolute inset-0 origin-right bg-surface"
            initial={{ scaleX: 1 }}
            animate={{ scaleX: 0 }}
            transition={{ duration: 1.1, delay: 0.5, ease: "easeOut" }}
            style={{ willChange: "transform" }}
          />
        )}
        {chartReady && burst && losing && !reduce && (
          <span className="pointer-events-none absolute right-2" style={{ top: estimateY - 8 }} aria-hidden>
            {CONFETTI.map((piece, i) => (
              <motion.span
                key={i}
                className="absolute h-2.5 w-1.5 rounded-[2px]"
                style={{ background: piece.c, willChange: "transform, opacity" }}
                initial={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
                animate={{ x: piece.x, y: piece.y, rotate: piece.r, opacity: 0 }}
                transition={{ duration: 0.7, ease: "easeOut" }}
                onAnimationComplete={() => {
                  if (i === CONFETTI.length - 1) setBurst(false);
                }}
              />
            ))}
          </span>
        )}
      </div>
      <p className="mt-1 text-[12px] text-muted">{CURVE_CAPTION}</p>
    </div>
  );
}
