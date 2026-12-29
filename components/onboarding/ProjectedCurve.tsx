"use client";

import { motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { checkSpring } from "@/components/ui/springs";
import { formatWeight } from "@/lib/units";
import type { UnitSystem } from "@/lib/types";

const LOSS_PATH = "M16 28 C 90 28, 150 70, 304 104";
const FLAT_PATH = "M16 66 L 304 66";
const LOSS_AREA = "M16 28 C 90 28, 150 70, 304 104 L 304 140 L 16 140 Z";
const FLAT_AREA = "M16 66 L 304 66 L 304 140 L 16 140 Z";

const CONFETTI = [
  { x: -42, y: -18, r: 24, c: "rgb(var(--accent))" },
  { x: 38, y: -12, r: -30, c: "rgb(var(--pale))" },
  { x: -28, y: 36, r: 50, c: "rgb(var(--streak))" },
  { x: 46, y: 28, r: -18, c: "rgb(var(--action))" },
  { x: -54, y: 8, r: 12, c: "rgb(var(--accent))" },
  { x: 18, y: -28, r: 40, c: "rgb(var(--pale))" },
  { x: 52, y: 6, r: -44, c: "rgb(var(--streak))" },
  { x: -16, y: 48, r: 16, c: "rgb(var(--action))" },
  { x: 30, y: 44, r: -22, c: "rgb(var(--accent))" },
  { x: -48, y: -32, r: 28, c: "rgb(var(--pale))" },
  { x: 8, y: 58, r: -36, c: "rgb(var(--streak))" },
  { x: -8, y: -40, r: 8, c: "rgb(var(--action))" },
  { x: 58, y: -24, r: 34, c: "rgb(var(--accent))" },
  { x: -36, y: 22, r: -14, c: "rgb(var(--pale))" },
];

export function ProjectedCurve({
  startKg,
  goalKg,
  units,
  onLanded,
}: {
  startKg: number;
  goalKg: number;
  units: UnitSystem;
  onLanded?: () => void;
}) {
  const reduce = useReducedMotion();
  const losing = goalKg < startKg;
  const [drawn, setDrawn] = useState(!!reduce);

  useEffect(() => {
    if (reduce) {
      onLanded?.();
      return;
    }
    const t = window.setTimeout(() => {
      setDrawn(true);
      onLanded?.();
    }, 1600);
    return () => window.clearTimeout(t);
  }, [onLanded, reduce]);

  return (
    <div className="surface-card mt-4 rounded-card p-4">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <p className="text-[15px] font-semibold">Your path</p>
        <p className="text-[14px] tabular-nums text-muted">
          {formatWeight(startKg, units)} → {formatWeight(goalKg, units)}
        </p>
      </div>
      <div className="relative">
        <svg viewBox="0 0 320 140" className="h-[140px] w-full" role="img" aria-label="Illustration of your goal, not a prediction.">
          <defs>
            <linearGradient id="path-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgb(0 122 255 / 0.18)" />
              <stop offset="100%" stopColor="rgb(0 122 255 / 0)" />
            </linearGradient>
          </defs>
          <motion.path
            d={losing ? LOSS_AREA : FLAT_AREA}
            fill="url(#path-fill)"
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: drawn || reduce ? 1 : 0 }}
            transition={{ duration: reduce ? 0 : 0.3 }}
          />
          <motion.path
            d={losing ? LOSS_PATH : FLAT_PATH}
            fill="none"
            stroke="rgb(var(--accent))"
            strokeWidth="3"
            strokeLinecap="round"
            initial={reduce ? false : { pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={reduce ? { duration: 0 } : { duration: 1.1, delay: 0.5, ease: "easeOut" }}
          />
          <circle cx="16" cy={losing ? 28 : 66} r="4" fill="rgb(var(--surface))" stroke="rgb(var(--accent))" strokeWidth="3" />
          <motion.circle
            cx="304"
            cy={losing ? 104 : 66}
            r="5"
            fill="rgb(var(--action))"
            stroke="rgb(var(--pale))"
            strokeWidth="4"
            initial={reduce ? false : { scale: 0.6, opacity: 0 }}
            animate={{ scale: drawn || reduce ? 1 : 0.6, opacity: drawn || reduce ? 1 : 0 }}
            transition={reduce ? { duration: 0 } : checkSpring}
          />
          <text x="16" y="132" fill="rgb(var(--muted))" fontSize="12">Today</text>
          <text x="268" y="132" fill="rgb(var(--muted))" fontSize="12">Day 30</text>
        </svg>
        {!reduce && drawn && losing && (
          <span className="pointer-events-none absolute right-2 top-[92px]" aria-hidden>
            <span className="absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-pale/80 animate-fade" />
            {CONFETTI.map((piece, i) => (
              <motion.span
                key={i}
                className="absolute h-2.5 w-1.5 rounded-[2px]"
                style={{ background: piece.c }}
                initial={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
                animate={{ x: piece.x, y: piece.y, rotate: piece.r, opacity: 0 }}
                transition={{ duration: 0.9, ease: "easeOut" }}
              />
            ))}
          </span>
        )}
      </div>
      <p className="mt-1 text-[12px] text-muted">Illustration of your goal, not a prediction.</p>
    </div>
  );
}
