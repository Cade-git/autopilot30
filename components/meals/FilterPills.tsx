"use client";

import { motion, useReducedMotion } from "motion/react";
import { SlidingPills } from "@/components/ui/SlidingPills";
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

export function FilterPills({ value, onChange }: { value: MealFilter; onChange: (f: MealFilter) => void }) {
  const reduce = useReducedMotion();
  const slotValue = value.slot ?? "all";

  return (
    <div className="min-w-0 space-y-2">
      <SlidingPills
        items={SLOTS.map(([id, label]) => ({ id, label }))}
        value={slotValue}
        onChange={(id) => onChange({ ...value, slot: id === "all" ? null : id })}
        layoutId="meal-slot-filters"
        ariaLabel="Meal slot"
        role="group"
        scroll
        className="max-w-none"
        itemClassName="min-w-11 px-3.5 text-[13px] sm:px-3.5 sm:text-sm"
      />
      <div className="flex min-w-0 flex-wrap gap-2" role="group" aria-label="Meal tags">
        <motion.button
          type="button"
          aria-pressed={value.favorites}
          whileTap={reduce ? undefined : { scale: 0.97 }}
          onClick={() => onChange({ ...value, favorites: !value.favorites })}
          className={`relative min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold ${value.favorites ? "text-link" : "btn-sheen border border-line text-ink"}`}
        >
          {value.favorites && <span className="nav-sled-pill absolute inset-0" />}
          <span className="relative z-10">Favorites</span>
        </motion.button>
        {TAGS.map(([id, label]) => {
          const active = value.tags.includes(id);
          return (
            <motion.button
              key={id}
              type="button"
              aria-pressed={active}
              whileTap={reduce ? undefined : { scale: 0.97 }}
              onClick={() => onChange({ ...value, tags: active ? value.tags.filter((t) => t !== id) : [...value.tags, id] })}
              className={`relative min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold ${active ? "text-link" : "btn-sheen border border-line text-ink"}`}
            >
              {active && <span className="nav-sled-pill absolute inset-0" />}
              <span className="relative z-10">{label}</span>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
