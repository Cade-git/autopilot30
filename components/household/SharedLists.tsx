"use client";

import { AisleGroup } from "@/components/groceries/AisleGroup";
import { PantryStaples } from "@/components/groceries/PantryStaples";
import { failureText, useToast } from "@/components/ui/Toast";
import { AISLES, splitPantryStaples } from "@/lib/groceries";
import type { SharedItem, SharedList } from "@/lib/householdView";
import { useApp } from "@/lib/store";
import type { GroceryItem } from "@/lib/types";

const asItem = (i: SharedItem): GroceryItem => ({ ...i, mealIds: [], food: { key: i.key, name: i.name, qty: 0, unit: i.unit } } as unknown as GroceryItem);

/** The week of somebody's list that covers most of the days asked for. Plans don't all start on the same day. */
export function weekFor(list: SharedList, from: string, to: string) {
  const days = (w: { from: string; to: string }) => (Date.parse(w.to < to ? w.to : to) - Date.parse(w.from > from ? w.from : from)) / 86_400_000;
  return [...list.weeks].sort((a, b) => days(b) - days(a)).find((w) => days(w) >= 0);
}

/** One person's part of the shared list. Whoever is at the store can check it off. */
export function SharedWeek({ list, week, byAisle = false }: { list: SharedList; week: SharedList["weeks"][number]; byAisle?: boolean }) {
  const app = useApp();
  const toast = useToast();
  const toggle = async (key: string) => {
    const item = week.items.find((i) => i.key === key);
    if (item && !(await app.checkShared(list.who, week.week, key, !item.checked))) toast(failureText("offline"));
  };
  const left = week.items.filter((i) => !i.checked).map(asItem);
  const { mains: open, staples } = byAisle ? splitPantryStaples(left) : { mains: left, staples: [] };
  const done = week.items.filter((i) => i.checked).map(asItem);
  const onToggle = (key: string) => void toggle(key);
  return (
    <div className="space-y-4">
      {byAisle
        ? AISLES.map(({ id, label }) => {
            const items = open.filter((i) => i.aisle === id);
            return items.length > 0 && <AisleGroup key={id} label={label} items={items} onToggle={onToggle} />;
          })
        : <AisleGroup label={`${list.name}'s own meals`} items={open} onToggle={onToggle} collapsible />}
      <PantryStaples items={staples} onToggle={onToggle} />
      {done.length > 0 && <AisleGroup label={byAisle ? "Got it" : `Got it for ${list.name}`} items={done} onToggle={onToggle} collapsible />}
    </div>
  );
}
