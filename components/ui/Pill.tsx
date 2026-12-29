import type { ReactNode } from "react";
import type { MealTag } from "@/lib/types";

export function Pill({ children, tone = "slate" }: { children: ReactNode; tone?: "slate" | "brand" | "amber" }) {
  const tones = {
    slate: "bg-inset text-muted",
    brand: "bg-brand-tint text-action",
    amber: "bg-streak-tint text-streak-dark",
  };
  return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${tones[tone]}`}>{children}</span>;
}

const TAG_LABEL: Record<MealTag, string> = {
  vegetarian: "Vegetarian",
  microwave_only: "Microwave",
  no_cook: "No-cook",
  high_protein: "High protein",
  contains_pork: "Contains pork",
  quick: "Quick",
  treat: "Treat",
};

export function MealTags({ tags }: { tags: MealTag[] }) {
  // Every no-cook meal is also tagged microwave-only; showing both reads as a contradiction.
  const shown = tags.filter((t) => !(t === "microwave_only" && tags.includes("no_cook")));
  return (
    <span className="flex min-w-0 flex-wrap gap-1.5">
      {shown.map((t) => (
        <Pill key={t} tone={t === "high_protein" ? "brand" : "slate"}>{TAG_LABEL[t]}</Pill>
      ))}
    </span>
  );
}
