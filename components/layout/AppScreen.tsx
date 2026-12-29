"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import type { ReactNode } from "react";
import { SIGN_UP_PATH } from "@/lib/clickwrap";
import { isDemo, isFilming } from "@/lib/demo";
import { demoSessionActive } from "@/lib/demoSession";
import { filmingSessionActive } from "@/lib/filming";
import { isPaywallEnabled } from "@/lib/flags";
import { hasCompletedQuiz, hasIncompleteQuizPlan } from "@/lib/onboardingGate";
import { FINISH_SETUP_PATH, shouldShowFinishSetup } from "@/lib/profile/finishSetup";
import { useApp } from "@/lib/store";
import type { AppState, Targets, UserProfile } from "@/lib/types";
import { useTabPane } from "./TabPane";
import { TopBar } from "./TopBar";

export type ReadyState = AppState & { profile: UserProfile; targets: Targets };

export const isReady = (s: AppState): s is ReadyState => !!s.profile && !!s.targets;

const SCREEN_TITLE: Record<string, string> = {
  "/today": "Today",
  "/meals": "Meals",
  "/groceries": "Groceries",
  "/progress": "Progress",
  "/settings": "Settings",
};

/** Shell for the four tab screens: access rules, loading skeleton, top bar. The tab bar is in the root layout. */
export function AppScreen({ children }: { children: (state: ReadyState) => ReactNode }) {
  const { state, today, checked, sessionKnown, accountEmail, accountUser, commitOnboarding } = useApp();
  const router = useRouter();
  const pathname = usePathname();
  const pane = useTabPane();
  const screenPath = pane?.path ?? pathname;

  const demo = typeof window !== "undefined" && demoSessionActive();
  const filming = typeof window !== "undefined" && (filmingSessionActive() || isFilming(state));
  const sample = isDemo(state);
  const localPreview = demo || filming;
  const signedIn = !!accountUser || !!accountEmail;
  const locked = state?.access === "none";
  const needsProfile = !!state && (localPreview ? !isReady(state) : !hasCompletedQuiz(state));
  const pendingQuiz = !localPreview && hasCompletedQuiz(state);
  const finishSetup = shouldShowFinishSetup(state, {
    signedIn,
    demo: demo || sample,
    filming,
    pathname: typeof window === "undefined" ? "" : window.location.pathname,
    onboarding: false,
  });
  // Free launch: a signed-in person with a real local quiz may open Today while the quiz syncs.
  const holdForQuiz = signedIn && pendingQuiz && !isPaywallEnabled();

  useEffect(() => {
    if (!checked) return;
    if (demo) {
      if (needsProfile) router.replace("/demo");
      else if (locked) router.replace("/demo/paywall");
      return;
    }
    if (filming) return;
    // Local-only profile copies are not a sign-in. Middleware is the real gate; this is the backup.
    if (sessionKnown && !signedIn) {
      const next = pathname && pathname.startsWith("/") ? pathname : "/today";
      router.replace(`/signin?next=${encodeURIComponent(next)}`);
      return;
    }
    // Google OAuth can land here with a real quiz still only on this device.
    if (holdForQuiz) {
      void commitOnboarding();
      return;
    }
    if (finishSetup) {
      router.replace(FINISH_SETUP_PATH);
      return;
    }
    if (locked) {
      router.replace(
        hasCompletedQuiz(state) || hasIncompleteQuizPlan(state) ? (isPaywallEnabled() ? "/paywall" : SIGN_UP_PATH) : "/signin",
      );
    }
    else if (needsProfile) router.replace("/onboarding");
  }, [checked, commitOnboarding, demo, filming, finishSetup, holdForQuiz, locked, needsProfile, pathname, router, sessionKnown, signedIn, state]);

  const waiting = !state || !today || (sessionKnown && !signedIn && !localPreview) || finishSetup || (locked && !holdForQuiz) || (localPreview ? !isReady(state) : !hasCompletedQuiz(state)) || !isReady(state);
  const body = waiting || !isReady(state) ? <Skeleton pathname={screenPath} /> : children(state);
  if (pane) {
    return (
      <main className="app-main mx-auto max-w-xl space-y-5 px-5 pb-[calc(144px+env(safe-area-inset-bottom))] pt-5 lg:max-w-6xl lg:px-10 lg:pb-16">
        {body}
      </main>
    );
  }
  return (
    <div className="min-h-dvh lg:pl-60">
      <TopBar />
      <main className="app-main mx-auto max-w-xl space-y-4 px-4 pb-[calc(112px+env(safe-area-inset-bottom))] pt-4 lg:max-w-6xl lg:px-10 lg:pb-16">
        {body}
      </main>
    </div>
  );
}

