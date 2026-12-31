"use client";

import { motion, useReducedMotion } from "@/components/ui/motion";
import type { ReactNode } from "react";
import { gentle } from "./springs";

export function Reveal({
  children,
  className = "",
  delay = 0,
  y = 28,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  y?: number;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={`min-w-0 ${className}`}
      // The same start on the server and in the browser. With less motion asked for, it is put in place at once after loading, not on scroll.
      initial={{ opacity: 1, y: Math.min(y, 12) }}
      animate={reduce ? { opacity: 1, y: 0 } : undefined}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.18 }}
      transition={reduce ? { duration: 0 } : { ...gentle, delay }}
    >
      {children}
    </motion.div>
  );
}
