"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { Card } from "@/components/ui/Card";
import { Collapse } from "@/components/ui/Collapse";
import type { GroceryItem } from "@/lib/types";
import { GroceryRow } from "./GroceryRow";

export function PantryStaples({ items, onToggle }: { items: GroceryItem[]; onToggle: (key: string) => void }) {
  const [open, setOpen] = useState(false);
  if (!items.length) return null;
  const sorted = [...items.filter((i) => !i.checked), ...items.filter((i) => i.checked)];
  return (
    <Card className="cv-aisle !pb-1 mb-3 lg:mb-4">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex min-h-11 w-full items-center justify-between gap-3 text-left"
      >
        <span className="card-title">Pantry staples</span>
        <span className="flex items-center gap-2 text-sm font-normal tabular-nums text-muted">
          {items.length} {items.length === 1 ? "item" : "items"}
          <ChevronDown size={18} className={`transition-transform duration-200 ${open ? "rotate-180" : ""}`} aria-hidden />
        </span>
      </button>
      <Collapse open={open}>
        <ul className="mt-1 divide-y divide-line">
          {sorted.map((item) => <GroceryRow key={item.key} item={item} onToggle={() => onToggle(item.key)} />)}
        </ul>
      </Collapse>
    </Card>
  );
}
