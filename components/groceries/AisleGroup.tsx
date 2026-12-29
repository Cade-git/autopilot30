import { Card } from "@/components/ui/Card";
import type { GroceryItem } from "@/lib/types";
import { GroceryRow } from "./GroceryRow";

export function AisleGroup({ label, items, onToggle }: { label: string; items: GroceryItem[]; onToggle: (key: string) => void }) {
  if (!items.length) return null;
  const sorted = [...items.filter((i) => !i.checked), ...items.filter((i) => i.checked)];
  return (
    <Card className="!pb-1 mb-3 rounded-card p-4 lg:mb-4 lg:break-inside-avoid">
      <h2 className="card-title flex justify-between">
        {label}
        <span className="text-[13px] font-normal tabular-nums text-muted">
          {items.every((i) => i.checked) ? "✓ " : ""}
          {items.length} {items.length === 1 ? "item" : "items"}
        </span>
      </h2>
      <ul className="mt-1 divide-y divide-line">
        {sorted.map((i) => <GroceryRow key={i.key} item={i} onToggle={() => onToggle(i.key)} />)}
      </ul>
    </Card>
  );
}
