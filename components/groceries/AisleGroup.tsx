import { Card } from "@/components/ui/Card";
import type { GroceryItem } from "@/lib/types";
import { GroceryRow } from "./GroceryRow";

export function AisleGroup({ label, items, onToggle }: { label: string; items: GroceryItem[]; onToggle: (key: string) => void }) {
  if (!items.length) return null;
  const sorted = [...items.filter((i) => !i.checked), ...items.filter((i) => i.checked)];
  return (
    <Card className="!pb-1">
      <h2 className="card-title flex justify-between">
        {label}
        <span className="text-sm font-normal text-muted">{items.length} {items.length === 1 ? "item" : "items"}</span>
      </h2>
      <ul className="mt-1 divide-y divide-slate-100">
        {sorted.map((i) => <GroceryRow key={i.key} item={i} onToggle={() => onToggle(i.key)} />)}
      </ul>
    </Card>
  );
}
