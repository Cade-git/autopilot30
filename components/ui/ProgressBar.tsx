"use client";

import { motion, useReducedMotion } from "motion/react";
import { gentle } from "./springs";

interface Props {
  value: number;
  max: number;
  label: string;
  tone?: "brand" | "amber";
  className?: string;
}

export function ProgressBar({ value, max, label, tone = "brand", className = "h-1.5" }: Props) {
  const reduce = useReducedMotion();
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      className={`overflow-hidden rounded-full bg-inset ${className}`}
    >
      <motion.div
        className={`h-full w-full origin-left rounded-full ${tone === "brand" ? "bg-accent" : "bg-streak"}`}
        initial={false}
        animate={{ scaleX: pct / 100 }}
        transition={reduce ? { duration: 0 } : gentle}
        style={{ transformOrigin: "left center" }}
      />
    </div>
  );
}
