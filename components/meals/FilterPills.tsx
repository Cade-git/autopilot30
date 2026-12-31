"use client";

import { Check } from "lucide-react";
import { motion, useReducedMotion } from "@/components/ui/motion";
import type { ReactNode } from "react";
import { SlidingPills } from "@/components/ui/SlidingPills";
import { PillFade } from "./PillFade";
import type { MealSlot, MealTag } from "@/lib/types";

export interface MealFilter {
  slot: MealSlot | null;
  tags: MealTag[];
  favorites: boolean;
}

const SLOTS: [MealSlot | "all", string][] = [
  ["all", "All"],
  ["breakfast", "Breakfast"],
  ["lunch", "Lunch"],
  ["dinner", "Dinner"],
  ["snack", "Snack"],
];
const TAGS: [MealTag, string][] = [["microwave_only", "Microwave-Only"], ["vegetarian", "Vegetarian"]];

const CHIP = "relative inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full px-3 text-sm font-semibold";
/** A chip that is on is filled and ticked, so it is not told by color alone. */
const TICK = <Check size={16} strokeWidth={2.75} className="relative z-10" aria-hidden />;

/**
 * `hiddenTags`: tag filters that could not change the list right now, so they are not offered.
 * `trailing`: a control that belongs with the filters. It ends the chip row where there is room and has a row to itself on a phone.
 */
export function FilterPills({ value, onChange, hiddenTags = [], trailing }: { value: MealFilter; onChange: (f: MealFilter) => void; hiddenTags?: readonly MealTag[]; trailing?: ReactNode }) {
  const reduce = useReducedMotion();
  const slotValue = value.slot ?? "all";

  return (
    <div className="min-w-0 space-y-2">
      <PillFade>
        <SlidingPills
          items={SLOTS.map(([id, label]) => ({ id, label }))}
          value={slotValue}
          onChange={(id) => onChange({ ...value, slot: id === "all" ? null : id })}
          layoutId="meal-slot-filters"
          ariaLabel="Meal slot"
          role="group"
          scroll
          className="max-w-none sm:!w-fit"
          // Each name keeps its own width and the spare room is shared out, so the longest one never touches its neighbour.
          itemClassName="min-w-11 flex-auto px-1.5 text-micro min-[360px]:px-2.5 min-[360px]:text-caption min-[390px]:px-3 sm:flex-none sm:px-3.5 sm:text-sm"
        />
      </PillFade>
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
      <div className="flex min-w-0 flex-wrap gap-1.5" role="group" aria-label="Meal tags">
        <motion.button
          type="button"
          aria-pressed={value.favorites}
          whileTap={reduce ? undefined : { scale: 0.97 }}
          onClick={() => onChange({ ...value, favorites: !value.favorites })}
          className={`${CHIP} ${value.favorites ? "text-link" : "btn-sheen border border-line text-ink"}`}
        >
          {value.favorites && <span className="nav-sled-pill absolute inset-0" />}
          {value.favorites && TICK}
          <span className="relative z-10">Favorites</span>
        </motion.button>
        {TAGS.filter(([id]) => !hiddenTags.includes(id)).map(([id, label]) => {
          const active = value.tags.includes(id);
          return (
            <motion.button
              key={id}
              type="button"
              aria-pressed={active}
              whileTap={reduce ? undefined : { scale: 0.97 }}
              onClick={() => onChange({ ...value, tags: active ? value.tags.filter((t) => t !== id) : [...value.tags, id] })}
              className={`${CHIP} ${active ? "text-link" : "btn-sheen border border-line text-ink"}`}
            >
              {active && <span className="nav-sled-pill absolute inset-0" />}
              {active && TICK}
              <span className="relative z-10">{label}</span>
            </motion.button>
          );
        })}
      </div>
      {trailing && <div className="basis-full sm:ml-auto sm:basis-auto">{trailing}</div>}
      </div>
    </div>
  );
}
