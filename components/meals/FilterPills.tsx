"use client";

import { motion, useReducedMotion } from "motion/react";
import { SlidingPills } from "@/components/ui/SlidingPills";
import type { MealSlot, MealTag } from "@/lib/types";
import { pillSpring } from "@/components/ui/springs";

export interface MealFilter {
  slot: MealSlot | null;
  tags: MealTag[];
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
        className="-mx-4 max-w-none px-0"
      />
      <div className="flex flex-wrap gap-2" role="group" aria-label="Meal tags">
        {TAGS.map(([id, label]) => {
          const active = value.tags.includes(id);
          return (
            <motion.button
              key={id}
              type="button"
              aria-pressed={active}
              whileTap={reduce ? undefined : { scale: 0.97 }}
              onClick={() => onChange({ ...value, tags: active ? value.tags.filter((t) => t !== id) : [...value.tags, id] })}
              className={`relative min-h-11 rounded-full px-4 text-sm font-semibold ${active ? "text-link" : "btn-sheen border border-line text-ink"}`}
            >
              {active && <motion.span layout className="nav-sled-pill absolute inset-0" transition={reduce ? { duration: 0.15 } : pillSpring} />}
              <span className="relative z-10">{label}</span>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
