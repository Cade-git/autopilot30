"use client";

import { Check } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { Collapse } from "@/components/ui/Collapse";
import { checkPop, checkSpring } from "@/components/ui/springs";
import { getMeal } from "@/lib/plan";
import type { GroceryItem } from "@/lib/types";
import { formatQty } from "@/lib/units";

export function GroceryRow({ item, onToggle }: { item: GroceryItem; onToggle: () => void }) {
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();
  return (
    <li className="flex items-start">
      <button type="button" role="checkbox" aria-checked={item.checked} aria-label={item.name} onClick={onToggle} className="-ml-2 grid size-12 shrink-0 place-items-center">
        <span className={`grid size-7 place-items-center rounded-lg border-2 transition-colors ${item.checked ? "border-action bg-action text-white" : "border-disabled bg-surface"}`}>
          {item.checked && (
            <motion.span initial={reduce ? false : { scale: 1 }} animate={reduce ? { scale: 1 } : checkPop} transition={checkSpring}>
              <Check size={18} strokeWidth={3} aria-hidden />
            </motion.span>
          )}
        </span>
      </button>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="min-h-12 flex-1 py-3.5 pl-1 text-left leading-6">
        <span className={`transition-colors duration-[180ms] ${item.checked ? "text-muted line-through" : ""}`}>
          {item.name} <span className="whitespace-nowrap tabular-nums text-muted">{formatQty(item.qty, item.unit)}</span>
        </span>
        <Collapse open={open}>
          <span className="block text-sm text-muted">Used in: {item.mealIds.map((id) => getMeal(id).name).join(", ")}</span>
        </Collapse>
      </button>
    </li>
  );
}
