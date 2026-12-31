"use client";

import { motion, useReducedMotion } from "motion/react";
import { spring } from "@/components/ui/springs";
import { DATES_NOTE } from "@/lib/freshness";

/** How long the tip stays if nobody touches it. */
export const FREEZE_TIP_MS = 14_000;

export interface FreezeTipState {
  /** The food to freeze. */
  key: string;
  /** Part of it is needed sooner, so only some of it goes in the freezer. */
  some: boolean;
  /** When the tip leaves by itself. */
  until: number;
  /** Another notice is in the lane right now, so this one sits above it. */
  lifted: boolean;
}

export const freezeTipText = (some: boolean): string =>
  `${some ? "Freeze what you won't cook in 2 days" : "Freeze this"}, we'll remind you to thaw it the day before.`;

/** How long is left, and never less than nothing: a tip that came back after its time closes at once. */
export const freezeTipLeft = (tip: Pick<FreezeTipState, "until">, now: number): number => Math.max(0, tip.until - now);

/**
 * The tip after ticking meat that will sit for more than two days. It rides in the lane above the tab bar like a
 * toast, but a tap anywhere on it puts it away, so it never holds the rows under it for long.
 */
export function FreezeTip({ tip, onFroze, onDismiss }: { tip: FreezeTipState; onFroze: () => void; onDismiss: () => void }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reduce ? undefined : { opacity: 0, y: 8 }}
      transition={spring}
      className={`mx-auto max-w-md px-4 lg:ml-auto lg:mr-10 lg:max-w-sm lg:px-0 ${tip.lifted ? "pb-24" : ""}`}
    >
      <div role="status" className="float-surface pointer-events-auto relative flex items-center gap-1 rounded-card py-1.5 pl-4 pr-1.5 text-left">
        {/* The whole tip is the way to put it away. The words and the freezer button sit on top of this. */}
        <button type="button" aria-label="Dismiss tip" onClick={onDismiss} className="absolute inset-0 rounded-card" />
        <p className="pointer-events-none relative min-w-0 flex-1 py-1 text-caption font-medium text-ink">
          {freezeTipText(tip.some)} <span className="font-normal text-muted">{DATES_NOTE}</span>
        </p>
        <button
          type="button"
          className="relative inline-flex min-h-11 shrink-0 items-center rounded-full px-2.5 text-sm font-semibold text-link transition-transform duration-press active:scale-[0.978]"
          onClick={onFroze}
        >
          I froze it
        </button>
      </div>
    </motion.div>
  );
}
