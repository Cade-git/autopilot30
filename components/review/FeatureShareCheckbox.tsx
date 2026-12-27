"use client";

import { motion, useReducedMotion } from "motion/react";
import { checkPop, checkSpring } from "@/components/ui/springs";

const CHECK_LENGTH = 20;

export function FeatureShareCheckbox({
  id,
  checked,
  onChange,
}: {
  id: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  const reduce = useReducedMotion();
  const helpId = `${id}-help`;
  const labelId = `${id}-label`;

  return (
    <label htmlFor={id} className="review-feature-row">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        aria-labelledby={labelId}
        aria-describedby={helpId}
        onChange={(event) => onChange(event.target.checked)}
        className="review-feature-input"
      />
      <motion.span
        className={`review-feature-box${checked ? " is-checked" : ""}`}
        aria-hidden
        animate={reduce || !checked ? { scale: 1 } : checkPop}
        transition={reduce ? { duration: 0 } : checkSpring}
      >
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none">
          <motion.path
            d="M6.2 12.4 10.15 16.3 17.9 7.7"
            stroke="#fff"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={false}
            animate={{
              strokeDashoffset: checked ? 0 : CHECK_LENGTH,
              opacity: checked ? 1 : 0,
            }}
            transition={reduce ? { duration: 0 } : checkSpring}
            style={{ strokeDasharray: CHECK_LENGTH }}
          />
        </svg>
      </motion.span>
      <span className="review-feature-copy">
        <span id={labelId} className="review-feature-label">
          Share my review on our website
        </span>
        <span id={helpId} className="review-feature-help">
          We may feature it on our website. Only your review is shown.
        </span>
      </span>
    </label>
  );
}
