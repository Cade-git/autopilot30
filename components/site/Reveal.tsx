"use client";

import { motion, useReducedMotion } from "@/components/ui/motion";
import type { ReactNode } from "react";
import { gentle } from "@/components/ui/springs";

export function Reveal({ children, delay = 0 }: { children: ReactNode; delay?: number }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className="min-w-0"
      // The same start on the server and in the browser. With less motion asked for, it is put in place at once after loading, not on scroll.
      initial={{ opacity: 1, y: 12 }}
      animate={reduce ? { opacity: 1, y: 0 } : undefined}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.18 }}
      transition={reduce ? { duration: 0 } : { ...gentle, delay }}
    >
      {children}
    </motion.div>
  );
}
