"use client";

import { motion } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";
import { BrandMark } from "@/components/ui/BrandMark";

export const BUILD_LINES = ["Reading your stats", "Picking your meals", "Setting your step goal"];
/** How long the ring stays up. The owner's number: the plan is never held back longer than this. */
export const BUILD_MS = 1400;
/** Each line gets an equal share of the ring's time, so all three can be read. */
export const BUILD_LINE_MS = Math.floor(BUILD_MS / BUILD_LINES.length);

let tappedAt: number | null = null;
/** The tap that asked for the plan. The 1.4 seconds are counted from here, not from when the ring first shows. */
export function markBuildTap(now: number = performance.now()) {
  tappedAt = now;
}
/** Once the plan is showing, the tap is spent: a later visit to the building screen starts its own clock. */
export function clearBuildTap() {
  tappedAt = null;
}
/**
 * How much of the ring's time is left. All of it when no tap is known (the page was opened cold);
 * none when the saving already took that long, so the plan is never held back past 1.4 seconds from the tap.
 */
export function buildTimeLeft(now: number = performance.now(), tapped: number | null = tappedAt): number {
  if (tapped === null) return BUILD_MS;
  return Math.max(0, Math.min(BUILD_MS, BUILD_MS - (now - tapped)));
}
const R = 42;
const C = 2 * Math.PI * R;

/**
 * The ring and the mark, with nothing moving. The quiz shows it the moment the plan is saved, and the building
 * screen draws the same thing in the same place, so there is no grey flash between the two.
 */
export function PlanBuildingShell({ filling = false, fillMs, children }: { filling?: boolean; fillMs?: number; children?: ReactNode }) {
  return (
    <div className="relative flex min-h-dvh w-full flex-col items-center justify-center bg-page px-6">
      <span className="relative grid size-24 place-items-center md:size-32">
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
              style={fillMs === undefined ? undefined : { animationDuration: `${fillMs}ms` }}
            />
          )}
        </svg>
        <BrandMark className="size-8 md:size-10" />
      </span>
      <div className="mt-6 h-6">{children}</div>
    </div>
  );
}

export function PlanBuilding({ onDone }: { onDone: () => void }) {
  const [line, setLine] = useState(0);
  // What is left of the 1.4 seconds since the tap. Read once: the ring and the lines share it.
  const [left] = useState(() => buildTimeLeft());

  useEffect(() => {
    const swap = window.setInterval(() => setLine((n) => Math.min(BUILD_LINES.length - 1, n + 1)), Math.floor(left / BUILD_LINES.length));
    const done = window.setTimeout(onDone, left);
    return () => {
      window.clearInterval(swap);
      window.clearTimeout(done);
    };
  }, [left, onDone]);

  return (
    // The ring closes a little before the time is up, as it always has (1.2 of the 1.4 seconds).
    <PlanBuildingShell filling fillMs={Math.round((left * 6) / 7)}>
      <motion.p
        key={line}
        aria-hidden
        className="text-body-sm text-muted md:text-callout"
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
