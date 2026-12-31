"use client";

import { ArrowLeft } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { QUIET_DISABLED } from "@/components/account/authFrame";
import { BrandMark } from "@/components/ui/BrandMark";
import { Button } from "@/components/ui/Button";
import { ProgressBar } from "@/components/ui/ProgressBar";

interface Props {
  step: number;
  total: number;
  title: string;
  valid: boolean;
  /** What is still missing while Continue is off. */
  hint?: string | null;
  continueLabel?: string;
  /** Left out on a first page with nowhere to go back to: the space stays, the button does not. */
  onBack?: () => void;
  onContinue: () => void;
  children: ReactNode;
}

/**
 * The quiz's frame. On a phone it fills the screen and the button rides the bottom. From a tablet up it is a card of one
 * height, placed where a card of that height would sit centred, so Continue holds one place from step to step.
 * The loading placeholder uses the same frame, so nothing moves when the questions arrive.
 */
const QUIZ_MAIN = "md:px-6 md:pb-6 md:pt-[max(24px,calc((100dvh-736px)/2))]";
const QUIZ_FRAME =
  "group mx-auto flex min-h-dvh max-w-md flex-col px-5 pt-[env(safe-area-inset-top)] md:min-h-[min(calc(100dvh-48px),736px)] md:max-w-[560px] md:rounded-card md:border md:border-line md:bg-surface md:px-8 md:pt-3 md:shadow-card";
/** The button's own strip. Its top 24px fade; under that it is solid, so the line above the button never sits on text. */
const QUIZ_FOOT =
  "pointer-events-none sticky bottom-0 z-10 -mx-5 bg-[linear-gradient(to_top,rgb(var(--page))_calc(100%-24px),rgb(var(--page)/0))] px-5 pb-[calc(16px+env(safe-area-inset-bottom))] pt-6 [@media(pointer:coarse)]:group-has-[input:focus]:static md:-mx-8 md:rounded-b-card md:bg-[linear-gradient(to_top,rgb(var(--surface))_calc(100%-24px),rgb(var(--surface)/0))] md:px-8 md:pb-6";

/** What the quiz looks like before it can be answered: the same bar, title and button, in the same places. */
export function QuizSkeleton() {
  return (
    <main className={QUIZ_MAIN}>
      <div className={QUIZ_FRAME} role="status" aria-label="Loading">
        <div className="flex min-h-14 items-center justify-between">
          <span className="-ml-1 size-11 rounded-full bg-line" />
          <BrandMark className="size-7" />
          <span className="h-4 w-20 rounded-full bg-line" />
        </div>
        <div className="h-2 rounded-full bg-line" />
        <div className="flex-1 animate-pulse space-y-3 pb-4 pt-8 [@media(max-height:600px)]:pt-5">
          <div className="mb-5 h-[30px] w-52 rounded-control bg-line lg:h-[42px] [@media(max-height:600px)]:mb-3" />
          <div className="h-[60px] rounded-card bg-line" />
          <div className="h-[60px] rounded-card bg-line" />
          <div className="h-[60px] rounded-card bg-line" />
        </div>
        <div className={QUIZ_FOOT}>
          <div className="md:mb-2 md:h-8" />
          <div className="h-[52px] rounded-full bg-line" />
        </div>
      </div>
    </main>
  );
}

export function QuizStep({ step, total, title, valid, hint = null, continueLabel = "Continue", onBack, onContinue, children }: Props) {
  const reduce = useReducedMotion();
  const heading = useRef<HTMLHeadingElement>(null);
  const shown = useRef(step);
  const hintId = useId();

  useEffect(() => {
    if (shown.current === step) return;
    shown.current = step;
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [step]);

  return (
    <main className={QUIZ_MAIN}>
      <form
        method="post"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) onContinue();
        }}
        className={QUIZ_FRAME}
      >
        <div className="flex min-h-14 items-center justify-between">
          {onBack ? (
            <button type="button" onClick={onBack} aria-label="Back" className="btn-sheen -ml-1 grid size-11 place-items-center rounded-full border border-line transition-transform duration-press active:scale-[0.978]">
              <ArrowLeft size={22} strokeWidth={1.75} aria-hidden />
            </button>
          ) : (
            <span className="-ml-1 size-11" aria-hidden />
          )}
          <BrandMark className="size-7" />
          <span className="text-sm text-muted">Step {step} of {total}</span>
        </div>
        <ProgressBar value={step} max={total} label={`Step ${step} of ${total}`} />
        <motion.div
          key={step}
          initial={reduce || shown.current === step ? false : { opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.18, ease: "easeOut" }}
          className="flex-1 pb-4 pt-8 [&_button]:scroll-mb-32 [&_input]:scroll-mb-32 [@media(max-height:600px)]:pt-5"
        >
          <h1 ref={heading} tabIndex={-1} className="screen-title mb-5 text-balance outline-none [@media(max-height:600px)]:mb-3">{title}</h1>
          {children}
        </motion.div>
        {/* Always on screen, except while a phone's keyboard is up: there it would cover the field being typed in. */}
        <div className={QUIZ_FOOT} data-quiz-foot="">
          {/* From a tablet up the line keeps its room, so Continue does not jump when the answer arrives. */}
          <p id={hintId} aria-live="polite" className={hint ? "mb-2 pt-3 text-center text-sm leading-5 text-muted" : "sr-only md:not-sr-only md:invisible md:mb-2 md:block md:h-8"}>{hint}</p>
          <Button type="submit" disabled={!valid} aria-describedby={hint ? hintId : undefined} data-keyboard-action="" className={`pointer-events-auto ${QUIET_DISABLED}`}>{continueLabel}</Button>
        </div>
      </form>
    </main>
  );
}
