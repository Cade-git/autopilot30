"use client";

import { ArrowLeft } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useRef, type ReactNode } from "react";
import { BrandMark } from "@/components/ui/BrandMark";
import { Button } from "@/components/ui/Button";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { pillSpring } from "@/components/ui/springs";

interface Props {
  step: number;
  total: number;
  title: string;
  valid: boolean;
  continueLabel?: string;
  disabledHint?: string;
  onBack: () => void;
  onContinue: () => void;
  children: ReactNode;
}

export function QuizStep({
  step,
  total,
  title,
  valid,
  continueLabel = "Continue",
  disabledHint = "Fill in this step to continue",
  onBack,
  onContinue,
  children,
}: Props) {
  const reduce = useReducedMotion();
  const prev = useRef(step);
  const forward = step >= prev.current;
  prev.current = step;
  const enterX = forward ? 24 : -24;
  const exitX = forward ? -16 : 16;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onContinue();
      }}
      className="mx-auto flex min-h-dvh max-w-md flex-col px-4 pb-[calc(24px+env(safe-area-inset-bottom))] pt-[env(safe-area-inset-top)] sm:min-h-0 sm:pt-10"
    >
      <div className="flex min-h-14 items-center justify-between">
        <button type="button" onClick={onBack} aria-label="Back" className="btn-sheen press -ml-1 grid size-11 place-items-center rounded-full border border-line">
          <ArrowLeft size={22} strokeWidth={1.75} aria-hidden />
        </button>
        <BrandMark className="size-7" />
        <span className="text-sm text-muted">Step {step} of {total}</span>
      </div>
      <ProgressBar value={step} max={total} label={`Step ${step} of ${total}`} className="h-1.5" />
      <div className="relative flex-1">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div
          key={step}
          initial={reduce ? { opacity: 0 } : { opacity: 0, x: enterX }}
          animate={{ opacity: 1, x: 0 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, x: exitX }}
          transition={reduce ? { duration: 0.12 } : pillSpring}
          className="flex-1 pb-6 pt-6"
        >
          <h1 className="screen-title mb-5">{title}</h1>
          {children}
        </motion.div>
      </AnimatePresence>
      </div>
      <div className="min-h-5">
        <p
          className={`text-center text-[13px] text-muted transition-opacity duration-[180ms] ${valid ? "opacity-0" : "opacity-100"}`}
          aria-hidden={valid}
        >
          {disabledHint}
        </p>
      </div>
      <Button type="submit" disabled={!valid} data-keyboard-action="" className="mt-3">{continueLabel}</Button>
    </form>
  );
}
