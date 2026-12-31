"use client";

import { X } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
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
  /** The list row that was ticked. The tip takes its place in the list. */
  row: string;
}

export const freezeTipText = (some: boolean): string =>
  `${some ? "Freeze what you won't cook in 2 days" : "Freeze this"}, we'll remind you to thaw it the day before.`;

/** How long is left, and never less than nothing: a tip that came back after its time closes at once. */
export const freezeTipLeft = (tip: Pick<FreezeTipState, "until">, now: number): number => Math.max(0, tip.until - now);

/**
 * The tip after ticking meat that will sit for more than two days. It is a line of the list, where the row that was
 * ticked had been, so it covers nothing and the next row is still one tap away. It opens as that row leaves.
 */
export function FreezeTip({ tip, onFroze, onDismiss }: { tip: FreezeTipState; onFroze: () => void; onDismiss: () => void }) {
  const reduce = useReducedMotion();
  return (
    <motion.li
      initial={reduce ? false : { opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto", transition: reduce ? { duration: 0 } : { delay: 0.24, duration: 0.24, ease: [0.22, 1, 0.36, 1] } }}
      exit={{ opacity: 0, height: 0, transition: { duration: reduce ? 0 : 0.18 } }}
      className="overflow-hidden"
    >
      <div role="status" className="my-2 rounded-inner bg-pale pl-3.5 pr-1 pt-2.5 text-left">
        {/* The food-date note is part of the tip: the same size, weight and colour as the sentence before it. */}
        <p className="pr-2.5 text-caption font-medium text-ink">
          {freezeTipText(tip.some)} {DATES_NOTE}
        </p>
        <div className="flex items-center justify-between">
          <button
            type="button"
            className="-ml-2.5 inline-flex min-h-11 items-center rounded-full px-2.5 text-sm font-semibold text-link transition-transform duration-press active:scale-[0.978]"
            onClick={onFroze}
          >
            I froze it
          </button>
          <button
            type="button"
            aria-label="Dismiss tip"
            onClick={onDismiss}
            className="grid size-11 place-items-center rounded-full text-muted transition-transform duration-press active:scale-[0.978]"
          >
            <X size={18} strokeWidth={1.75} aria-hidden />
          </button>
        </div>
      </div>
    </motion.li>
  );
}
