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
import { endOpening } from "@/lib/ui/openingPhoto";
import type { AppState, Targets, UserProfile } from "@/lib/types";
import { mainClass, ScreenSkeleton } from "./ScreenSkeleton";
import { TopBar } from "./TopBar";
import { useTabPane } from "./tabPane";

export type ReadyState = AppState & { profile: UserProfile; targets: Targets };

export const isReady = (s: AppState): s is ReadyState => !!s.profile && !!s.targets;

/** Shell for the four tab screens: access rules, loading skeleton, top bar. The tab bar is in the root layout. */
export function AppScreen({ children }: { children: (state: ReadyState) => ReactNode }) {
  const { state, today, checked, sessionKnown, accountEmail, accountUser, commitOnboarding, holdingOwner } = useApp();
  const router = useRouter();
  const address = usePathname();
  // Kept alive by the tab pager, a screen is drawn for its own tab while the address may name another.
  const pane = useTabPane();
  const pathname = pane ?? address;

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
    // Somebody who joined a household without a plan of their own.
    else if (needsProfile) router.replace(state?.sharedDinners ? "/household" : "/onboarding");
  }, [checked, commitOnboarding, demo, filming, finishSetup, holdForQuiz, locked, needsProfile, pathname, router, sessionKnown, signedIn, state]);

  const waiting = holdingOwner || !state || !today || (sessionKnown && !signedIn && !localPreview) || finishSetup || (locked && !holdForQuiz) || (localPreview ? !isReady(state) : !hasCompletedQuiz(state)) || !isReady(state);
  useEffect(() => {
    if (!waiting) endOpening();
  }, [waiting]);
  if (waiting) return <ScreenSkeleton pathname={pathname} />;
  return (
    <div className="min-h-dvh lg:pl-60">
      <TopBar />
      {/* No fade in: the outline has the same shapes in the same places, and a fade only made the words arrive later. */}
      <main className={`app-main ${mainClass(pathname)}`}>
        {children(state)}
      </main>
    </div>
  );
}

/** For screens outside the tabs. */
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
