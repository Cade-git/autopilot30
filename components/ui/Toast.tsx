"use client";

import { AnimatePresence, motion, useReducedMotion } from "@/components/ui/motion";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { Failure } from "@/lib/api";
import { spring } from "./springs";

export interface ToastAction {
  actionLabel: string;
  onAction: () => void;
}

export interface ToastOptions {
  durationMs?: number;
  /** At the top of the screen, for a tap that has the next buttons right under it. */
  top?: boolean;
}

type ShowToast = (message: string, action?: ToastAction, options?: ToastOptions) => void;

const ToastContext = createContext<ShowToast>(() => {});
export const NO_CONNECTION = "That needs a connection. Check yours and try again.";
export const INVALID_WEIGHT = "That doesn't look right. Check the number and units.";
const UNHEALTHY_GOAL = "That weight or goal is below the healthy range for your height. Change it in Edit my stats.";
const PLAN_LIMIT = "You have reached this month's limit of 30 new plans.";
export const NEEDS_LIKES = "The foods you avoid rule out every meal we can plan. Remove a few of them, or change your eating style, and try again.";
export const failureText = (f: Failure) =>
  f === "limit" ? PLAN_LIMIT : f === "unhealthy" ? UNHEALTHY_GOAL : f === "needs_likes" ? NEEDS_LIKES : f === "invalid" ? INVALID_WEIGHT : NO_CONNECTION;
export const useToast = () => useContext(ToastContext);

/** A message someone is on when its time is up stays, and this long after they leave it. */
const LOOK_AGAIN_MS = 2000;

/** Closes after `ms`, but never while it is in use. Returns the way to call it off. */
export function closeWhenFree(ms: number, inUse: () => boolean, close: () => void): () => void {
  let timer = setTimeout(function look() {
    if (inUse()) timer = setTimeout(look, LOOK_AGAIN_MS);
    else close();
  }, ms);
  return () => clearTimeout(timer);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ id: number; message: string; action?: ToastAction; durationMs: number; top: boolean } | null>(null);
  const show = useCallback<ShowToast>((message, action, options) => {
    setToast({
      id: Date.now(),
      message,
      action,
      durationMs: options?.durationMs ?? (action ? 6000 : 4000),
      top: options?.top ?? false,
    });
  }, []);
  const reduce = useReducedMotion();
  const lane = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!toast) return;
    return closeWhenFree(toast.durationMs, () => !!lane.current?.querySelector("button:hover, button:focus"), () => setToast(null));
  }, [toast]);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div ref={lane} aria-live="polite" className="toast-lane">
        <AnimatePresence>
          {toast && (
            <motion.div
              key={toast.id}
              initial={reduce ? false : { opacity: 0, y: toast.top ? -12 : 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduce ? undefined : { opacity: 0, y: toast.top ? -8 : 8 }}
              transition={spring}
              className={`mx-auto max-w-md px-4 ${toast.top ? "toast-top fixed inset-x-0 top-[calc(8px+env(safe-area-inset-top))]" : ""}`}
            >
              {/* Only the button takes a tap: a tap on the words reaches whatever the notice is sitting over. */}
              <div className="float-surface flex min-h-12 items-center gap-2 rounded-sheet px-4 py-2 text-sm font-medium text-ink">
                <p className="min-w-0 flex-1 text-balance text-center">{toast.message}</p>
                {toast.action && (
                  <button
                    type="button"
                    className="pointer-events-auto inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center px-2 font-semibold text-action"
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
