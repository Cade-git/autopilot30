import type { MealSlot, MealTag } from "@/lib/types";

export interface MealFilter {
  slot: MealSlot | null;
  tags: MealTag[];
}

const SLOTS: [MealSlot, string][] = [["breakfast", "Breakfast"], ["lunch", "Lunch"], ["dinner", "Dinner"], ["snack", "Snack"]];
const TAGS: [MealTag, string][] = [["microwave_only", "Microwave-Only"], ["vegetarian", "Vegetarian"]];

export function FilterPills({ value, onChange }: { value: MealFilter; onChange: (f: MealFilter) => void }) {
  const pill = (label: string, active: boolean, next: MealFilter) => (
    <button key={label} type="button" aria-pressed={active} onClick={() => onChange(next)} className="press flex min-h-11 shrink-0 items-center">
      <span
        className={`flex h-9 items-center rounded-full px-4 text-sm font-medium transition-colors duration-200 ${
          active ? "glass-blue border border-action bg-action text-white" : "glass"
        }`}
      >
        {label}
      </span>
    </button>
  );
  return (
    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]">
      {pill("All", !value.slot && !value.tags.length, { slot: null, tags: [] })}
      {SLOTS.map(([id, label]) => pill(label, value.slot === id, { ...value, slot: value.slot === id ? null : id }))}
      {TAGS.map(([id, label]) => {
        const active = value.tags.includes(id);
        return pill(label, active, { ...value, tags: active ? value.tags.filter((t) => t !== id) : [...value.tags, id] });
      })}
    </div>
  );
}
