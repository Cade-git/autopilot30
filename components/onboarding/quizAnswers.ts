import type { ActivityLevel } from "@/lib/types";
import { cmToIn } from "@/lib/units";

/** The same words in the quiz and in "Finish setup". */
export const ACTIVITIES: { id: ActivityLevel; label: string; description: string }[] = [
  { id: "sedentary", label: "Mostly sitting", description: "Desk job, little walking" },
  { id: "light", label: "Lightly active", description: "Walks some days, light activity 1–3 days/week" },
  { id: "moderate", label: "Moderately active", description: "Active most days, exercise 3–5 days/week" },
  { id: "very", label: "Very active", description: "Physical job or hard exercise 6–7 days/week" },
];

/** A height as the quiz fields show it, in both units. */
export function heightText(cm: number) {
  const total = Math.round(cmToIn(cm));
  return { feet: String(Math.floor(total / 12)), inches: String(total % 12), cm: String(Math.round(cm)) };
}
