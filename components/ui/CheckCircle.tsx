"use client";

import { Check } from "lucide-react";
import { motion, useReducedMotion } from "@/components/ui/motion";
import { checkPop, checkSpring } from "./springs";

export function CheckCircle({ done }: { done: boolean }) {
  const reduce = useReducedMotion();
  return (
    <span
      aria-hidden
      className={`grid size-7 shrink-0 place-items-center rounded-full border-2 transition-colors ${
        done ? "border-action bg-action text-white" : "border-muted/80 bg-surface"
      }`}
    >
      {done && (
        <motion.span initial={reduce ? false : { scale: 1 }} animate={reduce ? { scale: 1 } : checkPop} transition={checkSpring}>
          <Check size={16} strokeWidth={3} />
        </motion.span>
      )}
    </span>
  );
}
