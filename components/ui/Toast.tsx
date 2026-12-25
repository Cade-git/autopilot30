"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";

const ToastContext = createContext<(message: string) => void>(() => {});
export const NO_CONNECTION = "That needs a connection. Check yours and try again.";
export const PLAN_LIMIT = "This purchase has reached its limit of 30 new plans.";
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);
  const show = useCallback((message: string) => setToast({ id: Date.now(), message }), []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(96px+env(safe-area-inset-bottom))] z-40">
        {toast && (
          <div className="mx-auto max-w-md px-4">
            <p key={toast.id} className="animate-fade rounded-full bg-ink px-4 py-3 text-center text-sm font-medium text-white shadow-phone">
              {toast.message}
            </p>
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}
