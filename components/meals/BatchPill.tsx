import type { MealTable } from "@/lib/household";
import type { PlannedMeal } from "@/lib/types";

/** Says that a dinner is cooked for two, or that a lunch is its second plate. The wording is Legal's; a household only changes the numbers. */
export function BatchPill({ role, table }: { role: PlannedMeal["batchRole"]; table?: MealTable | null }) {
  if (!role) return null;
  return (
    <span className="block">
      <span className="inline-block rounded-control bg-brand-tint px-2.5 py-1 text-xs font-medium text-link">
        {role === "cook" ? `Cook ${table?.lunches ? table.cooked : 2} · save ${table?.lunches || 1} for tomorrow` : "Leftover from last night · reheat until steaming hot (165°F)"}
      </span>
      {role === "cook" && <span className="mt-1 block text-xs text-muted">Refrigerate the extra portion within 2 hours of cooking.</span>}
    </span>
  );
}
