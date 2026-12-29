"use client";

import { useEffect, useState } from "react";
import { BrandMark } from "@/components/ui/BrandMark";

const LINES = ["Reading your stats", "Picking your meals", "Setting your step goal"];
const R = 42;
const C = 2 * Math.PI * R;

export function PlanBuilding({ onDone }: { onDone: () => void }) {
  const [line, setLine] = useState(0);

  useEffect(() => {
    const swap = window.setInterval(() => setLine((n) => Math.min(LINES.length - 1, n + 1)), 400);
    const done = window.setTimeout(onDone, 1400);
    return () => {
      window.clearInterval(swap);
      window.clearTimeout(done);
    };
  }, [onDone]);

  return (
    <button
      type="button"
      onClick={onDone}
      className="flex min-h-dvh w-full flex-col items-center justify-center bg-page px-6"
      aria-label="Skip plan building"
    >
      <span className="relative grid size-24 place-items-center">
        <svg viewBox="0 0 96 96" className="absolute inset-0 -rotate-90" aria-hidden>
          <circle cx="48" cy="48" r={R} fill="none" stroke="rgb(var(--inset))" strokeWidth="6" />
          <circle
            cx="48"
            cy="48"
            r={R}
            fill="none"
            stroke="rgb(var(--accent))"
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={C}
            className="plan-build-ring"
          />
        </svg>
        <BrandMark className="size-8" />
      </span>
      <p className="mt-6 h-6 text-[15px] text-muted transition-opacity duration-[180ms]">{LINES[line]}</p>
    </button>
  );
}
