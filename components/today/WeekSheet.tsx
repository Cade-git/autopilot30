"use client";

import Link from "next/link";
import { ShoppingBasket } from "lucide-react";
import { Dish } from "@/components/meals/Dish";
import { buttonClass } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { addDays, parseDateKey } from "@/lib/dates";
import { weekIndexFor } from "@/lib/groceries";
import { shortTime } from "@/lib/mealTime";
import { getMeal } from "@/lib/plan";
import { nextShopWeek } from "@/lib/planView";
import type { DailyPlan } from "@/lib/types";

/** The coming week at a glance: what "Your week is ready" opens. On a Sunday it starts with Monday. */
export function WeekSheet({ plan, today, onClose }: { plan: DailyPlan[]; today: string; onClose: () => void }) {
  const from = parseDateKey(today).getDay() === 0 ? addDays(today, 1) : today;
  const days = plan.filter((d) => d.date >= from && d.date < addDays(from, 7));
  const now = plan.find((d) => d.date === today)?.dayNumber;
  const week = (now ? nextShopWeek(now) : null) ?? weekIndexFor(days[0]?.dayNumber ?? now ?? 1);
  return (
    // The grocery list is where this sheet leads, so it stays in view under the seven rows.
    <Sheet title="Your week" onClose={onClose} footer={<Link href={`/groceries?week=${week + 1}`} className={buttonClass()}><ShoppingBasket size={18} strokeWidth={1.75} aria-hidden /> Grocery list</Link>}>
      {days.length === 0 && <p className="text-body-sm text-muted">This month&apos;s plan is done. Your next one starts tomorrow.</p>}
      <ul className="divide-y divide-line">
        {days.map((day) => {
          const dinner = day.meals.find((m) => m.slot === "dinner");
          const meal = dinner && !dinner.fastFoodOrderId ? getMeal(dinner.mealId) : null;
          return (
            <li key={day.date} className="flex min-h-16 items-center gap-3 py-2">
              <span className="w-9 shrink-0 text-sm font-semibold text-muted">{parseDateKey(day.date).toLocaleDateString("en-US", { weekday: "short" })}</span>
              {meal ? (
                <>
                  <Dish meal={meal} decorative className="size-12" />
                  <span className="min-w-0">
                    <span className="block font-medium leading-snug">{meal.name}</span>
                    <span className="block text-sm text-muted">{shortTime(meal)}</span>
                  </span>
                </>
              ) : <span className="text-body-sm text-muted">{dinner ? "Eating out" : "No dinner planned"}</span>}
            </li>
          );
        })}
      </ul>
      <Link href="/meals?tab=plan" className={`${buttonClass("neutral")} mt-3`}>See every meal</Link>
    </Sheet>
  );
}
