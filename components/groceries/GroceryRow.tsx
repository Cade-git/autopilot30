"use client";

import { Check } from "lucide-react";
import { useState } from "react";
import { getMeal } from "@/lib/plan";
import type { GroceryItem } from "@/lib/types";
import { formatQty } from "@/lib/units";

export function GroceryRow({ item, onToggle }: { item: GroceryItem; onToggle: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="flex items-start">
      <button type="button" role="checkbox" aria-checked={item.checked} aria-label={item.name} onClick={onToggle} className="press -ml-2 grid size-12 shrink-0 place-items-center">
        <span className={`grid size-7 place-items-center rounded-lg border-2 transition-colors ${item.checked ? "border-action bg-action text-white" : "border-disabled bg-white"}`}>
          {item.checked && <Check size={18} strokeWidth={3} className="animate-pop" aria-hidden />}
        </span>
      </button>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="min-h-12 flex-1 py-3 pl-1 text-left leading-6">
        <span className={item.checked ? "text-muted line-through" : ""}>
          {item.name} <span className="whitespace-nowrap text-muted">{formatQty(item.qty, item.unit)}</span>
        </span>
        {open && <span className="block text-sm text-muted">Used in: {item.mealIds.map((id) => getMeal(id).name).join(", ")}</span>}
      </button>
    </li>
  );
}
