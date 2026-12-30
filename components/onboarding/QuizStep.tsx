"use client";

import { ArrowLeft } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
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
  continueLabel?: string;
  onBack: () => void;
  onContinue: () => void;
  children: ReactNode;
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
    <main>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) onContinue();
        }}
        className="group mx-auto flex min-h-dvh max-w-md flex-col px-5 pt-[env(safe-area-inset-top)] sm:min-h-0 sm:pt-10"
      >
        <div className="flex min-h-14 items-center justify-between">
          <button type="button" onClick={onBack} aria-label="Back" className="btn-sheen -ml-1 grid size-11 place-items-center rounded-full border border-line">
            <ArrowLeft size={22} aria-hidden />
          </button>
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
          <h1 ref={heading} tabIndex={-1} className="screen-title mb-5 outline-none">{title}</h1>
          {children}
        </motion.div>
        {/* Always on screen, except while a phone's keyboard is up: there it would cover the field being typed in. */}
        <div className="pointer-events-none sticky bottom-0 z-10 -mx-5 bg-gradient-to-t from-page from-75% to-transparent px-5 pb-[calc(16px+env(safe-area-inset-bottom))] pt-6 [@media(pointer:coarse)]:group-has-[input:focus]:static">
          <p id={hintId} aria-live="polite" className={hint ? "mb-2 text-center text-sm text-muted" : "sr-only"}>{hint}</p>
          <Button type="submit" disabled={!valid} aria-describedby={hint ? hintId : undefined} data-keyboard-action="" className="pointer-events-auto">{continueLabel}</Button>
        </div>
      </form>
    </main>
  );
}
