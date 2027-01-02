"use client";

import { ArrowLeft, CircleAlert } from "lucide-react";
import { motion, useReducedMotion } from "@/components/ui/motion";
import { useEffect, useId, useRef, type ReactNode } from "react";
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
  /** Something went wrong (a save that did not go through). Shown in the hint's place, in the error style, until the caller clears it. */
  problem?: string | null;
  /** Any tap inside the quiz while a problem shows. */
  onProblemSeen?: () => void;
  /** The step's last block takes what is left of the card and scrolls by itself (see FILL_STEP). */
  fill?: boolean;
  continueLabel?: string;
  /** Left out on a first page with nowhere to go back to: the space stays, the button does not. */
  onBack?: () => void;
  onContinue: () => void;
  children: ReactNode;
}

/**
 * The quiz's frame. On a phone it fills the screen and the button rides the bottom. From a tablet up it is a card of one
 * height, placed where a card of that height would sit centred, so Continue holds one place from step to step: on a
 * screen tall enough for it the card never grows, and anything too long for it scrolls inside (see QUIZ_PANE).
 * The loading placeholder uses the same frame, so nothing moves when the questions arrive.
 */
const QUIZ_MAIN = "md:px-6 md:pb-6 md:pt-[max(24px,calc((100dvh-736px)/2))]";
const QUIZ_FRAME =
  "group mx-auto flex min-h-dvh max-w-md flex-col px-5 md:min-h-[min(calc(100dvh-48px),736px)] md:max-w-[560px] md:rounded-card md:border md:border-line md:bg-surface md:px-8 md:pt-3 md:shadow-card [@media(min-width:768px)_and_(min-height:640px)]:h-[min(calc(100dvh-48px),736px)]";
/** Back, the mark and the bar. On a phone tall enough to spare the room they stay at the top while the step scrolls. */
const QUIZ_HEAD =
  "z-10 -mx-5 bg-page px-5 pb-2 pt-[env(safe-area-inset-top)] md:mx-0 md:bg-transparent md:px-0 md:pt-0 [@media(max-width:767px)_and_(min-height:600px)]:sticky [@media(max-width:767px)_and_(min-height:600px)]:top-0";
/** The step itself. Where the card holds one height, this is what scrolls when a step runs long. */
const QUIZ_PANE =
  "flex-1 pb-4 pt-6 [&_button]:scroll-mb-32 [&_input]:scroll-mb-32 [&_input]:scroll-mt-24 [@media(max-height:600px)]:pt-3 [@media(min-width:768px)_and_(min-height:640px)]:-mx-8 [@media(min-width:768px)_and_(min-height:640px)]:min-h-0 [@media(min-width:768px)_and_(min-height:640px)]:overflow-y-auto [@media(min-width:768px)_and_(min-height:640px)]:px-8 [@media(min-width:768px)_and_(min-height:640px)]:[scrollbar-width:thin]";
const QUIZ_PANE_FILL =
  "[@media(min-width:768px)_and_(min-height:640px)]:pb-0 [@media(min-width:768px)_and_(min-height:640px)]:flex [@media(min-width:768px)_and_(min-height:640px)]:flex-col";
/** The button's own strip: solid behind the line and the button, with a short 14px fade above, so words under it are either readable or gone. */
const QUIZ_FOOT =
  "pointer-events-none sticky bottom-0 z-10 -mx-5 bg-[linear-gradient(to_top,rgb(var(--page))_calc(100%-14px),rgb(var(--page)/0))] px-5 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3.5 [@media(pointer:coarse)]:group-has-[input:focus]:static md:-mx-8 md:rounded-b-card md:bg-[linear-gradient(to_top,rgb(var(--surface))_calc(100%-14px),rgb(var(--surface)/0))] md:px-8 md:pb-6 [@media(min-width:768px)_and_(min-height:640px)]:-mt-3.5";

/**
 * Over a list that scrolls by itself (fill), the strip reaches up over the list by the room kept for the line (54px), and
 * that room is the fade: the rows are seen to go on under the button. While a message shows there, it is solid behind it.
 */
