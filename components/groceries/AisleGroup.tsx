import { Card } from "@/components/ui/Card";
import type { GroceryItem } from "@/lib/types";
import { GroceryRow } from "./GroceryRow";

export function AisleGroup({ label, items, onToggle }: { label: string; items: GroceryItem[]; onToggle: (item: GroceryItem) => void }) {
  if (!items.length) return null;
  const sorted = [...items.filter((i) => !i.checked), ...items.filter((i) => i.checked)];
  const cost = Math.max(1, Math.round(items.reduce((sum, i) => sum + i.cost, 0)));
  return (
    <Card className="!pb-1 mb-3 lg:mb-4 lg:break-inside-avoid">
      <h2 className="card-title flex items-baseline justify-between gap-3">
        {label}
        <span className="shrink-0 font-sans text-sm font-normal tracking-normal tabular-nums text-muted">{items.length} {items.length === 1 ? "item" : "items"} · ~${cost}</span>
      </h2>
      <ul className="mt-1 divide-y divide-line">
        {sorted.map((i) => <GroceryRow key={i.key} item={i} onToggle={() => onToggle(i)} />)}
      </ul>
    </Card>
  );
}
