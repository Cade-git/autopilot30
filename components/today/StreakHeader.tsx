"use client";

import { ChevronLeft, ChevronRight, Flame } from "lucide-react";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { SlidingPills } from "@/components/ui/SlidingPills";
import { formatWeekday } from "@/lib/dates";
import { weekRange, weekIndexFor } from "@/lib/groceries";
import type { DailyPlan } from "@/lib/types";

interface Props {
  day: DailyPlan;
  currentDay: number;
  finished: boolean;
  streak: number;
  onChangeDay: (dayNumber: number) => void;
}

export function StreakHeader({ day, currentDay, finished, streak, onChangeDay }: Props) {
  const arrow = "grid size-11 shrink-0 place-items-center text-muted disabled:opacity-25";
  const isCurrent = day.dayNumber === currentDay;
  const { from, to } = weekRange(weekIndexFor(currentDay));
  const days = Array.from({ length: to - from + 1 }, (_, i) => {
    const n = from + i;
    return { id: String(n), label: String(n), disabled: n > currentDay };
  });

  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="-ml-3 flex min-w-0 items-center">
          <button type="button" aria-label="Previous day" className={arrow} disabled={day.dayNumber === 1} onClick={() => onChangeDay(day.dayNumber - 1)}>
            <ChevronLeft size={22} aria-hidden />
          </button>
          <h1 className="screen-title whitespace-nowrap tabular-nums">Day {day.dayNumber} of 30</h1>
          <button type="button" aria-label="Next day" className={arrow} disabled={isCurrent} onClick={() => onChangeDay(day.dayNumber + 1)}>
            <ChevronRight size={22} aria-hidden />
          </button>
        </div>
        <p className="flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-streak-tint px-3 text-[13px] font-semibold text-streak-dark">
          <Flame size={14} className="fill-streak text-streak sm:hidden" aria-hidden />
          <Flame size={16} className="hidden fill-streak text-streak sm:block" aria-hidden />
          <span className="tabular-nums">{streak === 0 ? "Start streak" : `${streak}-day streak`}</span>
        </p>
      </div>
      <p className="mb-2 text-sm text-muted">
        {finished && isCurrent ? "Plan complete" : `${isCurrent ? "Today" : "Looking back"} · ${formatWeekday(day.date)}`}
      </p>
      <SlidingPills
        items={days}
        value={String(day.dayNumber)}
        onChange={(id) => onChangeDay(Number(id))}
        layoutId="today-day-switch"
        ariaLabel="Plan day"
        role="group"
        wrap
        className="mb-3"
        itemClassName="min-w-11 px-2"
      />
      <ProgressBar value={finished ? 30 : currentDay} max={30} label="Plan progress" className="h-1.5" />
    </section>
  );
}
