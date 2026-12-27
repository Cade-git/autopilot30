"use client";

import { ChevronLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { AppScreen, type ReadyState } from "@/components/layout/AppScreen";

export function SettingsSubpage({ title, children }: { title: string; children: (state: ReadyState) => ReactNode }) {
  const router = useRouter();
  return (
    <AppScreen topBar={false}>
      {(state) => (
        <div className="min-h-dvh lg:-ml-60 lg:w-[calc(100%+15rem)]">
          <header className="sticky top-0 z-20 border-b border-line bg-[rgb(255_255_255_/_0.78)] pt-[env(safe-area-inset-top)] backdrop-blur-[16px]">
            <div className="relative mx-auto flex h-[52px] max-w-xl items-center px-2 lg:max-w-6xl">
              <button
                type="button"
                aria-label="Back"
                className="grid size-11 place-items-center text-accent"
                onClick={() => router.push("/settings")}
              >
                <ChevronLeft size={28} />
              </button>
              <h1 className="pointer-events-none absolute inset-x-14 truncate text-center font-sans text-[17px] font-semibold tracking-normal">
                {title}
              </h1>
            </div>
          </header>
          <div className="mx-auto max-w-xl space-y-4 px-4 py-4 lg:max-w-6xl lg:px-10">{children(state)}</div>
        </div>
      )}
    </AppScreen>
  );
}
