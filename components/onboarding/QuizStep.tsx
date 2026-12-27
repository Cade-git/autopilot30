"use client";

import { ArrowLeft } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState, type ReactNode } from "react";
import { BrandMark } from "@/components/ui/BrandMark";
import { Button } from "@/components/ui/Button";
import { ProgressBar } from "@/components/ui/ProgressBar";

interface Props {
  step: number;
  total: number;
  title: string;
  valid: boolean;
  continueLabel?: string;
  onBack: () => void;
  onContinue: () => void;
  children: ReactNode;
}

const STEP_EASE = [0.22, 1, 0.36, 1] as const;

export function QuizStep({ step, total, title, valid, continueLabel = "Continue", onBack, onContinue, children }: Props) {
  const reduce = useReducedMotion();
  const [animating, setAnimating] = useState(false);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onContinue();
      }}
      className="mx-auto flex min-h-dvh max-w-md flex-col px-4 pb-[calc(24px+env(safe-area-inset-bottom))] pt-[env(safe-area-inset-top)] sm:min-h-0 sm:pt-10"
    >
      <div className="flex min-h-14 items-center justify-between">
        <button type="button" onClick={onBack} aria-label="Back" className="btn-sheen -ml-1 grid size-11 place-items-center rounded-full border border-line">
          <ArrowLeft size={22} aria-hidden />
        </button>
        <BrandMark className="size-7" />
        <span className="text-sm text-muted">Step {step} of {total}</span>
      </div>
      <ProgressBar value={step} max={total} label={`Step ${step} of ${total}`} />
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={step}
          initial={reduce ? false : { opacity: 0.2, x: 18 }}
          animate={{ opacity: 1, x: 0 }}
          exit={reduce ? undefined : { opacity: 0.2, x: -14 }}
          transition={reduce ? { duration: 0 } : { duration: 0.18, ease: STEP_EASE }}
          onAnimationStart={() => setAnimating(true)}
          onAnimationComplete={() => setAnimating(false)}
          className="flex-1 py-8"
          style={{
            transform: "translate3d(0,0,0)",
            willChange: animating && !reduce ? "transform, opacity" : "auto",
          }}
        >
          <h1 className="screen-title mb-5">{title}</h1>
          {children}
        </motion.div>
      </AnimatePresence>
      <Button type="submit" disabled={!valid}>{continueLabel}</Button>
    </form>
  );
}
