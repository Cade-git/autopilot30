"use client";

import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, type ReactNode } from "react";
import { footRoomOf, scrollToShow } from "./quizLayout";

/**
 * A block that shows up after an answer. It fades in, and when `reveal` is set and the sticky button is hiding it,
 * the page moves just far enough to show it. Only on arrival: later renders never scroll.
 */
export function Arrives({ reveal, className, children }: { reveal: boolean; className?: string; children: ReactNode }) {
  const reduce = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const first = useRef({ reveal, reduce });

  useEffect(() => {
    const node = box.current;
    if (!node || !first.current.reveal) return;
    const rect = node.getBoundingClientRect();
    const foot = document.querySelector("[data-quiz-foot]")?.getBoundingClientRect().height;
    const by = scrollToShow(rect.top, rect.bottom, window.innerHeight, footRoomOf(foot));
    if (by > 0) window.scrollBy({ top: by, behavior: first.current.reduce ? "auto" : "smooth" });
  }, []);

  return (
    <motion.div
      ref={box}
      className={className}
      initial={reduce || !reveal ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
    >
      {children}
    </motion.div>
  );
}
