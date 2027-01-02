"use client";

import { Beef, Flame, Footprints } from "lucide-react";
import { motion, motionEngine, usePrefersReducedMotion } from "@/components/ui/motion";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ShareDinnersButton } from "@/components/share/ShareDinnersButton";
import { buttonClass } from "@/components/ui/Button";
import { Disclaimer } from "@/components/ui/Disclaimer";
import { failureText, useToast } from "@/components/ui/Toast";
import { revealSpring } from "@/components/ui/springs";
import { SIGN_UP_PATH } from "@/lib/clickwrap";
import { isPaywallEnabled } from "@/lib/flags";
import { planPreviewCta } from "@/lib/onboardingGate";
import { WhyThisNumber } from "@/components/ui/WhyThisNumber";
import { householdSize } from "@/lib/household";
import { FirstWeek, PlanMealRow } from "./FirstWeek";
import { footRoomOf, scrollToShow, useToastAboveFoot } from "./quizLayout";
import { ReminderPicks } from "./ReminderPicks";
import { currentDayNumber } from "@/lib/plan";
import { useApp } from "@/lib/store";
import type { DailyPlan, Targets, UserProfile } from "@/lib/types";
import { currentPlanRevealQuizId, hasSeenPlanReveal, markPlanRevealSeen } from "@/lib/ui/planRevealSeen";
import { CountUp } from "./CountUp";
import { buildTimeLeft, clearBuildTap, PlanBuilding } from "./PlanBuilding";
import { ProjectedCurve } from "./ProjectedCurve";

let builtQuizId: string | null = null;

/**
 * "Why this number?" as it looks here: the link colour of its neighbour, and a small arrow that turns when it opens,
 * so it reads as something that opens. Styling only; its words live in the shared component.
 */
