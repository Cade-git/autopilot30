"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import type { Failure } from "@/lib/api";
import { spring } from "./springs";

const ToastContext = createContext<(message: string) => void>(() => {});
export const NO_CONNECTION = "That needs a connection. Check yours and try again.";
const UNHEALTHY_GOAL = "That weight or goal is below the healthy range for your height. Change it in Edit my stats.";
const PLAN_LIMIT = "This purchase has reached its limit of 30 new plans.";
export const failureText = (f: Failure) => (f === "limit" ? PLAN_LIMIT : f === "unhealthy" ? UNHEALTHY_GOAL : NO_CONNECTION);
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);
  const show = useCallback((message: string) => setToast({ id: Date.now(), message }), []);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(96px+env(safe-area-inset-bottom))] z-40">
        <AnimatePresence>
          {toast && (
            <motion.div
              key={toast.id}
              initial={reduce ? false : { opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduce ? undefined : { opacity: 0, y: 8 }}
              transition={spring}
              className="mx-auto max-w-md px-4"
            >
              <p className="surface-card rounded-full px-4 py-3 text-center text-sm font-medium text-ink">{toast.message}</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}
