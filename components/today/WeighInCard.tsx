"use client";

import { Scale } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { NumberField } from "@/components/onboarding/NumberField";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { quizWeightError, quizWeightTooLowError } from "@/lib/logic/quizFieldErrors";
import type { UnitSystem } from "@/lib/types";
import { fromDisplayWeight, parseNumber, toDisplayWeight, weightUnit } from "@/lib/units";
import { CARD_PAD } from "./todayLayout";

interface Props {
  weightKg: number | undefined;
  units: UnitSystem;
  heightCm?: number;
  /** The weight before this one: the last weigh-in, or the one they started at. */
  lastKg?: number;
  onSave: (weightKg: number) => void;
  onRemove: () => void;
}

/** Further than this from the last weight is more often a typo than a change. */
const FAR_OFF = 0.05;
export const isFarOff = (kg: number, lastKg: number | undefined): boolean => !!lastKg && Math.abs(kg - lastKg) / lastKg > FAR_OFF;

/** The field still says the saved weight, however it is written ("180" is "180.0"). */
export const isSameWeight = (text: string, saved: string): boolean => !!saved && parseNumber(text) === parseNumber(saved);

function weighInError(text: string, units: UnitSystem, heightCm: number | undefined, show: boolean): string | null {
  return (
    quizWeightTooLowError(text, units, heightCm ?? null, show, "current") ??
    quizWeightError(text, units, show)
  );
}

/** Render with a `key` per day so the draft resets when the day changes. */
export function WeighInCard({ weightKg, units, heightCm, lastKg, onSave, onRemove }: Props) {
  const saved = weightKg === undefined ? "" : toDisplayWeight(weightKg, units).toFixed(1);
  const [text, setText] = useState(saved);
  const [shown, setShown] = useState(saved);
  /** The number they are asked about before it is saved. */
  const [asking, setAsking] = useState(false);
  const field = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  /** Yes, Remove and Save are gone or switched off once pressed. Whoever was on one goes on at the title, never the field: that would open the keyboard. */
  const toTitle = () => heading.current?.focus({ preventScroll: true });
  // Undo and Remove change the saved weight from outside the field.
  if (saved !== shown) {
    setShown(saved);
    setText(saved);
    setAsking(false);
  }
  const [focused, setFocused] = useState(false);
  const [touched, setTouched] = useState(false);
  const liveError = weighInError(text, units, heightCm, true);
  const error = !focused && touched ? liveError : null;
  // A saved number that was not touched leaves nothing to update.
  const canSave = !!text && !liveError && !isSameWeight(text, saved);

  function save(sure: boolean) {
    setTouched(true);
    if (!canSave) return;
    const value = parseNumber(text);
    const kg = value === null ? null : fromDisplayWeight(value, units);
    if (kg === null) return;
    if (!sure && isFarOff(kg, lastKg)) return setAsking(true);
    setAsking(false);
    // Enter in the field saves too, and stays in the field.
    if (!(document.activeElement instanceof HTMLInputElement)) toTitle();
    onSave(kg);
  }

  function fix() {
    setAsking(false);
    const input = field.current?.querySelector("input");
    input?.focus();
    input?.select();
  }

  return (
    <Card id="weigh-in" className={CARD_PAD}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save(false); }}>
        <h2 ref={heading} tabIndex={-1} className="card-title flex items-center gap-2 outline-none"><Scale size={20} strokeWidth={1.75} className="text-brand" aria-hidden /> Morning weigh-in</h2>
        <div
          ref={field}
          onFocus={() => setFocused(true)}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
              setFocused(false);
              setTouched(true);
            }
          }}
        >
          <NumberField
            label="Weight"
            unit={weightUnit(units)}
            value={text}
            error={error}
            onChange={(v) => { setText(v); setAsking(false); }}
          />
        </div>
        {asking ? (
          <div role="group" aria-label="Check your weight" className="rounded-control bg-inset p-3">
            <p role="alert" className="text-body-sm font-semibold">Is {parseNumber(text)} {weightUnit(units)} right?</p>
            <div className="mt-2 flex gap-2">
              {/* Neither answer is a filled button. The blue outline is on the likely answer; focus still starts on the careful one. */}
              <Button size="md" variant="outline" className="flex-1" onClick={() => save(true)}>Yes</Button>
              <Button size="md" variant="neutral" className="flex-1" autoFocus onClick={fix}>Fix it</Button>
            </div>
          </div>
        ) : (
          <Button data-keyboard-action="" type="submit" variant="outline" size="md" className="w-full" disabled={!canSave}>{saved ? "Update" : "Save"}</Button>
        )}
        {saved && (
          <div className="text-sm text-muted">
            <p className="text-pretty">Logged. Daily jumps are normal: trust the 7-day trend.</p>
            <div className="flex flex-wrap items-center justify-between gap-x-3">
              <Link href="/progress" className="inline-flex min-h-11 items-center font-semibold text-action">See my trend</Link>
              <button type="button" onClick={() => { toTitle(); onRemove(); }} className="min-h-11 min-w-11 font-semibold">Remove</button>
            </div>
          </div>
        )}
      </form>
    </Card>
  );
}
