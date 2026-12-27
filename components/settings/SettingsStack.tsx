"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { usePathname } from "next/navigation";
import { useRef, type ReactNode } from "react";

const spring = { type: "spring" as const, stiffness: 380, damping: 38 };

export function SettingsStack({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/settings";
  const reduce = useReducedMotion();
  const previous = useRef(pathname);
  const pushing = pathname !== "/settings" && previous.current === "/settings";
  const popping = pathname === "/settings" && previous.current !== "/settings";
  previous.current = pathname;

  if (reduce) {
    return (
      <AnimatePresence mode="wait">
        <motion.div key={pathname} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
          {children}
        </motion.div>
      </AnimatePresence>
    );
  }

  const enter = pushing ? "translate3d(100%, 0, 0)" : popping ? "translate3d(-25%, 0, 0)" : "translate3d(0, 0, 0)";
  const exit = pushing ? "translate3d(-25%, 0, 0)" : popping ? "translate3d(100%, 0, 0)" : "translate3d(0, 0, 0)";

  return (
    <div className="relative overflow-x-clip">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={pathname}
          initial={{ transform: enter }}
          animate={{ transform: "translate3d(0, 0, 0)" }}
          exit={{ transform: exit }}
          transition={spring}
        >
          {children}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
