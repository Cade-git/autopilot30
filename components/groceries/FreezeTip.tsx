"use client";

import { Check, X } from "lucide-react";
import { motion, useReducedMotion } from "@/components/ui/motion";
import { softSpring } from "@/components/ui/springs";
import { DATES_NOTE } from "@/lib/freshness";
import { ROW_LEAVE } from "./GroceryRow";

/** How long the tip stays if nobody touches it. */
export const FREEZE_TIP_MS = 14_000;

/** After the last touch or scroll the list holds still this long before the tip closes by itself. */
export const FREEZE_TIP_REST_MS = 1_500;
/** How long "Frozen" is shown before the tip closes. */
export const FROZEN_MS = 1_000;
/** The tip opens under a thumb that may be on its way to the next row. A tap this soon was not meant for it. */
export const FREEZE_TIP_GUARD_MS = 1_000;

export interface FreezeTipState {
  /** The food to freeze. */
  key: string;
  /** What the list calls it. */
  name: string;
  /** Part of it is needed sooner, so only some of it goes in the freezer. */
  some: boolean;
  /** When the tip was raised. */
  raised: number;
  /** When the tip leaves by itself. */
  until: number;
  /** "I froze it" was tapped: the tip says so for a moment. */
  frozen?: boolean;
  /** The list row that was ticked. The tip takes its place in the list. */
  row: string;
}

/** Place names keep their capital in the middle of a sentence. */
const KEEPS_CAPITAL = /^(?:Atlantic|Pacific|Alaskan|Norwegian|Canadian|American|Italian|Polish|Greek|Spanish|Mexican|German|French|Korean|Japanese|Angus|Wagyu)\b/;

/** The food as a sentence names it: "Chicken thighs, boneless" is "chicken thighs". */
export function freezeTipFood(name: string): string {
  const short = name.replace(/\s*\([^)]*\)/g, "").split(",")[0].trim() || name.trim();
  // "BBQ ribs" and "Canadian bacon" are written the same in the middle of a sentence.
  return KEEPS_CAPITAL.test(short) || /^\S?[A-Z]{2}/.test(short) ? short : short.charAt(0).toLowerCase() + short.slice(1);
}

/** The tip names its food: the row it is about has already left the list. */
export const freezeTipText = (name: string, some: boolean): string =>
  `Freeze the ${freezeTipFood(name)}${some ? " you won't cook in 2 days" : ""}. We'll remind you to thaw the day before.`;

/**
 * How long until the tip may close by itself, and never less than nothing. Closing moves the rows under it, so it
 * waits until the list has not been touched or scrolled for a moment.
 */
export const freezeTipLeft = (tip: Pick<FreezeTipState, "until">, lastTouch: number, now: number): number =>
  Math.max(0, tip.until - now, lastTouch + FREEZE_TIP_REST_MS - now);

/**
 * The tip after ticking meat that will sit for more than two days. It is a line of the list, where the row that was
 * ticked had been, so it covers nothing. It opens as that row leaves, and pushes the next ones down: its
 * buttons sit on the right, away from the boxes people tick.
 */
export function FreezeTip({ tip, onFroze, onDismiss }: { tip: FreezeTipState; onFroze: () => void; onDismiss: () => void }) {
  const reduce = useReducedMotion();
  const meant = (act: () => void) => () => {
    if (Date.now() - tip.raised >= FREEZE_TIP_GUARD_MS) act();
  };
  return (
    <motion.li
      initial={reduce ? false : { opacity: 0, height: 0 }}
      // The same spring as the rows closing the gap. Any faster, and the rows below are pushed too far and slide back.
      animate={{ opacity: 1, height: "auto", transition: reduce ? { duration: 0 } : { ...softSpring, delay: ROW_LEAVE.delay + ROW_LEAVE.duration } }}
      exit={{ opacity: 0, height: 0, transition: { duration: reduce ? 0 : 0.18 } }}
      className="overflow-hidden"
    >
      <div role="status" className="my-2 rounded-inner bg-pale pl-3.5 pr-1 pt-2.5 text-left">
        {/* The food-date note is part of the tip: the same size, weight and colour as the sentence before it. */}
        <p className="text-pretty pr-2.5 text-caption font-medium text-ink">
          {freezeTipText(tip.name, tip.some)} {DATES_NOTE}
        </p>
        {tip.frozen ? (
          // Said where the button was, at the same height, so nothing moves until the tip closes.
          <p className="flex min-h-11 items-center justify-end gap-1.5 pr-2.5 text-sm font-semibold text-ink">
            <Check size={18} strokeWidth={2.75} className="text-action" aria-hidden />
            Frozen
          </p>
        ) : (
          <div className="flex items-center justify-end">
            <button
              type="button"
              className="inline-flex min-h-11 items-center rounded-full px-2.5 text-sm font-semibold text-link transition-transform duration-press active:scale-[0.978]"
              onClick={meant(onFroze)}
            >
              I froze it
            </button>
            <button
              type="button"
              aria-label="Dismiss tip"
              onClick={meant(onDismiss)}
              className="grid size-11 place-items-center rounded-full text-muted transition-transform duration-press active:scale-[0.978]"
            >
              <X size={18} strokeWidth={1.75} aria-hidden />
            </button>
          </div>
        )}
      </div>
    </motion.li>
  );
}
