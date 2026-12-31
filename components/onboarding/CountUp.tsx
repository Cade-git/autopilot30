"use client";

import { motionEngine, useReducedMotionAtStart } from "@/components/ui/motion";
import { useEffect, useRef } from "react";

export function CountUp({
  value,
  suffix = "",
  delay = 0,
}: {
  value: number;
  suffix?: string;
  delay?: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduce = useReducedMotionAtStart();
  const format = (n: number) => `${Math.round(n).toLocaleString("en-US")}${suffix}`;

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const engine = motionEngine();
    if (reduce || !engine) {
      node.textContent = format(value);
      return;
    }
    node.style.willChange = "opacity";
    node.textContent = format(0);
    const controls = engine.animate(0, value, {
      duration: 0.9,
      delay: delay / 1000,
      ease: [0.2, 0.9, 0.25, 1],
      onUpdate: (latest) => {
        node.textContent = format(latest);
      },
    });
    return () => {
      controls.stop();
      node.style.willChange = "";
    };
  }, [delay, reduce, suffix, value]);

  return (
    // The finished number holds the width from the first frame (and is what a screen reader reads, once),
    // so the digits counting up on top of it never move the icon or anything beside them.
    <span className="relative inline-block whitespace-nowrap tabular-nums">
      <span className="opacity-0">{format(value)}</span>
      <span ref={ref} aria-hidden className="absolute inset-y-0 right-0">{format(reduce ? value : 0)}</span>
    </span>
  );
}
