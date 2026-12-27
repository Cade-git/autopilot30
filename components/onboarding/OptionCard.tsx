"use client";

import { Check } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { memo } from "react";
import { checkPop, checkSpring } from "@/components/ui/springs";

interface Props {
  label: string;
  description?: string;
  selected: boolean;
  onSelect: () => void;
}

export const OptionCard = memo(function OptionCard({ label, description, selected, onSelect }: Props) {
  const reduce = useReducedMotion();
  return (
    <motion.button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      whileTap={reduce ? undefined : { scale: 0.985 }}
      className={`flex min-h-[60px] w-full items-center justify-between gap-3 rounded-card border-2 px-4 py-3 text-left transition-colors ${
        selected ? "border-accent bg-pale" : "surface-card border-line"
      }`}
    >
      <span>
        <span className="block font-bold">{label}</span>
        {description && <span className="block text-sm text-muted">{description}</span>}
      </span>
      {selected && (
        <motion.span initial={reduce ? false : { scale: 1 }} animate={reduce ? { scale: 1 } : checkPop} transition={checkSpring}>
          <Check size={22} strokeWidth={3} className="shrink-0 text-action" aria-hidden />
        </motion.span>
      )}
    </motion.button>
  );
});
