"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Skeleton } from "@/components/layout/AppScreen";
import { hasCompletedQuiz, readPendingQuiz, signedInDestination } from "@/lib/onboardingGate";
import { useApp } from "@/lib/store";

/**
 * After email sign-up or Google `/api/auth/callback`, the server cannot see localStorage.
 * A real pending quiz is synced to the account and Today opens; otherwise onboarding starts.
 */
export function SignedInContinue() {
  const { state, checked, commitOnboarding } = useApp();
  const router = useRouter();

  useEffect(() => {
    if (!checked) return;
    const pending = !!readPendingQuiz() || hasCompletedQuiz(state);
    const dest = signedInDestination(false, pending);
    if (dest === "/today") {
      void commitOnboarding().finally(() => router.replace("/today"));
      return;
    }
    router.replace("/onboarding");
  }, [checked, commitOnboarding, router, state]);

  return <Skeleton />;
}
