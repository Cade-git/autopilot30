"use client";

import { ChevronLeft, ChevronRight, Leaf } from "lucide-react";
import { useState, type ReactNode } from "react";
import { SlidingPills } from "@/components/ui/SlidingPills";
import { formatWeekday } from "@/lib/dates";
import type { DailyPlan } from "@/lib/types";
import { DAY_PILLS_FIT_CLASS, showDayPills } from "./todayLayout";

interface Props {
  day: DailyPlan;
  currentDay: number;
  finished: boolean;
  followed: number;
  onChangeDay: (dayNumber: number) => void;
  /** Shown last, right above the day's content. */
  children?: ReactNode;
}

export function StreakHeader({ day, currentDay, finished, followed, onChangeDay, children }: Props) {
  const arrow = "grid size-11 shrink-0 place-items-center text-muted disabled:opacity-25";
  const isCurrent = day.dayNumber === currentDay;
  /** The count fades in only when it arrives while the screen is open, not each time the screen opens. */
  const [hadCount] = useState(followed > 0);
  // The last seven days, today at the right. Looking further back, the row starts at the day on screen.
  const from = Math.max(1, Math.min(day.dayNumber, currentDay - 6));
  const days = Array.from({ length: 7 }, (_, i) => {
    const n = from + i;
    return { id: String(n), label: String(n), disabled: n > currentDay };
  });

  // Under 360px wide every gap is a little tighter, so the card's last row ends above the tab bar's fade (320x568).
  return (
    <section className="max-[359px]:-mb-[9px] max-[359px]:-mt-3">
      <div className="flex items-center justify-between gap-x-1">
        <div className="-ml-3 flex min-w-0 items-center">
          <button type="button" aria-label="Previous day" className={arrow} disabled={day.dayNumber === 1} onClick={() => onChangeDay(day.dayNumber - 1)}>
            <ChevronLeft size={22} strokeWidth={1.75} aria-hidden />
          </button>
          <h1 className="screen-title whitespace-nowrap tabular-nums max-[399px]:text-xl">Day {day.dayNumber} of 30</h1>
          <button type="button" aria-label="Next day" className={arrow} disabled={isCurrent} onClick={() => onChangeDay(day.dayNumber + 1)}>
            <ChevronRight size={22} strokeWidth={1.75} aria-hidden />
          </button>
        </div>
        {/* Only ever counts up. Before the first one there is nothing to say. */}
        {followed > 0 && (
          <p className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-brand-tint px-2.5 py-1 text-micro font-semibold text-link sm:px-3 sm:py-1.5 sm:text-sm ${hadCount ? "" : "animate-fade"}`}>
            <Leaf size={16} strokeWidth={1.75} aria-hidden />
            {/* On the narrowest phones the number stands alone. A screen reader still hears the whole line. */}
            <span className="tabular-nums">{followed}<span className="max-[359px]:sr-only"> {followed === 1 ? "day" : "days"} followed</span></span>
          </p>
        )}
      </div>
      <p className="-mt-1 text-sm text-muted lg:mt-0">
        {finished && isCurrent ? "Plan complete" : `${!isCurrent ? "Looking back" : day.dayNumber === 30 ? "Last day" : "Today"} · ${formatWeekday(day.date)}`}
      </p>
      {/* Not on day 1: there is no other day to go to. Not on a screen under 360px wide or under 740px tall either: with the
          row there, Mark Eaten sits 50px lower and a toast lands on it (measured at 320x568). The arrows beside the title do
          the same job. */}
      {showDayPills(currentDay) && (
        <SlidingPills
          items={days}
          value={String(day.dayNumber)}
          onChange={(id) => onChangeDay(Number(id))}
          // After midnight the row moves on under a day that stays chosen, and the highlight goes with it.
          layoutId={`today-day-switch-${from}`}
          ariaLabel="Plan day"
          role="group"
          scroll
          className={`mt-2 lg:max-w-md ${DAY_PILLS_FIT_CLASS}`}
          itemClassName="min-w-11 flex-1 px-0"
        />
      )}
      {children}
    </section>
  );
}
