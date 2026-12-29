"use client";

import { Beef, Flame, Footprints } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useLayoutEffect, useState } from "react";
import { buttonClass } from "@/components/ui/Button";
import { SharePlanButton } from "@/components/share/SharePlanButton";
import { Dish } from "@/components/meals/Dish";
import { Disclaimer } from "@/components/ui/Disclaimer";
import { failureText, useToast } from "@/components/ui/Toast";
import { revealSpring, softSpring } from "@/components/ui/springs";
import { SIGN_UP_PATH } from "@/lib/clickwrap";
import { isPaywallEnabled } from "@/lib/flags";
import { planPreviewCta } from "@/lib/onboardingGate";
import { currentDayNumber, getMeal, SLOT_LABEL } from "@/lib/plan";
import { dayPortions, formatPortion } from "@/lib/portions";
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
  const portions = dayPortions(day, targets.calorieTarget);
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
      className="mx-auto max-w-md px-5 pb-[calc(24px+env(safe-area-inset-bottom))] pt-10"
      onClick={() => {
        setSkip(true);
        markPlanRevealSeen(currentPlanRevealQuizId());
      }}
    >
      <motion.h1
        className="large-title text-balance"
        initial={instant ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={instant ? { duration: 0 } : revealSpring}
      >
        {preview || demo ? "Your personalized Day-1 plan" : "Your 30-day EasyLean plan is ready."}
      </motion.h1>
      <div className="mt-6 grid grid-cols-1 gap-4 min-[360px]:grid-cols-3">
        {[
          { label: "Daily calories", value: targets.calorieTarget, icon: Flame, suffix: "" },
          { label: "Protein floor", value: targets.proteinFloorG, icon: Beef, suffix: " g" },
          { label: "Daily steps", value: targets.stepTarget, icon: Footprints, suffix: "" },
        ].map((s, i) => (
          <motion.div
            key={s.label}
            className="surface-card rounded-card px-1 py-4 text-center"
            initial={instant ? false : { opacity: 0, y: 10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={instant ? { duration: 0 } : { ...revealSpring, delay: 0.15 + i * 0.08 }}
          >
            <s.icon size={20} strokeWidth={1.75} className="mx-auto text-action" aria-hidden />
            <p className="numeral mt-2 text-ink">
              {instant ? `${s.value.toLocaleString("en-US")}${s.suffix}` : <CountUp value={s.value} suffix={s.suffix} delay={150 + i * 80} />}
            </p>
            <p className="mt-2 text-[12px] font-semibold text-muted">{s.label}</p>
          </motion.div>
        ))}
      </div>
      <ProjectedCurve startKg={profile.startWeightKg} goalKg={profile.goalWeightKg} units={profile.units} animate={!instant} />
      <p className="mt-4">No counting needed — your meals are already picked to fit. Walks are the daily movement; a gym session is optional.</p>
      {targets.floorApplied && (
        <p className="mt-3 rounded-control bg-inset p-3 text-sm text-muted">
          Your target is set at the lowest number of calories we allow.
        </p>
      )}
      <h2 className="card-title mb-3 mt-8">{preview || demo ? "Day 1 meals" : `Day ${dayNumber} meals`}</h2>
      <div className="space-y-4">
        {day.meals.map((pm, i) => {
          const meal = getMeal(pm.mealId);
          return (
            <motion.div
              key={pm.slot}
              className="surface-card flex items-center gap-3 rounded-card p-3"
              initial={instant ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={instant ? { duration: 0 } : { ...softSpring, delay: 1.6 + i * 0.06 }}
            >
              <Dish meal={meal} className="size-16" priority />
              <div>
                <p className="text-[12px] font-semibold text-action">{SLOT_LABEL[pm.slot]}</p>
                <p className="text-[16px] font-semibold leading-snug">{meal.name}</p>
                <p className="text-[13px] text-muted">{meal.prepMinutes} min · {formatPortion(portions[pm.slot].portion)}</p>
              </div>
            </motion.div>
          );
        })}
      </div>
      <motion.div
        initial={instant ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={instant ? { duration: 0 } : { ...softSpring, delay: 1.9 }}
      >
        {startPlan ? (
          <button type="button" disabled={busy} onClick={() => void saveAndOpenToday()} className={`${buttonClass()} mb-6 mt-6 min-h-14`}>
            {busy ? "Saving…" : "Start My Plan"}
          </button>
        ) : (
          <>
            <Link href={href} className={`${buttonClass()} mb-3 mt-6 min-h-14`}>
              {label}
            </Link>
            {preview && !demo && !signedIn && !isPaywallEnabled() && (
              <p className="mb-6 text-center text-sm text-muted">Create your free account to unlock your plan. Free account · No credit card.</p>
            )}
          </>
        )}
        <div className="mb-4">
          <SharePlanButton calorieTarget={targets.calorieTarget} proteinFloorG={targets.proteinFloorG} />
        </div>
      </motion.div>
      <Disclaimer />
    </main>
  );
}
