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
import { TopBar } from "./TopBar";

export type ReadyState = AppState & { profile: UserProfile; targets: Targets };

export const isReady = (s: AppState): s is ReadyState => !!s.profile && !!s.targets;

/** Shell for the four tab screens: access rules, loading skeleton, top bar. The tab bar is in the root layout. */
export function AppScreen({ children }: { children: (state: ReadyState) => ReactNode }) {
  const { state, today, checked, sessionKnown, accountEmail, accountUser, commitOnboarding } = useApp();
  const router = useRouter();
  const pathname = usePathname();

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

  if (!state || !today || (sessionKnown && !signedIn && !localPreview) || finishSetup || (locked && !holdForQuiz) || (localPreview ? !isReady(state) : !hasCompletedQuiz(state)) || !isReady(state)) return <Skeleton />;
  return (
    <div className="min-h-dvh lg:pl-60">
      <TopBar />
      <main className="app-main mx-auto max-w-xl animate-fade space-y-4 px-4 pb-[calc(112px+env(safe-area-inset-bottom))] pt-4 lg:max-w-6xl lg:px-10 lg:pb-16">
        {children(state)}
      </main>
    </div>
  );
}

export function Skeleton() {
  return (
    <div className="mx-auto max-w-xl space-y-4 px-4 pt-16" role="status" aria-label="Loading">
      <div className="skeleton-block h-8 w-44 rounded-control" />
      <div className="skeleton-block h-12 rounded-full" />
      <div className="skeleton-block h-36 rounded-card" />
      <div className="skeleton-block h-52 rounded-card" />
      <div className="skeleton-block h-24 rounded-card" />
    </div>
  );
}