const WHY_LOOK =
  "mt-2 [&>summary]:gap-2 [&>summary]:text-link [&>summary]:after:size-[7px] [&>summary]:after:-translate-y-0.5 [&>summary]:after:rotate-45 [&>summary]:after:border-b-2 [&>summary]:after:border-r-2 [&>summary]:after:border-current [&>summary]:after:transition-transform [&>summary]:after:duration-fast [&>summary]:after:content-[''] [&[open]>summary]:after:translate-y-0.5 [&[open]>summary]:after:rotate-[225deg]";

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
  const reduce = usePrefersReducedMotion();
  const quizId = typeof window === "undefined" ? "session" : currentPlanRevealQuizId();
  const [busy, setBusy] = useState(false);
  const [replay, setReplay] = useState(builtQuizId === quizId);
  // No ring at all when the saving already used up its time: the plan is never held back past 1.4 seconds from the tap.
  const [building, setBuilding] = useState(() => builtQuizId !== quizId && !reduce && buildTimeLeft() > 0);
  // Decided once, as the plan comes up: numbers already read must not start counting when the engine arrives late.
  const [still, setStill] = useState(() => !motionEngine());
  const [skip, setSkip] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const arriving = useRef(builtQuizId !== quizId);
  const looked = useRef(false);
  useToastAboveFoot();

  useLayoutEffect(() => {
    // Once per visit: a plan that is marked as shown further down must not turn its own first play into a replay.
    if (looked.current) return;
    looked.current = true;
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
    clearBuildTap();
    setStill(!motionEngine());
    setBuilding(false);
  }, []);

  // Arriving from the quiz, with the ring or without it, a keyboard or screen reader lands on the plan's title, not nowhere.
  useEffect(() => {
    if (building || !arriving.current) return;
    arriving.current = false;
    // A plan that came up without the ring (the saving used up its time) has still been shown: a reload does not play the ring.
    builtQuizId = currentPlanRevealQuizId();
    markPlanRevealSeen(builtQuizId);
    clearBuildTap();
    title.current?.focus({ preventScroll: true });
  }, [building]);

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

  const instant = skip || reduce || replay || still;

  return (
    <main
      className="mx-auto max-w-md px-4 pb-10 pt-[max(24px,env(safe-area-inset-top))] min-[380px]:pt-8 md:grid md:max-w-[1000px] md:grid-cols-[minmax(0,1fr)_320px] md:grid-rows-[auto_auto_1fr] md:gap-x-8 md:px-8 md:pt-12 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-x-12"
      onClick={() => {
        setSkip(true);
        markPlanRevealSeen(currentPlanRevealQuizId());
      }}
    >
      <motion.h1
        ref={title}
        tabIndex={-1}
        className="title-large text-balance outline-none max-[359px]:text-2xl max-[359px]:leading-[30px] md:col-span-2"
        initial={instant ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={instant ? { duration: 0 } : revealSpring}
      >
        {dayNumber === 1 ? "Here's your first week" : "Your 30-day EasyLean plan is ready."}
      </motion.h1>
      {/* The three numbers, kept quiet in one strip, so the food under them is what the screen opens on. */}
      <motion.div
        className="surface-card mt-4 grid grid-cols-3 divide-x divide-line rounded-inner py-2.5 md:col-start-2 md:row-start-2 md:mt-6"
        initial={instant ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={instant ? { duration: 0 } : { ...revealSpring, delay: 0.15 }}
      >
        {stats.map((s, i) => (
          <div key={s.label} className="min-w-0 px-1 text-center">
            <p className="flex items-center justify-center gap-1 text-lg font-bold leading-6 tracking-tight tabular-nums">
              <s.icon size={16} strokeWidth={1.75} className="shrink-0 text-action" aria-hidden />
              {instant ? <span className="whitespace-nowrap">{`${s.value.toLocaleString("en-US")}${s.suffix}`}</span> : <CountUp value={s.value} suffix={s.suffix} delay={150 + i * 80} />}
            </p>
            <p className="text-micro text-muted">{s.label}</p>
          </div>
        ))}
      </motion.div>
      {/* Food first: the week's meals sit right under the numbers, and the estimate follows them. On a wide screen the meals take the left column. */}
      <div className="md:col-start-1 md:row-span-2 md:row-start-2">
      {dayNumber === 1 ? <FirstWeek plan={plan} targets={targets} animate={!instant} size={size} /> : (<>
      <h2 className="card-title mb-3 mt-6">Day {dayNumber} meals</h2>
      <div className="space-y-2">
        {day.meals.map((pm, i) => <PlanMealRow key={pm.slot} planned={pm} rise={instant ? null : i} size={size} />)}
      </div>
      </>)}
      </div>
      {/* On a phone this wrapper is not a box at all, so the main button below can ride the bottom of the whole page. On a wide screen it is the right column. */}
      <div className="contents md:col-start-2 md:row-start-3 md:block">
      {size > 1 && (
        <p className="mt-4 rounded-inner bg-pale px-4 py-3 text-body-sm">
          <span className="font-semibold text-link">Dinner is for {size}.</span> One recipe, one grocery list, and a plate sized for each of you. Next, you can add names and foods anyone avoids.
        </p>
      )}
      <ProjectedCurve startKg={profile.startWeightKg} goalKg={profile.goalWeightKg} units={profile.units} targets={targets} animate={!instant} />
      <p className="mt-4">No counting needed. Your meals are already picked to fit, and you can swap any of them. Walks are the daily movement; a gym session is optional.</p>
      {targets.floorApplied && (
        <p className="mt-3 rounded-control bg-inset p-3 text-sm text-muted">
          Your target is set at the lowest number of calories we allow.
        </p>
      )}
      {/* When it opens under the main button, the page moves just far enough to show what it says. */}
      <div
        onClick={(event) => {
          const why = event.currentTarget.querySelector("details");
          const foot = event.currentTarget.parentElement?.querySelector(".sticky-foot");
          requestAnimationFrame(() => {
            if (!why?.open) return;
            const box = why.getBoundingClientRect();
            const by = scrollToShow(box.top, box.bottom, window.innerHeight, footRoomOf(foot?.getBoundingClientRect().height));
            if (by > 0) window.scrollBy({ top: by, behavior: reduce ? "auto" : "smooth" });
          });
        }}
      >
        <WhyThisNumber targets={targets} profile={profile} className={WHY_LOOK} />
      </div>
      {preview && !demo && (
        <Link href="/onboarding?edit=1&from=plan" className="mx-auto flex min-h-11 w-fit items-center text-sm font-semibold text-link underline underline-offset-2">
          Change my answers
        </Link>
      )}
      {!demo && dayNumber === 1 && <ReminderPicks />}
      {/* The main button rides the bottom of the screen on a solid fade: nothing shows through it, and taps above it land. */}
      <div className="sticky-foot -mx-4 mt-2 px-4 md:mx-0 md:px-0">
      {startPlan ? (
        <button type="button" disabled={busy} onClick={() => void saveAndOpenToday()} className={buttonClass()}>
          {busy ? "Saving…" : "Start My Plan"}
        </button>
      ) : (
        <Link href={href} className={buttonClass()}>
          {label}
        </Link>
      )}
      </div>
      {preview && !demo && !signedIn && !isPaywallEnabled() && (
        <p className="mb-6 text-center text-sm text-muted"><span className="inline-block text-balance">Create your free account to unlock your plan.</span> <span className="whitespace-nowrap">Free account · No credit card.</span></p>
      )}
      {!preview && !demo && dayNumber === 1 && (
        <Link href="/meals?tab=recipes" className={`${buttonClass("neutral")} mb-3`}>Add your favorite recipes</Link>
      )}
      {!demo && <ShareDinnersButton plan={plan} fromDay={dayNumber} />}
      </div>
      {/* Under both columns on a wide screen, so the meals are not left beside a long empty space. */}
      <div className="md:col-span-2 md:row-start-4"><Disclaimer /></div>
    </main>
  );
}
