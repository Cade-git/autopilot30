import { Pill } from "@/components/ui/Pill";
import type { PlannedMeal } from "@/lib/types";

/** Says that a dinner is cooked for two, or that a lunch is its second plate. */
export function BatchPill({ role }: { role: PlannedMeal["batchRole"] }) {
  if (!role) return null;
  return <Pill tone="brand">{role === "cook" ? "Cook 2 · save 1 for tomorrow" : "Leftover from last night · ready to heat"}</Pill>;
}
