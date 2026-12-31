import { AisleGroup } from "./AisleGroup";
import type { GroceryListProps } from "./GroceryRow";

export function PantryStaples({ items, onToggle, note }: GroceryListProps) {
  if (!items.length) return null;
  return (
    <AisleGroup
      label="Pantry staples"
      items={items.filter((item) => !item.checked)}
      onToggle={onToggle}
      note={note}
      collapsible
      startOpen
    />
  );
}
