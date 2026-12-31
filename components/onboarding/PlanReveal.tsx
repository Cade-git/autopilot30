"use client";

import { Beef, Flame, Footprints } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useLayoutEffect, useState } from "react";
import { buttonClass } from "@/components/ui/Button";
import { SharePlanButton } from "@/components/share/SharePlanButton";
import { Dish } from "@/components/meals/Dish";
import { Card } from "@/components/ui/Card";
import { Disclaimer } from "@/components/ui/Disclaimer";
import { failureText, useToast } from "@/components/ui/Toast";
import { revealSpring, softSpring } from "@/components/ui/springs";
import { SIGN_UP_PATH } from "@/lib/clickwrap";
import { isPaywallEnabled } from "@/lib/flags";
import { planPreviewCta } from "@/lib/onboardingGate";
import { WhyThisNumber } from "@/components/ui/WhyThisNumber";
import { FirstWeek } from "./FirstWeek";
import { ReminderPicks } from "./ReminderPicks";
import { shortTime } from "@/lib/mealTime";
import { currentDayNumber, getMeal, SLOT_LABEL } from "@/lib/plan";
import { useApp } from "@/lib/store";
import type { DailyPlan, Targets, UserProfile } from "@/lib/types";
import { currentPlanRevealQuizId, hasSeenPlanReveal, markPlanRevealSeen } from "@/lib/ui/planRevealSeen";
import { CountUp } from "./CountUp";
import { PlanBuilding } from "./PlanBuilding";
import { ProjectedCurve } from "./ProjectedCurve";

let builtQuizId: string | null = null;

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
  const { commitOnboarding } = useApp();
  const toast = useToast();
  const reduce = useReducedMotion();
  const quizId = typeof window === "undefined" ? "session" : currentPlanRevealQuizId();
  const [busy, setBusy] = useState(false);
  const [replay, setReplay] = useState(builtQuizId === quizId);
  const [building, setBuilding] = useState(() => builtQuizId !== quizId && !reduce);
  const [skip, setSkip] = useState(false);

  useLayoutEffect(() => {
    const id = currentPlanRevealQuizId();
    if (builtQuizId === id || hasSeenPlanReveal(id)) {
      builtQuizId = id;
      setReplay(true);
      setBuilding(false);
    }
  }, []);

  const dayNumber = preview || demo ? 1 : currentDayNumber(profile.startDate, today);
  const day = plan[dayNumber - 1];
  const stats = [
    { label: "Daily calories", value: targets.calorieTarget, icon: Flame, suffix: "" },
    { label: "Protein floor", value: targets.proteinFloorG, icon: Beef, suffix: " g" },
    { label: "Daily steps", value: targets.stepTarget, icon: Footprints, suffix: "" },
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

  const finishBuild = useCallback(() => {
    const id = currentPlanRevealQuizId();
    builtQuizId = id;
    markPlanRevealSeen(id);
    setBuilding(false);
  }, []);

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

  if (building) return <PlanBuilding onDone={finishBuild} />;

  const instant = skip || reduce || replay;

  return (
    <main
      className="mx-auto max-w-md px-4 pb-[calc(64px+env(safe-area-inset-bottom))] pt-10"
      onClick={() => {
        setSkip(true);
        markPlanRevealSeen(currentPlanRevealQuizId());
      }}
    >
      <motion.h1
        className="text-balance font-serif text-[32px] font-medium leading-[1.1] tracking-tight"
        initial={instant ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={instant ? { duration: 0 } : revealSpring}
      >
        {dayNumber === 1 ? "Here's your first week" : "Your 30-day EasyLean plan is ready."}
      </motion.h1>
      <div className="mt-6 grid grid-cols-3 gap-2">
        {stats.map((s, i) => (
          <motion.div
            key={s.label}
            className="surface-card rounded-card px-1 py-4 text-center"
            initial={instant ? false : { opacity: 0, y: 10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={instant ? { duration: 0 } : { ...revealSpring, delay: 0.15 + i * 0.08 }}
          >
            <s.icon size={20} strokeWidth={1.75} className="mx-auto text-action" aria-hidden />
            <p className="mt-2 text-[28px] font-bold leading-none tracking-tight tabular-nums">
              {instant ? `${s.value.toLocaleString("en-US")}${s.suffix}` : <CountUp value={s.value} suffix={s.suffix} delay={150 + i * 80} />}
            </p>
            <p className="mt-2 text-xs text-muted">{s.label}</p>
          </motion.div>
        ))}
      </div>
      <ProjectedCurve startKg={profile.startWeightKg} goalKg={profile.goalWeightKg} units={profile.units} targets={targets} animate={!instant} />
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
      {dayNumber === 1 ? <FirstWeek plan={plan} targets={targets} /> : (<>
      <h2 className="card-title mb-3 mt-8">Day {dayNumber} meals</h2>
      <div className="space-y-2">
        {day.meals.map((pm, i) => {
          const meal = getMeal(pm.mealId);
          return (
            <motion.div
              key={pm.slot}
              initial={instant ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={instant ? { duration: 0 } : { ...softSpring, delay: 1.6 + i * 0.06 }}
            >
              <Card className="flex items-center gap-3 !p-3">
                <Dish meal={meal} className="size-14" />
                <div>
                  <p className="text-xs text-muted">{SLOT_LABEL[pm.slot]} · {shortTime(meal)} · 1 plate</p>
                  <p className="font-semibold leading-snug">{meal.name}</p>
                </div>
              </Card>
            </motion.div>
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
