"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { isReady, Skeleton } from "@/components/layout/AppScreen";
import { deviceOwner } from "@/lib/deviceOwner";
import { hasCompletedQuiz } from "@/lib/onboardingGate";
import { useApp } from "@/lib/store";
import { CookView } from "./CookView";
import { MemberView } from "./MemberView";
import { useHouseholdWatch } from "./useHouseholdWatch";

/** Who eats together. For the cook: how many, what suits them, and invitations. For somebody who joined: what's cooking. */
export function HouseholdScreen() {
  const app = useApp();
  const router = useRouter();
  const { state, checked, accountUser, household, refreshHousehold } = app;
  const [asked, setAsked] = useState(false);

  useEffect(() => {
    if (!checked) return;
    if (!accountUser) return setAsked(true);
    void refreshHousehold().finally(() => setAsked(true));
  }, [accountUser, checked, refreshHousehold]);
  useHouseholdWatch();

  const member = !!household && household !== "not_ready" && household.role === "member";
  const planned = !!state && isReady(state) && hasCompletedQuiz(state);
  useEffect(() => {
    if (!asked || member || planned) return;
    // Their sign-in ended on another device: the plan here stays hidden until they are back (see `veil` in lib/store.tsx).
    router.replace(!accountUser && deviceOwner() ? `/signin?next=${encodeURIComponent("/household")}` : "/onboarding");
  }, [accountUser, asked, member, planned, router]);

  if (!state || (!asked && !planned) || (!member && !planned)) return <Skeleton />;
  return (
    <main className="mx-auto max-w-md animate-fade space-y-4 px-4 pb-[calc(32px+env(safe-area-inset-bottom))] pt-[calc(8px+env(safe-area-inset-top))]">
      <Link href={planned ? "/today" : "/"} aria-label="Back" className="btn-sheen -ml-1 grid size-11 place-items-center rounded-full border border-line"><ArrowLeft size={22} aria-hidden /></Link>
      {member ? <MemberView view={household} hasPlan={planned} /> : <CookView view={household} />}
    </main>
  );
}
