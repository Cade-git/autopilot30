import { onDemand } from "@/lib/ui/onDemand";

// What only a tap on a meal opens. Today and Meals draw without them and fetch them once they are quiet.
const details = onDemand(() => import("./MealDetails").then((mod) => mod.MealDetails));
const swap = onDemand(() => import("./SwapMealSheet").then((mod) => mod.SwapMealSheet));

export const { OnDemand: MealDetails, useHere: useMealDetails, warm: warmMealDetails } = details;
export const SwapMealSheet = swap.OnDemand;
export const warmMealParts = () => {
  details.warm();
  swap.warm();
};
