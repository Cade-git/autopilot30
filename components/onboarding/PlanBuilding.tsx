"use client";

import { motion } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";
import { BrandMark } from "@/components/ui/BrandMark";

export const BUILD_LINES = ["Reading your stats", "Picking your meals", "Setting your step goal"];
/** How long the ring stays up. The owner's number: the plan is never held back longer than this. */
export const BUILD_MS = 1400;
/** Each line gets an equal share of the ring's time, so all three can be read. */
export const BUILD_LINE_MS = Math.floor(BUILD_MS / BUILD_LINES.length);
const R = 42;
const C = 2 * Math.PI * R;

/**
 * The ring and the mark, with nothing moving. The quiz shows it the moment the plan is saved, and the building
 * screen draws the same thing in the same place, so there is no grey flash between the two.
 */
export function PlanBuildingShell({ filling = false, children }: { filling?: boolean; children?: ReactNode }) {
  return (
    <div className="relative flex min-h-dvh w-full flex-col items-center justify-center bg-page px-6">
      <span className="relative grid size-24 place-items-center">
        <svg viewBox="0 0 96 96" className="absolute inset-0 -rotate-90" aria-hidden>
          <circle cx="48" cy="48" r={R} fill="none" stroke="rgb(var(--inset))" strokeWidth="6" />
          {filling && (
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
          )}
        </svg>
        <BrandMark className="size-8" />
      </span>
      <div className="mt-6 h-6">{children}</div>
    </div>
  );
}

export function PlanBuilding({ onDone }: { onDone: () => void }) {
  const [line, setLine] = useState(0);

  useEffect(() => {
    const swap = window.setInterval(() => setLine((n) => Math.min(BUILD_LINES.length - 1, n + 1)), BUILD_LINE_MS);
    const done = window.setTimeout(onDone, BUILD_MS);
    return () => {
      window.clearInterval(swap);
      window.clearTimeout(done);
    };
  }, [onDone]);

  return (
    <PlanBuildingShell filling>
      <motion.p
        key={line}
        aria-hidden
        className="text-body-sm text-muted"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.18, ease: "easeOut" }}
      >
        {BUILD_LINES[line]}
      </motion.p>
      {/* Read out as each line changes. The button below keeps its own name. */}
      <p role="status" aria-live="polite" className="sr-only">{BUILD_LINES[line]}</p>
      <button type="button" onClick={onDone} aria-label="Skip plan building" className="absolute inset-0 size-full cursor-default" />
    </PlanBuildingShell>
  );
}
