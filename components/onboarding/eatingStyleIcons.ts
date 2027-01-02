import { Beef, Drumstick, Salad, Utensils, type LucideIcon } from "lucide-react";
import type { DietPreference } from "@/lib/types";

/** One line icon for each answer to "How do you like to eat?", in the same set as every other icon in the quiz. */
export const EATING_STYLE_ICON: Record<DietPreference, LucideIcon> = {
  everything: Utensils,
  beef_lover: Beef,
  chicken_lover: Drumstick,
  vegetarian: Salad,
};
