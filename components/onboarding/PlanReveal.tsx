"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { buttonClass } from "@/components/ui/Button";
import { SharePlanButton } from "@/components/share/SharePlanButton";
import { Dish } from "@/components/meals/Dish";
import { Card } from "@/components/ui/Card";
import { Disclaimer } from "@/components/ui/Disclaimer";
import { failureText, useToast } from "@/components/ui/Toast";
import { SIGN_UP_PATH } from "@/lib/clickwrap";
import { isPaywallEnabled } from "@/lib/flags";
import { planPreviewCta } from "@/lib/onboardingGate";
import { WhyThisNumber } from "@/components/ui/WhyThisNumber";
import { householdSize } from "@/lib/household";
import { FirstWeek } from "./FirstWeek";
import { ReminderPicks } from "./ReminderPicks";
import { shortTime } from "@/lib/mealTime";
import { currentDayNumber, getMeal, SLOT_LABEL } from "@/lib/plan";
import { dayPortions } from "@/lib/portions";
import { useApp } from "@/lib/store";
import type { DailyPlan, Targets, UserProfile } from "@/lib/types";

interface Props {
  profile: UserProfile;
  targets: Targets;
  plan: DailyPlan[];
  today: string;
  demo?: boolean;
  preview?: boolean;
  signedIn?: boolean;
}

export function PlanReveal({ profile, targets, plan, today, demo = false, preview = false, signedIn = false }: Props) {
  const router = useRouter();
  const { commitOnboarding, state } = useApp();
  const size = demo ? 1 : householdSize(state ?? {});
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const dayNumber = preview || demo ? 1 : currentDayNumber(profile.startDate, today);
  const day = plan[dayNumber - 1];
  const portions = dayPortions(day, targets.calorieTarget, targets.proteinFloorG);
  const stats = [
    { label: "Daily calories", value: targets.calorieTarget.toLocaleString("en-US") },
    { label: "Protein floor", value: `${targets.proteinFloorG} g` },
    { label: "Daily steps", value: targets.stepTarget.toLocaleString("en-US") },
  ];
  const previewCta = preview && !demo ? planPreviewCta(signedIn, isPaywallEnabled()) : null;
  const startPlan = previewCta?.action === "sync-today";
  const href = demo ? "/demo/paywall" : preview ? (isPaywallEnabled() ? "/paywall" : signedIn ? "/today" : SIGN_UP_PATH) : "/today";
  const label = startPlan
    ? "Start My Plan"
    : previewCta?.label === "Create Free Account"
      ? "Create Free Account"
      : demo || preview
        ? "Continue"
        : dayNumber === 1
          ? "Start Day 1"
          : `Back to Day ${dayNumber}`;

  async function saveAndOpenToday() {
    setBusy(true);
    const synced = await commitOnboarding();
    if (synced === "consent") {
      setBusy(false);
      router.replace("/agree?next=/onboarding");
      return;
    }
    if (synced !== "ok") {
      setBusy(false);
      toast(failureText("offline"));
      return;
    }
    router.push("/today");
  }

  return (
    <main className="mx-auto max-w-md animate-fade px-4 pb-[calc(24px+env(safe-area-inset-bottom))] pt-10">
      <h1 className="text-balance font-serif text-[32px] font-medium leading-[1.1] tracking-tight">
        {dayNumber === 1 ? "Here's your first week" : "Your 30-day EasyLean plan is ready."}
      </h1>
      <div className="mt-6 grid grid-cols-3 gap-2">
        {stats.map((s) => (
          <div key={s.label} className="rounded-card bg-pale px-1 py-4 text-center">
            <p className="text-[28px] font-bold leading-none tracking-tight tabular-nums">{s.value}</p>
            <p className="mt-2 text-xs text-muted">{s.label}</p>
          </div>
        ))}
      </div>
      {size > 1 && (
        <p className="mt-4 rounded-[18px] bg-pale px-4 py-3 text-[15px]">
          <span className="font-semibold text-link">Dinner is for {size}.</span> One recipe, one grocery list, and a plate sized for each of you. Next, you can add names and foods anyone avoids.
        </p>
      )}
      <p className="mt-4">No counting needed. Your meals are already picked to fit, and you can swap any of them. Walks are the daily movement; a gym session is optional.</p>
      {targets.floorApplied && (
        <p className="mt-3 rounded-control bg-inset p-3 text-sm text-muted">
          Your target is set at the lowest number of calories we allow.
        </p>
      )}
      <WhyThisNumber targets={targets} profile={profile} className="mt-2" />
      {preview && !demo && (
        <Link href="/onboarding?edit=1&from=plan" className="mx-auto flex min-h-11 w-fit items-center text-[15px] font-semibold text-link underline underline-offset-2">
          Change my answers
        </Link>
      )}
      {dayNumber === 1 ? <FirstWeek plan={plan} targets={targets} size={size} /> : (<>
      <h2 className="card-title mb-3 mt-8">Day {dayNumber} meals</h2>
      <div className="space-y-2">
        {day.meals.map((pm) => {
          const meal = getMeal(pm.mealId);
          return (
            <Card key={pm.slot} className="flex items-center gap-3 !p-3">
              <Dish meal={meal} className="size-14" />
              <div>
                <p className="text-xs text-muted">{SLOT_LABEL[pm.slot]} · {shortTime(meal)} · 1 plate</p>
                <p className="font-semibold leading-snug">{meal.name}</p>
              </div>
            </Card>
          );
        })}
      </div>
      </>)}
      {!demo && dayNumber === 1 && <ReminderPicks />}
      <div className="sticky bottom-[calc(12px+env(safe-area-inset-bottom))] z-10">
      {startPlan ? (
        <button type="button" disabled={busy} onClick={() => void saveAndOpenToday()} className={`${buttonClass()} mb-3 mt-6`}>
          {busy ? "Saving…" : "Start My Plan"}
        </button>
      ) : (
        <>
          <Link href={href} className={`${buttonClass()} mb-3 mt-6`}>
            {label}
          </Link>
        </>
      )}
      </div>
      {preview && !demo && !signedIn && !isPaywallEnabled() && (
        <p className="mb-6 text-center text-sm text-muted">Create your free account to unlock your plan. Free account · No credit card.</p>
      )}
      {!preview && !demo && dayNumber === 1 && (
        <Link href="/meals?tab=recipes" className={`${buttonClass("neutral")} mb-3`}>Add your favorite recipes</Link>
      )}
      <div className="mb-4">
        <SharePlanButton calorieTarget={targets.calorieTarget} proteinFloorG={targets.proteinFloorG} />
      </div>
      <Disclaimer />
    </main>
  );
}