function Bone({ className }: { className: string }) {
  return <div className={`skeleton-block ${className}`} />;
}

export function Skeleton({ pathname = "" }: { pathname?: string }) {
  const title = SCREEN_TITLE[pathname] ?? "EasyLean";
  return (
    <div className="space-y-4" role="status" aria-label="Loading">
      {pathname !== "/today" && <h1 className="screen-title">{title}</h1>}
      {pathname === "/today" && (
        <>
          <Bone className="h-9 w-48 rounded-control" />
          <Bone className="h-11 rounded-full" />
          <Bone className="h-1.5 rounded-full" />
          <Bone className="h-36 rounded-card" />
          <Bone className="h-56 rounded-card" />
          <Bone className="h-24 rounded-card" />
        </>
      )}
      {pathname === "/meals" && (
        <>
          <Bone className="h-12 rounded-control" />
          <div className="flex flex-wrap gap-2">
            <Bone className="h-11 w-28 rounded-full" />
            <Bone className="h-11 w-28 rounded-full" />
            <Bone className="h-11 w-28 rounded-full" />
            <Bone className="h-11 w-28 rounded-full" />
            <Bone className="h-11 w-36 rounded-full" />
          </div>
          <Bone className="h-24 rounded-card" />
          <Bone className="h-28 rounded-card" />
          <Bone className="h-28 rounded-card" />
        </>
      )}
      {pathname === "/groceries" && (
        <>
          <Bone className="h-11 rounded-full" />
          <Bone className="h-4 w-28 rounded-control" />
          <Bone className="h-1.5 rounded-full" />
          <div className="flex gap-2">
            <Bone className="h-11 w-40 rounded-full" />
            <Bone className="h-11 w-32 rounded-full" />
          </div>
          <Bone className="h-40 rounded-card" />
          <Bone className="h-40 rounded-card" />
        </>
      )}
      {pathname === "/progress" && (
        <>
          <Bone className="h-32 rounded-card" />
          <div className="grid grid-cols-2 gap-3">
            <Bone className="h-24 rounded-card" />
            <Bone className="h-24 rounded-card" />
            <Bone className="h-24 rounded-card" />
            <Bone className="h-24 rounded-card" />
          </div>
          <Bone className="h-60 rounded-card" />
        </>
      )}
      {pathname === "/settings" && (
        <>
          <div className="surface-card flex min-h-[76px] items-center gap-3 rounded-card p-4">
            <Bone className="size-12 shrink-0 rounded-card" />
            <div className="flex-1 space-y-2">
              <Bone className="h-5 w-40 rounded-control" />
              <Bone className="h-4 w-52 rounded-control" />
            </div>
          </div>
          <Bone className="h-[52px] rounded-card" />
          <Bone className="h-[52px] rounded-card" />
          <Bone className="h-[52px] rounded-card" />
          <Bone className="h-[52px] rounded-card" />
          <Bone className="h-[52px] rounded-card" />
        </>
      )}
      {!SCREEN_TITLE[pathname] && (
        <>
          <Bone className="h-8 w-44 rounded-control" />
          <Bone className="h-36 rounded-card" />
          <Bone className="h-28 rounded-card" />
        </>
      )}
    </div>
  );
}
