"use client";

import { useId, type ReactNode } from "react";
import { SwitchRow } from "@/components/ui/Switch";
import { addDays, parseDateKey } from "@/lib/dates";
import { DAY_NAMES, heldBack, isClockTime, isPaused, QUIET_END, QUIET_START, WEEKDAYS, type PushPreferences, type Weekday } from "@/lib/logic/pushSchedule";

type Change = (patch: Partial<PushPreferences>) => void;

/** The three that matter, in the order they matter. The same ones in Settings and at the end of the quiz. */
export function MainPushChoices({ prefs, onChange }: { prefs: PushPreferences; onChange: Change }) {
  return (
    <div className="divide-y divide-line">
      <PushRow label="Tonight's dinner" hint={"What to cook and how long it takes, before you get hungry. On slow cooker days it comes at\u00a09\u00a0AM."} checked={prefs.tonightDinner} onToggle={(tonightDinner) => onChange({ tonightDinner })}>
        <TimeRow value={prefs.tonightTime} held={heldBack(prefs, prefs.tonightTime)} onChange={(tonightTime) => onChange({ tonightTime })} />
      </PushRow>
      <PushRow label="Your week is ready" hint="Once a week: the coming dinners and your grocery list" checked={prefs.weekReady} onToggle={(weekReady) => onChange({ weekReady })}>
        <label className="mb-2 flex min-h-11 items-center justify-between gap-3 text-sm">
          Day
          <select aria-label="Day" value={prefs.weekReadyDay} onChange={(e) => onChange({ weekReadyDay: e.target.value as Weekday })} className="min-h-11 w-[9.75rem] rounded-control border border-line bg-surface px-3 text-base">
            {WEEKDAYS.map((day) => <option key={day} value={day}>{DAY_NAMES[day]}</option>)}
          </select>
        </label>
        <TimeRow value={prefs.weekReadyTime} held={heldBack(prefs, prefs.weekReadyTime)} onChange={(weekReadyTime) => onChange({ weekReadyTime })} />
      </PushRow>
      <PushRow label="Here's today" hint="Today's meals, each morning" checked={prefs.morningSummary} onToggle={(morningSummary) => onChange({ morningSummary })}>
        <TimeRow value={prefs.morningTime} held={heldBack(prefs, prefs.morningTime)} onChange={(morningTime) => onChange({ morningTime })} />
      </PushRow>
      <PushRow label="Use it soon" hint={prefs.tonightDinner ? "Adds what to thaw for tomorrow to Tonight's dinner" : "Once a day at most, a meal idea for food you already bought"} checked={prefs.useSoon} onToggle={(useSoon) => onChange({ useSoon })} />
    </div>
  );
}

/** Off until they are saved, so what it says is always what happens. A half-typed time is not saved: it would turn them off. */
export function QuietHours({ prefs, onChange }: { prefs: PushPreferences; onChange: Change }) {
  const quietStart = isClockTime(prefs.quietStart) ? prefs.quietStart : QUIET_START;
  const quietEnd = isClockTime(prefs.quietEnd) ? prefs.quietEnd : QUIET_END;
  const on = isClockTime(prefs.quietStart) && isClockTime(prefs.quietEnd);
  return (
    <PushRow label="Quiet hours" hint={on ? "Nothing arrives between these times." : "Off. Reminders come at the times you chose."} checked={on} onToggle={(next) => onChange(next ? { quietStart, quietEnd } : { quietStart: undefined, quietEnd: undefined })}>
      <TimeRow label="From" value={quietStart} onChange={(start) => isClockTime(start) && onChange({ quietStart: start, quietEnd })} />
      <TimeRow label="To" value={quietEnd} onChange={(end) => isClockTime(end) && onChange({ quietStart, quietEnd: end })} />
    </PushRow>
  );
}

export const pauseDate = (date: string) => parseDateKey(date).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });

/** A break that ends by itself. */
export function PauseRow({ prefs, today, onChange }: { prefs: PushPreferences; today: string; onChange: Change }) {
  const button = "min-h-11 rounded-full px-3 text-sm font-semibold text-action";
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 px-4 py-2">
      <div className="min-w-0 flex-1 basis-52">
        <p className="font-medium">Pause</p>
        <p className="mt-1 text-pretty text-sm text-muted" role="status">{isPaused(prefs, today) ? `Nothing arrives until ${pauseDate(prefs.pausedUntil!)}.` : "Take a break. They start again by themselves."}</p>
      </div>
      <div className="-mx-3 flex">
        {isPaused(prefs, today)
          ? <button type="button" className={button} onClick={() => onChange({ pausedUntil: undefined })}>Resume now</button>
          : [1, 2].map((weeks) => <button key={weeks} type="button" className={button} onClick={() => onChange({ pausedUntil: addDays(today, 7 * weeks) })}>{weeks} {weeks === 1 ? "week" : "weeks"}</button>)}
      </div>
    </div>
  );
}

/** What a reminder does, close under its name. The switch's own touch area reaches down behind the words, so they let taps through to it. */
export const HINT = "pointer-events-none -mt-1 pb-1 text-pretty text-sm text-muted";

/** A switch, and its time while it is on. */
export function PushRow({ label, hint, checked, onToggle, children }: { label: string; hint: string; checked: boolean; onToggle: (on: boolean) => void; children?: ReactNode }) {
  return (
    <div className="px-4 py-2">
      <SwitchRow label={label} checked={checked} onChange={onToggle} />
      <p className={HINT}>{hint}</p>
      {checked && children && <div className="mt-2">{children}</div>}
    </div>
  );
}

export function TimeRow({ label = "Time", value, held = false, onChange }: { label?: string; value: string; held?: boolean; onChange: (time: string) => void }) {
  const note = useId();
  return (
    <div className="mb-2">
      <label className="flex min-h-11 items-center justify-between gap-3 text-sm">
        {label}
        <input
          type="time"
          value={value}
          aria-describedby={held ? note : undefined}
          onChange={(e) => onChange(e.target.value)}
          onBlur={(e) => onChange(e.target.value)}
          className="min-h-11 w-[9.75rem] rounded-control border border-line bg-surface px-3 text-base"
        />
      </label>
      {held && <p id={note} className="text-sm text-streak-dark">This is in your quiet hours, so it won&apos;t arrive.</p>}
    </div>
  );
}
