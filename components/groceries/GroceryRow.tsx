"use client";

import { Check, ChevronDown } from "lucide-react";
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from "@/components/ui/motion";
import { useId, useState, type ReactElement } from "react";
import { checkSpring, softSpring } from "@/components/ui/springs";
import { isMoreKey } from "@/lib/groceries";
import { getMeal } from "@/lib/plan";
import type { GroceryItem } from "@/lib/types";
import { groceryQtyParts } from "./qty";

/** A ticked row shows its check, then goes, in seconds. Short, because a tap on it while it goes is lost. */
export const ROW_LEAVE = { delay: 0.08, duration: 0.08 };

/** A note that takes a place in the list: after the row with this key, or first when there is none. */
export interface RowNote {
  after: string | null;
  /** A keyed list item. */
  node: ReactElement;
}

export interface GroceryListProps {
  items: GroceryItem[];
  onToggle: (key: string) => void;
  note?: RowNote | null;
}

export function GroceryRows({ items, onToggle, note }: GroceryListProps) {
  const rows = items.map((item) => (
    <GroceryRow key={item.key} item={item} onToggle={() => onToggle(item.key)} />
  ));
  if (note) rows.splice(items.findIndex((item) => item.key === note.after) + 1, 0, note.node);
  return (
    <ul className="divide-y divide-line/70">
      <AnimatePresence initial={false}>{rows}</AnimatePresence>
    </ul>
  );
}

/**
 * What a screen reader calls the row. A food already ticked can need a second line when a swap asks for more of it:
 * the two lines must not sound the same.
 */
export const groceryRowLabel = (item: Pick<GroceryItem, "key" | "name">): string =>
  isMoreKey(item.key) ? `${item.name}, more to buy` : item.name;

function GroceryRow({ item, onToggle }: { item: GroceryItem; onToggle: () => void }) {
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();
  const present = useIsPresent();
  const detailsId = useId();
  const { amount, size } = groceryQtyParts(item);
  // The store updates immediately. Let the departing row show the new check
  // while its neighbours stay in place for the short confirmation.
  const checked = present ? item.checked : !item.checked;
  return (
    <motion.li
      layout={reduce ? false : "position"}
      transition={softSpring}
      exit={{ opacity: 0, transition: reduce ? { duration: 0 } : ROW_LEAVE }}
      inert={!present}
    >
      <div className="-mx-2 flex items-stretch max-[399px]:-ml-1.5 max-[399px]:-mr-3">
        {/*
          Three columns: the box, the name, the amount. The name wraps between words, never inside one. The amount keeps
          its own column and its one line, and gives way only when the name's longest word would not fit beside it.
        */}
        <button
          type="button"
          role="checkbox"
          aria-checked={checked}
          aria-label={groceryRowLabel(item)}
          aria-describedby={`${detailsId}-qty`}
          onClick={onToggle}
          className="grid min-h-14 min-w-0 flex-1 scroll-mb-28 scroll-mt-28 touch-manipulation grid-cols-[2.75rem_minmax(min-content,1fr)_auto] items-center gap-x-2 rounded-control max-[399px]:gap-x-1.5 max-[399px]:grid-cols-[2.5rem_minmax(min-content,1fr)_auto] py-3 text-left transition-transform duration-press active:scale-[0.978]"
        >
          <span className="grid place-items-center" aria-hidden>
            <span className={`grid size-7 place-items-center rounded-xs border-2 transition-colors duration-press ${checked ? "border-action bg-action text-white" : "border-muted/80"}`}>
              {checked && (
                <motion.span initial={reduce || present ? false : { scale: 0.5 }} animate={{ scale: 1 }} transition={checkSpring}>
                  <Check size={18} strokeWidth={2.75} />
                </motion.span>
              )}
            </span>
          </span>
          <span className="min-w-0 break-words text-base leading-[22px] max-[399px]:tracking-[-0.01em] max-[359px]:text-body-sm lg:text-callout lg:leading-[22px]">
            <span className={checked ? "text-muted line-through" : "text-ink"}>{item.name}</span>
            {/* A swap asked for more of a food that is already ticked. Said in words, so the two rows do not look the same. */}
            {isMoreKey(item.key) && <span className="block text-micro font-medium text-muted">More to buy</span>}
          </span>
          <span id={`${detailsId}-qty`} className={`pl-1 text-right text-body-sm font-semibold tabular-nums max-[399px]:pl-0 ${checked ? "text-muted" : "text-ink"}`}>
            <span className="block leading-[18px]">{amount}</span>
            {size && <span className="block text-micro font-medium leading-[14px] text-muted"> {size}</span>}
          </span>
        </button>
        <button
          type="button"
          aria-label={`Meals using ${item.name}`}
          aria-expanded={open}
          aria-controls={detailsId}
          onClick={() => setOpen(!open)}
          className="grid min-h-11 w-11 shrink-0 place-items-center rounded-control text-muted active:bg-inset"
        >
          <ChevronDown size={18} strokeWidth={1.75} className={`transition-transform duration-fast ${open ? "rotate-180" : ""}`} aria-hidden />
        </button>
      </div>
      <p id={detailsId} hidden={!open} className="pb-4 pl-11 text-body-sm text-muted max-[399px]:pl-10">
        Used in: {open && item.mealIds.map((id) => getMeal(id).name).join(", ")}
      </p>
    </motion.li>
  );
}
