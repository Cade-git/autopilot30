"use client";

import { Check, Footprints } from "lucide-react";
import { NumberField } from "@/components/onboarding/NumberField";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { CARD_PAD } from "./todayLayout";

interface Props {
  steps: number | undefined;
  target: number;
  done: boolean;
  /** False on a day that is over. */
  isToday: boolean;
  onChange: (steps: number | undefined) => void;
  onToggleDone: () => void;
}

/** A finished goal is a quiet tinted mark, never a second filled button next to Mark Eaten. */
const DONE = "flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-action/30 bg-pale px-4 text-sm font-semibold text-link";
/** The same mark where nothing can be pressed: words and a check, with no pill around them. */
const DONE_PLAIN = "flex min-h-11 w-full items-center justify-center gap-2 text-sm font-semibold text-link";

export function StepsCard({ steps, target, done, isToday, onChange, onToggleDone }: Props) {
  const reached = (steps ?? 0) >= target;
  /** A press swaps the last line of the card for another one. Whoever pressed it goes on there. */
  const follow = () => window.requestAnimationFrame(() => (document.getElementById("steps")?.lastElementChild as HTMLElement | null)?.focus({ preventScroll: true }));
  return (
    <Card id="steps" className={`space-y-3 ${CARD_PAD}`}>
      <h2 className="card-title flex items-center gap-2"><Footprints size={20} strokeWidth={1.75} className="text-brand" aria-hidden /> Steps</h2>
      <NumberField
        label={isToday ? "Steps today" : "Steps that day"}
        unit="steps"
        placeholder="0"
        value={steps === undefined ? "" : String(steps)}
        onChange={(text) => {
          const digits = text.replace(/\D/g, "").slice(0, 6);
          onChange(digits ? Number(digits) : undefined);
        }}
      />
      <ProgressBar value={done ? target : (steps ?? 0)} max={target} label="Steps toward target" />
      {done && reached ? (
        // The number already says it: there is nothing here to press.
        <p data-steps-done="" tabIndex={-1} className={`${DONE_PLAIN} outline-none`}><Check size={16} strokeWidth={2.75} aria-hidden /> Steps done</p>
      ) : done ? (
        <button type="button" data-keyboard-action="" aria-pressed onClick={() => { onToggleDone(); follow(); }} className={`${DONE} transition-transform duration-press active:scale-[0.978]`}>
          <Check size={16} strokeWidth={2.75} aria-hidden /> Steps done
        </button>
      ) : (
        <Button data-keyboard-action="" variant="outline" size="md" className="w-full" aria-pressed={false} onClick={() => { onChange(Math.max(steps ?? 0, target)); follow(); }}>
          <Check size={16} strokeWidth={2.75} aria-hidden /> Hit goal
        </Button>
      )}
    </Card>
  );
}
