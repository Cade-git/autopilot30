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
export function SignedInContinue({ returnTo = null }: { returnTo?: string | null }) {
  const { state, checked, commitOnboarding, accountUser, consented, holdingOwner } = useApp();
  const router = useRouter();

  useEffect(() => {
    if (!checked || holdingOwner) return;
    if (accountUser && consented === false) {
      router.replace(returnTo ? `/agree?next=${encodeURIComponent(returnTo)}` : "/agree");
      return;
    }
    const pending = !!readPendingQuiz() || hasCompletedQuiz(state);
    const dest = signedInDestination(false, pending);
    if (dest === "/today") {
      void commitOnboarding().finally(() => router.replace(returnTo ?? "/today"));
      return;
    }
    router.replace(returnTo === "/join" ? returnTo : state?.sharedDinners ? "/household" : "/onboarding");
  }, [accountUser, checked, commitOnboarding, consented, holdingOwner, returnTo, router, state]);

  return <Skeleton />;
}
