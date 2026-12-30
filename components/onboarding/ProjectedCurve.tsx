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
  animate = true,
  onLanded,
}: {
  startKg: number;
  goalKg: number;
  units: UnitSystem;
  animate?: boolean;
  onLanded?: () => void;
}) {
  const reduce = useReducedMotion();
  const losing = goalKg < startKg;
  const play = animate && !reduce;
  const [drawn, setDrawn] = useState(!play);
  const [burst, setBurst] = useState(false);

  useEffect(() => {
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
  }, [onLanded, play]);

  return (
    <div className="surface-card mt-4 rounded-card p-4">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <p className="text-[15px] font-semibold">Your path</p>
        <p className="text-[14px] tabular-nums text-muted">
          {formatWeight(startKg, units)} → {formatWeight(goalKg, units)}
        </p>
      </div>
      <div className="relative overflow-hidden">
        <svg viewBox="0 0 320 140" className="h-[140px] w-full" role="img" aria-label="Illustration of your goal, not a prediction.">
          <defs>
            <linearGradient id="path-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgb(0 122 255 / 0.18)" />
              <stop offset="100%" stopColor="rgb(0 122 255 / 0)" />
            </linearGradient>
          </defs>
          <path d={losing ? LOSS_AREA : FLAT_AREA} fill="url(#path-fill)" opacity={drawn || !play ? 1 : 0.35} />
          <path
            d={losing ? LOSS_PATH : FLAT_PATH}
            fill="none"
            stroke="rgb(var(--accent))"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <circle cx="16" cy={losing ? 28 : 66} r="4" fill="rgb(var(--surface))" stroke="rgb(var(--accent))" strokeWidth="3" />
          <motion.circle
            cx="304"
            cy={losing ? 104 : 66}
            r="5"
            fill="rgb(var(--action))"
            stroke="rgb(var(--pale))"
            strokeWidth="4"
            initial={play ? { scale: 0.6, opacity: 0 } : false}
            animate={{ scale: drawn || !play ? 1 : 0.6, opacity: drawn || !play ? 1 : 0 }}
            transition={!play ? { duration: 0 } : checkSpring}
            style={{ transformOrigin: "304px 104px" }}
          />
          <text x="16" y="132" fill="rgb(var(--muted))" fontSize="12">Today</text>
          <text x="268" y="132" fill="rgb(var(--muted))" fontSize="12">Day 30</text>
        </svg>
        {play && !drawn && (
          <motion.div
            aria-hidden
            className="pointer-events-none absolute inset-0 origin-right bg-surface"
            initial={{ scaleX: 1 }}
            animate={{ scaleX: 0 }}
            transition={{ duration: 1.1, delay: 0.5, ease: "easeOut" }}
            style={{ willChange: "transform" }}
          />
        )}
        {burst && losing && (
          <span className="pointer-events-none absolute right-2 top-[92px]" aria-hidden>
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
      <p className="mt-1 text-[12px] text-muted">Illustration of your goal, not a prediction.</p>
    </div>
  );
}
