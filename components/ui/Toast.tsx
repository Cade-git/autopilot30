"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import type { Failure } from "@/lib/api";
import { spring } from "./springs";

export interface ToastAction {
  actionLabel: string;
  onAction: () => void;
}

type ShowToast = (message: string, action?: ToastAction, options?: { durationMs?: number }) => void;

const ToastContext = createContext<ShowToast>(() => {});
export const NO_CONNECTION = "That needs a connection. Check yours and try again.";
export const INVALID_WEIGHT = "That doesn't look right. Check the number and units.";
const UNHEALTHY_GOAL = "That weight or goal is below the healthy range for your height. Change it in Edit my stats.";
const PLAN_LIMIT = "You have reached this month's limit of 30 new plans.";
export const NEEDS_LIKES = "Your disliked foods and diet rule out every meal we can plan. Remove a few disliked foods, or change your diet preference, and try again.";
export const failureText = (f: Failure) =>
  f === "limit" ? PLAN_LIMIT : f === "unhealthy" ? UNHEALTHY_GOAL : f === "needs_likes" ? NEEDS_LIKES : f === "invalid" ? INVALID_WEIGHT : NO_CONNECTION;
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ id: number; message: string; action?: ToastAction; durationMs: number } | null>(null);
  const show = useCallback<ShowToast>((message, action, options) => {
    setToast({
      id: Date.now(),
      message,
      action,
      durationMs: options?.durationMs ?? (action ? 6000 : 4000),
    });
  }, []);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), toast.durationMs);
    return () => window.clearTimeout(timer);
  }, [toast]);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(118px+env(safe-area-inset-bottom))] z-40">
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
              <div className="glass-nav pointer-events-auto flex min-h-11 items-center gap-2 rounded-full px-4 py-2 text-sm font-medium text-ink">
                <p className="min-w-0 flex-1 text-center">{toast.message}</p>
                {toast.action && (
                  <button
                    type="button"
                    className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center px-2 font-semibold text-action"
                    onClick={() => {
                      toast.action?.onAction();
                      setToast(null);
                    }}
                  >
                    {toast.action.actionLabel}
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}
