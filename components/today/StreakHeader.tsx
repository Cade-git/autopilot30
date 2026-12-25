"use client";

import { ChevronLeft, ChevronRight, Flame } from "lucide-react";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { SlidingPills } from "@/components/ui/SlidingPills";
import { formatWeekday } from "@/lib/dates";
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
  const days = Array.from({ length: currentDay }, (_, i) => {
    const n = i + 1;
    return { id: String(n), label: String(n) };
  });

  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="-ml-3 flex min-w-0 items-center">
          <button type="button" aria-label="Previous day" className={arrow} disabled={day.dayNumber === 1} onClick={() => onChangeDay(day.dayNumber - 1)}>
            <ChevronLeft size={22} aria-hidden />
          </button>
          <h1 className="screen-title whitespace-nowrap text-[22px] tabular-nums sm:text-2xl">Day {day.dayNumber} of 30</h1>
          <button type="button" aria-label="Next day" className={arrow} disabled={isCurrent} onClick={() => onChangeDay(day.dayNumber + 1)}>
            <ChevronRight size={22} aria-hidden />
          </button>
        </div>
        <p className="flex items-center gap-1 whitespace-nowrap rounded-full bg-streak-tint px-3 py-1.5 text-sm font-semibold text-streak-dark">
          <Flame size={16} className="fill-streak text-streak" aria-hidden /> {streak}-day streak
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
        scroll
        className="mb-3"
        itemClassName="min-w-11 px-0"
      />
      <ProgressBar value={finished ? 30 : currentDay} max={30} label="Plan progress" />
    </section>
  );
}
