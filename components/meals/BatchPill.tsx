import type { PlannedMeal } from "@/lib/types";

/** Says that a dinner is cooked for two, or that a lunch is its second plate. The wording is Legal's. */
export function BatchPill({ role }: { role: PlannedMeal["batchRole"] }) {
  if (!role) return null;
  return (
    <span className="block">
      <span className="inline-block rounded-[14px] bg-brand-tint px-2.5 py-1 text-xs font-medium text-action">
        {role === "cook" ? "Cook 2 · save 1 for tomorrow" : "Leftover from last night · reheat until steaming hot (165°F)"}
      </span>
      {role === "cook" && <span className="mt-1 block text-xs text-muted">Refrigerate the extra portion within 2 hours of cooking.</span>}
    </span>
  );
}
