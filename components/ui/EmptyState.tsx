"use client";

import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { Card } from "./Card";
import { softSpring } from "./springs";

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon?: ReactNode;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={reduce ? { duration: 0.12 } : softSpring}
    >
      <Card className="flex flex-col items-center px-5 py-8 text-center">
        {icon && (
          <span className="grid size-14 place-items-center rounded-full bg-pale text-action [&_svg]:size-6 [&_svg]:stroke-[1.75]" aria-hidden>
            {icon}
          </span>
        )}
        <p className="mt-3 font-serif text-[20px] font-medium tracking-[-0.03em] text-ink">{title}</p>
        <p className="mt-1.5 max-w-[30ch] text-[15px] leading-[1.45] text-muted">{body}</p>
        {action && <div className="mt-4 w-full max-w-[280px]">{action}</div>}
      </Card>
    </motion.div>
  );
}