const QUIZ_FOOT_FILL = "[@media(min-width:768px)_and_(min-height:640px)]:!-mt-[54px]";
const QUIZ_FOOT_FILL_FADE =
  "[@media(min-width:768px)_and_(min-height:640px)]:!bg-[linear-gradient(to_top,rgb(var(--surface))_calc(100%-48px),rgb(var(--surface)/0))]";
/** Back, the mark and the count. The two sides are equal, so the mark sits in the middle whatever the count says. */
const QUIZ_BAR = "grid min-h-14 grid-cols-[1fr_auto_1fr] items-center";

/** What the quiz looks like before it can be answered: the same bar, title and button, in the same places. */
export function QuizSkeleton() {
  return (
    <main className={QUIZ_MAIN}>
      <div className={QUIZ_FRAME} role="status" aria-label="Loading">
        <div className={QUIZ_HEAD}>
          <div className={QUIZ_BAR}>
            <span className="-ml-1 size-11 rounded-full bg-line" />
            <BrandMark className="size-7" />
            <span className="h-4 w-20 justify-self-end rounded-full bg-line" />
          </div>
          <div className="h-2 rounded-full bg-line" />
        </div>
        <div className="flex-1 animate-pulse space-y-3 pb-4 pt-6 [@media(max-height:600px)]:pt-3">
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

export function QuizStep({ step, total, title, valid, hint = null, problem = null, onProblemSeen, fill = false, continueLabel = "Continue", onBack, onContinue, children }: Props) {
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
        onPointerDownCapture={problem ? onProblemSeen : undefined}
        className={QUIZ_FRAME}
      >
        <div className={QUIZ_HEAD}>
        <div className={QUIZ_BAR}>
          {onBack ? (
            <button type="button" onClick={onBack} aria-label="Back" className="btn-sheen -ml-1 grid size-11 place-items-center rounded-full border border-line transition-transform duration-press active:scale-[0.978]">
              <ArrowLeft size={22} strokeWidth={1.75} aria-hidden />
            </button>
          ) : (
            <span className="-ml-1 size-11" aria-hidden />
          )}
          <BrandMark className="size-7" />
          <span className="justify-self-end text-sm tabular-nums text-muted">Step {step} of {total}</span>
        </div>
        <ProgressBar value={step} max={total} label={`Step ${step} of ${total}`} />
        </div>
        <motion.div
          key={step}
          initial={reduce || shown.current === step ? false : { opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.18, ease: "easeOut" }}
          data-quiz-pane=""
          className={fill ? `${QUIZ_PANE} ${QUIZ_PANE_FILL}` : QUIZ_PANE}
        >
          <h1 ref={heading} tabIndex={-1} className="screen-title mb-5 text-balance outline-none [@media(max-height:600px)]:mb-3">{title}</h1>
          {children}
        </motion.div>
        {/* Always on screen, except while a phone's keyboard is up: there it would cover the field being typed in. */}
        <div className={fill ? `${QUIZ_FOOT} ${QUIZ_FOOT_FILL} ${hint || problem ? "" : QUIZ_FOOT_FILL_FADE}` : QUIZ_FOOT} data-quiz-foot="">
          {/* From a tablet up the line keeps its room, so Continue does not jump when the answer arrives. */}
          {problem ? (
            // Not colour alone: the mark says it is a problem. It stays until the next tap, so it cannot be missed.
            <p id={hintId} role="alert" className="mb-2 flex items-start justify-center gap-1.5 pt-1.5 text-sm leading-5 text-streak-dark md:pt-3">
              <CircleAlert size={18} strokeWidth={1.75} className="mt-px shrink-0" aria-hidden />
              <span className="min-w-0 text-balance">{problem}</span>
            </p>
          ) : (
            <p id={hintId} aria-live="polite" className={hint ? "mb-2 pt-1.5 text-center text-sm leading-5 text-muted md:pt-3" : "sr-only md:not-sr-only md:invisible md:mb-2 md:block md:h-8"}>{hint}</p>
          )}
          <Button type="submit" disabled={!valid} aria-describedby={hint || problem ? hintId : undefined} data-keyboard-action="" className="pointer-events-auto">{continueLabel}</Button>
        </div>
      </form>
    </main>
  );
}
