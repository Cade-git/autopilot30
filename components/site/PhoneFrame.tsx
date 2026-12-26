"use client";

import type { ReactNode } from "react";
import { APP_NAME } from "@/lib/config";

export function PhoneFrame({
  children,
  className = "",
  label = `Interactive ${APP_NAME} preview`,
}: {
  children: ReactNode;
  className?: string;
  label?: string;
}) {
  return (
    <div
      role="region"
      aria-label={label}
      className={`relative mx-auto w-[min(300px,calc(100vw-32px))] ${className}`}
    >
      <div className="pointer-events-none absolute -inset-10 rounded-full bg-[radial-gradient(closest-side,rgb(var(--accent)/0.22),transparent)] blur-2xl" />
      <div className="relative rounded-[46px] bg-ink p-[9px] shadow-phone ring-1 ring-white/15">
        <div className="relative overflow-hidden rounded-[38px] bg-canvas text-ink">
          <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex justify-center pt-2.5">
            <div className="h-[22px] w-[92px] rounded-full bg-ink" />
          </div>
          <div className="flex h-[min(620px,calc(100svh-132px))] min-h-[520px] flex-col pt-8">{children}</div>
        </div>
      </div>
    </div>
  );
}
