"use client";

import { useId, type ReactNode } from "react";
import { SwitchRow } from "@/components/ui/Switch";
import { heldBack, QUIET_END, QUIET_START, type PushPreferences } from "@/lib/logic/pushSchedule";

type Change = (patch: Partial<PushPreferences>) => void;

/** The three that matter, in the order they matter. The same ones in Settings and at the end of the quiz. */
export function MainPushChoices({ prefs, onChange }: { prefs: PushPreferences; onChange: Change }) {
  return (
    <div className="divide-y divide-line">
      <PushRow label="Tonight's dinner" hint="What to cook and how long it takes, before you get hungry. On slow cooker days it comes at 9 AM." checked={prefs.tonightDinner} onToggle={(tonightDinner) => onChange({ tonightDinner })}>
        <TimeRow value={prefs.tonightTime} held={heldBack(prefs, prefs.tonightTime)} onChange={(tonightTime) => onChange({ tonightTime })} />
      </PushRow>
      <PushRow label="Your week is ready" hint="Sunday evenings: the week's dinners and your grocery list" checked={prefs.weekReady} onToggle={(weekReady) => onChange({ weekReady })}>
        <TimeRow value={prefs.weekReadyTime} held={heldBack(prefs, prefs.weekReadyTime)} onChange={(weekReadyTime) => onChange({ weekReadyTime })} />
      </PushRow>
      <PushRow label="Here's today" hint="Today's meals, each morning" checked={prefs.morningSummary} onToggle={(morningSummary) => onChange({ morningSummary })}>
        <TimeRow value={prefs.morningTime} held={heldBack(prefs, prefs.morningTime)} onChange={(morningTime) => onChange({ morningTime })} />
      </PushRow>
      <PushRow label="Use it soon" hint={prefs.tonightDinner ? "Adds what to thaw for tomorrow to Tonight's dinner" : "Once a day at most, a meal idea for food you already bought"} checked={prefs.useSoon} onToggle={(useSoon) => onChange({ useSoon })} />
    </div>
  );
}

export function QuietHours({ prefs, onChange }: { prefs: PushPreferences; onChange: Change }) {
  const { quietStart = QUIET_START, quietEnd = QUIET_END } = prefs;
  return (
    <div className="px-4 py-3">
      <p className="font-medium">Quiet hours</p>
      <p className="pb-1 text-xs text-muted">Nothing arrives between these times.</p>
      <TimeRow label="From" value={quietStart} onChange={(start) => onChange({ quietStart: start, quietEnd })} />
      <TimeRow label="To" value={quietEnd} onChange={(end) => onChange({ quietStart, quietEnd: end })} />
    </div>
  );
}

/** A switch, and its time while it is on. */
export function PushRow({ label, hint, checked, onToggle, children }: { label: string; hint: string; checked: boolean; onToggle: (on: boolean) => void; children?: ReactNode }) {
  return (
    <div className="px-4 py-2">
      <SwitchRow label={label} checked={checked} onChange={onToggle} />
      <p className="pb-1 text-xs text-muted">{hint}</p>
      {checked && children}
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
          className="min-h-11 max-w-[9.75rem] rounded-control border border-line bg-surface px-3 text-[16px]"
        />
      </label>
      {held && <p id={note} className="text-xs text-streak-dark">This is in your quiet hours, so it won&apos;t arrive.</p>}
    </div>
  );
}
