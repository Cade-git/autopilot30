import type { GroceryItem } from "@/lib/types";
import { formatGroceryQty, formatQty } from "@/lib/units";

type Amount = Pick<GroceryItem, "qty" | "unit" | "name">;

/**
 * The amount as a shopper would say it. Milk is stocked by the half gallon, and "1 half gallon" or "2 half gallons"
 * is not how anyone reads a shelf: one is "½ gallon", two are "1 gallon". Everything else keeps its unit or count
 * noun ("2 onions", "7 links"): an amount is never a bare number.
 */
export function groceryQtyLabel({ qty, unit, name }: Amount): string {
  if (unit === "half gallon") return formatQty(qty / 2, "gallon");
  return formatGroceryQty(qty, unit, name);
}

/** The same in two lines for a narrow column: how many packages, and the size printed on one. */
export function groceryQtyParts(item: Amount): { amount: string; size: string | null } {
  const label = groceryQtyLabel(item);
  const parts = /^(.+) \(([^)]+)\)$/.exec(label);
  return parts ? { amount: parts[1], size: parts[2] } : { amount: label, size: null };
}

/** The list as plain text, for Share and Copy: one heading per aisle, one line per food. */
export function groceryShareText(groups: { label: string; items: Amount[] }[]): string {
  return groups
    .filter((group) => group.items.length > 0)
    .map(({ label, items }) => [label, ...items.map((item) => `- ${item.name}: ${groceryQtyLabel(item)}`)].join("\n"))
    .join("\n\n");
}
