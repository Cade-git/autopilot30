"use client";

import { Check, ChevronDown } from "lucide-react";
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from "motion/react";
import { useId, useState } from "react";
import { checkSpring, softSpring } from "@/components/ui/springs";
import { getMeal } from "@/lib/plan";
import type { GroceryItem } from "@/lib/types";
import { formatGroceryQty } from "@/lib/units";

export interface GroceryListProps {
  items: GroceryItem[];
  onToggle: (key: string) => void;
}

export function GroceryRows({ items, onToggle }: GroceryListProps) {
  return (
    <ul className="divide-y divide-line/70">
      <AnimatePresence initial={false}>
        {items.map((item) => (
          <GroceryRow key={item.key} item={item} onToggle={() => onToggle(item.key)} />
        ))}
      </AnimatePresence>
    </ul>
  );
}

function GroceryRow({ item, onToggle }: { item: GroceryItem; onToggle: () => void }) {
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();
  const present = useIsPresent();
  const detailsId = useId();
  const quantity = formatGroceryQty(item.qty, item.unit, item.name);
  // The store updates immediately. Let the departing row show the new check
  // while its neighbours stay in place for the short confirmation.
  const checked = present ? item.checked : !item.checked;
  return (
    <motion.li
      layout={reduce ? false : "position"}
      transition={softSpring}
      exit={{ opacity: 0, transition: reduce ? { duration: 0 } : { delay: 0.14, duration: 0.1 } }}
      inert={!present}
    >
      <div className="-mx-2 flex items-stretch">
        <button
          type="button"
          role="checkbox"
          aria-checked={checked}
          aria-label={item.name}
          aria-describedby={`${detailsId}-qty`}
          onClick={onToggle}
          className="flex min-h-14 min-w-0 flex-1 scroll-mb-28 scroll-mt-20 touch-manipulation items-center rounded-control py-3 text-left motion-safe:transition-transform motion-safe:active:scale-[0.985]"
        >
          <span className="grid w-12 shrink-0 place-items-center" aria-hidden>
            <span className={`grid size-7 place-items-center rounded-[10px] border-2 ${checked ? "border-action bg-action text-white" : "border-muted/60"}`}>
              {checked && (
                <motion.span initial={reduce || present ? false : { scale: 0.5 }} animate={{ scale: 1 }} transition={checkSpring}>
                  <Check size={18} strokeWidth={2.75} />
                </motion.span>
              )}
            </span>
          </span>
          <span className={`min-w-0 flex-1 break-words pl-1 text-base leading-snug lg:text-[17px] ${checked ? "text-muted line-through" : "text-ink"}`}>
            {item.name}
          </span>
          <span id={`${detailsId}-qty`} className={`ml-3 shrink-0 whitespace-nowrap text-[15px] font-semibold tabular-nums ${checked ? "text-muted" : "text-ink"}`}>
            {quantity}
          </span>
        </button>
        {item.mealIds.length > 0 && <button
          type="button"
          aria-label={`Meals using ${item.name}`}
          aria-expanded={open}
          aria-controls={detailsId}
          onClick={() => setOpen(!open)}
          className="grid min-h-11 w-11 shrink-0 place-items-center rounded-control text-muted active:bg-inset"
        >
          <ChevronDown size={18} strokeWidth={1.75} className={`transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
        </button>}
      </div>
      <p id={detailsId} hidden={!open} className="pb-4 pl-11 text-[15px] leading-snug text-muted">
        Used in: {open && item.mealIds.map((id) => getMeal(id).name).join(", ")}
      </p>
    </motion.li>
  );
}
