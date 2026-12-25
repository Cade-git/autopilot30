"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import type { ReactNode } from "react";
import { DEMO_MODE } from "@/lib/config";
import { getCheckIn } from "@/lib/checkin";
import { useApp } from "@/lib/store";
import type { AppState, Targets, UserProfile } from "@/lib/types";
import { BottomNav } from "./BottomNav";
import { TopBar } from "./TopBar";

export type ReadyState = AppState & { profile: UserProfile; targets: Targets };

const isReady = (s: AppState): s is ReadyState => !!s.profile && !!s.targets;

/** Shell for the four tab screens: access rules, loading skeleton, top bar, bottom nav. */
export function AppScreen({ children }: { children: (state: ReadyState) => ReactNode }) {
  const { state, today } = useApp();
  const router = useRouter();

  const locked = !!state && !DEMO_MODE && state.access === "none";
  const needsProfile = !!state && !isReady(state);

  useEffect(() => {
    if (locked) router.replace("/");
    else if (needsProfile) router.replace("/onboarding");
  }, [locked, needsProfile, router]);

  if (!state || !today || locked || !isReady(state)) return <Skeleton />;
  return (
    <div className="min-h-dvh lg:pl-60">
      <TopBar />
      <main className="mx-auto max-w-xl animate-fade space-y-4 px-4 pb-[calc(96px+env(safe-area-inset-bottom))] pt-4 lg:max-w-6xl lg:px-10 lg:pb-16">
        {children(state)}
      </main>
      <BottomNav alertOnToday={getCheckIn(state, today) !== null} />
    </div>
  );
}

export function Skeleton() {
  return (
    <div className="mx-auto max-w-xl animate-pulse space-y-3 px-4 pt-16" role="status" aria-label="Loading">
      <div className="h-8 w-40 rounded-control bg-line" />
      <div className="h-40 rounded-card bg-line" />
      <div className="h-28 rounded-card bg-line" />
      <div className="h-28 rounded-card bg-line" />
    </div>
  );
}
