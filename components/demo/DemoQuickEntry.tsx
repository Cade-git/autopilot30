"use client";

import { useRouter } from "next/navigation";
import { useApp } from "@/lib/store";

/** 1-tap path into the pre-populated demo app, isolated from real accounts. */
export function DemoQuickEntry() {
  const { jumpToDemoApp } = useApp();
  const router = useRouter();

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-40 flex justify-end px-4 pt-[calc(12px+env(safe-area-inset-top))]">
      <button
        type="button"
        onClick={() => {
          jumpToDemoApp();
          router.push("/today");
        }}
        className="pointer-events-auto min-h-11 rounded-full border border-line bg-surface/95 px-3 text-sm font-semibold text-action shadow-card"
      >
        Jump straight to Demo App →
      </button>
    </div>
  );
}
