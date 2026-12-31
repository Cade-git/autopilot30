"use client";

import { AnimatePresence, motion, useReducedMotion } from "@/components/ui/motion";
import type { ReactNode } from "react";
import { spring } from "./springs";

/** Height-aware expand/collapse that stays clipped instead of jumping nearby content. */
export function Collapse({ open, children, id }: { open: boolean; children: ReactNode; id?: string }) {
  const reduce = useReducedMotion();
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          id={id}
          initial={reduce ? false : { height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={reduce ? undefined : { height: 0, opacity: 0 }}
          transition={spring}
          className="overflow-hidden"
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
