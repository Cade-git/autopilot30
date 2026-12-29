"use client";

import { animate, useReducedMotion } from "motion/react";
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
  const reduce = useReducedMotion();

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const format = (n: number) => `${Math.round(n).toLocaleString("en-US")}${suffix}`;
    if (reduce) {
      node.textContent = format(value);
      return;
    }
    node.style.willChange = "opacity";
    node.textContent = format(0);
    const controls = animate(0, value, {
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

  return <span ref={ref}>{`${value.toLocaleString("en-US")}${suffix}`}</span>;
}
