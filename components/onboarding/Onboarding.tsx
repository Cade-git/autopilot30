"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { usePrefersReducedMotion } from "@/components/ui/motion";
import { useEffect, useId, useRef, useState } from "react";
import { Skeleton } from "@/components/layout/AppScreen";
import { SizePicker } from "@/components/household/SizePicker";
import { FoodPrefEditor } from "@/components/food/FoodPrefEditor";
import { AllergenNote } from "@/components/legal/AllergenNote";
import { DoctorCheckNote } from "@/components/legal/DoctorCheckNote";
import { Arrives } from "@/components/onboarding/Arrives";
import { EATING_STYLE_ICON } from "@/components/onboarding/eatingStyleIcons";
import { FillList } from "@/components/onboarding/FillList";
import { FieldError, NumberField } from "@/components/onboarding/NumberField";
import { OptionCard } from "@/components/onboarding/OptionCard";
import { ACTIVITIES, heightText } from "@/components/onboarding/quizAnswers";
import { PacePicker } from "@/components/plan/PacePicker";
import { markBuildTap, PlanBuildingShell } from "@/components/onboarding/PlanBuilding";
import { bringIntoView, FILL_STEP, foodsStartOpen, useToastAboveFoot } from "@/components/onboarding/quizLayout";
import { QuizSkeleton, QuizStep } from "@/components/onboarding/QuizStep";
import { switchedText, type Switched } from "@/components/onboarding/unitSwitch";
import { Segmented } from "@/components/ui/Segmented";
import { failureText, useToast } from "@/components/ui/Toast";
import {
  quizAgeAllowed,
  quizAgeError,
  quizGoalContinueEnabled,
  quizHeightError,
  quizStatsContinueEnabled,
  quizWeightAllowed,
  quizWeightError,
  quizWeightTooLowError,
  showCommittedError,
} from "@/lib/logic/quizFieldErrors";
import { furthestQuizStep, heightAllowed, missingAnswer, paceToSave, QUIZ_TOPICS, readHeightCm, readWeightKg } from "@/lib/logic/quizSteps";
import { countStep } from "@/lib/insights/count";
import { leaveQuizHistory, leavingQuiz, openQuizAt, pushQuizStep, quizEntryStep } from "@/lib/ui/quizHistory";
import { goalOf } from "@/lib/calc";
import { startNewPlanRevealQuiz } from "@/lib/ui/planRevealSeen";
import { SIGN_UP_PATH } from "@/lib/clickwrap";
import { ELIGIBILITY_NOTE } from "@/lib/config";
import { isDemo, isFilming } from "@/lib/demo";
import { demoSessionActive } from "@/lib/demoSession";
import { filmingSessionActive } from "@/lib/filming";
import { isPaywallEnabled } from "@/lib/flags";
import { householdSize } from "@/lib/household";
import {
  clearOnboardingDraft,
  draftIsSignedOut,
  quizMayOpenEarly,
  readOnboardingDraft,
  resolveOnboardingDraftOwner,
  saveOnboardingDraft,
  type OnboardingDraftAnswers,
} from "@/lib/onboardingDraft";
import { hasCompletedQuiz, hasIncompleteQuizPlan } from "@/lib/onboardingGate";
import { FINISH_SETUP_PATH } from "@/lib/profile/finishSetup";
import { useApp } from "@/lib/store";
import { EATING_STYLES } from "@/lib/eatingStyle";
import type { Pace, UnitSystem, UserProfile } from "@/lib/types";
import {
  parseNumber,
  toDisplayWeight,
  weightUnit,
} from "@/lib/units";

const TITLES = [
  "Tell us your stats",
  "What's your goal weight?",
  "How active are you right now?",
  "How do you like to eat?",
  "Foods you like or avoid",
];

const QUIZ_STEPS = ["Quiz Step 1", "Quiz Step 2", "Quiz Step 3", "Quiz Step 4", "Quiz Step 5"] as const;

/** Text fields stay as typed text until they are read. */
type Draft = OnboardingDraftAnswers;

const EMPTY: Draft = {
  units: "imperial", sex: null, age: "", feet: "", inches: "", cm: "", weight: "", goal: "",
  activity: null, diet: null, meals: null, pace: "steady", foodDislikes: [], foodLikes: [],
};

/** One decimal in either unit. A switch back without typing returns what was there before (see switchedText). */
const weightText = (kg: number, units: UnitSystem) => String(Number(toDisplayWeight(kg, units).toFixed(1)));

function draftFrom(p: UserProfile, foodDislikes: string[] = [], foodLikes: string[] = []): Draft {
  return {
    units: p.units, sex: p.sex, age: String(p.age), ...heightText(p.heightCm),
    weight: weightText(p.startWeightKg, p.units),
    goal: weightText(p.goalWeightKg, p.units),
    activity: p.activityLevel, diet: p.dietPreference, meals: p.mealsPerDay,
    pace: p.pace ?? "steady",
    foodDislikes, foodLikes,
  };
}

function convertUnits(d: Draft, units: UnitSystem, memory: { weight?: Switched; goal?: Switched } = {}): Draft {
  if (d.units === units) return d;
  const convert = (text: string) => {
    const kg = readWeightKg(text, d.units);
    return kg === null ? "" : weightText(kg, units);
  };
  const cm = readHeightCm(d);
  const weight = switchedText(d.weight, memory.weight, convert);
  const goal = switchedText(d.goal, memory.goal, convert);
  memory.weight = weight.memory;
  memory.goal = goal.memory;
  return { ...d, units, ...(cm === null ? {} : heightText(cm)), weight: weight.text, goal: goal.text };
}

interface QuizProps {
  existing: UserProfile | null;
  demo?: boolean;
  changing?: boolean;
  persistDraft?: boolean;
  foodDislikes?: string[];
  foodLikes?: string[];
  /** The quiz is saving and about to leave. Its own screen stays up until the next page is there. */
  onLeaving?: (leaving: boolean) => void;
}

function Quiz({ existing, demo = false, changing = false, persistDraft = false, foodDislikes = [], foodLikes = [], onLeaving }: QuizProps) {
  const { state, completeQuiz, accountUser, accountEmail, commitOnboarding, checked, sessionKnown } = useApp();
  const canBuild = !!state && checked;
  const signedIn = !!accountUser || !!accountEmail;
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(1);
  const [touched, setTouched] = useState({ age: false, height: false, weight: false, goal: false });
  const [weightFocused, setWeightFocused] = useState(false);
  const [goalFocused, setGoalFocused] = useState(false);
  const [d, setDraft] = useState<Draft>(() => (existing ? draftFrom(existing, foodDislikes, foodLikes) : EMPTY));
  const [resumed, setResumed] = useState(false);
  const [waiting, setWaiting] = useState(false);
  /** The plan is saved and the building screen is next: its ring is already up, so nothing flashes in between. */
  const [ring, setRing] = useState(false);
  const reduce = usePrefersReducedMotion();
  const [foodsOpen] = useState(() => foodsStartOpen(typeof window === "undefined" ? null : { width: window.innerWidth, height: window.innerHeight }));
  /** Pace shows up once an activity is picked. Only then does the page move to show it, not when the step opens with it. */
  const paceArrives = useRef(false);
  /** "How many meals a day?" On a short phone it starts under the button, so the first pick above it brings it up. */
  const mealsBlock = useRef<HTMLDivElement>(null);
  /** What the weight boxes held before the last units switch. */
  const switched = useRef<{ weight?: Switched; goal?: Switched }>({});
  const restored = useRef(false);
  const finished = useRef(false);
  const saveTimer = useRef(0);
  const latest = useRef({ step: 1, answers: existing ? draftFrom(existing, foodDislikes, foodLikes) : EMPTY });
  const set = (patch: Partial<Draft>) => setDraft((prev) => ({ ...prev, ...patch }));
  latest.current = { step, answers: d };
  useToastAboveFoot();

  const owner = resolveOnboardingDraftOwner(accountUser, sessionKnown);

  const writeDraft = (nextStep: number, answers: Draft) => {
    if (!persistDraft || !restored.current || finished.current) return;
    saveOnboardingDraft({ owner, step: nextStep, answers });
  };

  const age = parseNumber(d.age);
  const heightCm = readHeightCm(d);
  const weightKg = readWeightKg(d.weight, d.units);
  const goalKg = readWeightKg(d.goal, d.units);

  const ageOk = quizAgeAllowed(d.age);
  const heightOk = heightAllowed(heightCm);
  const weightOk = quizWeightAllowed(d.weight, d.units);
  const goalOk = quizWeightAllowed(d.goal, d.units);
  const goal = weightKg !== null && goalKg !== null ? goalOf({ startWeightKg: weightKg, goalWeightKg: goalKg }) : null;
  // The server refuses these too (see app/api/plan). Continue stays blocked even while the field is focused.
  const valid = [
    quizStatsContinueEnabled({ sexSelected: !!d.sex, age: d.age, heightOk, heightCm, weight: d.weight, units: d.units }),
    quizGoalContinueEnabled({ goal: d.goal, units: d.units, heightOk, heightCm }),
    !!d.activity,
    !!d.diet && !!d.meals,
    true,
  ][step - 1];

  const showStep = (n: number) => {
    paceArrives.current = false;
    setStep(n);
    setResumed(false);
    writeDraft(n, latest.current.answers);
  };

  useEffect(() => {
    if (restored.current || (persistDraft && !checked && !draftIsSignedOut())) return;
    restored.current = true;
    const saved = persistDraft ? readOnboardingDraft(resolveOnboardingDraftOwner(accountUser, sessionKnown)) : null;
    if (saved) setDraft(saved.answers);
    setStep(openQuizAt(saved?.step ?? 1, furthestQuizStep(saved?.answers ?? latest.current.answers)));
    if (!saved) return;
    const progressed = saved.step > 1 || saved.answers.sex !== null || saved.answers.age !== "" || saved.answers.weight !== "" || saved.answers.goal !== "";
    if (progressed) setResumed(true);
  }, [accountUser, checked, persistDraft, sessionKnown]);

  // Somebody new, not a person changing their answers and not the team's demo.
  const counts = !existing && !demo && !changing;
  useEffect(() => {
    if (counts) void countStep("Quiz Start");
  }, [counts]);

  const show = useRef(showStep);
  show.current = showStep;
  useEffect(() => {
    const quizPath = window.location.pathname;
    const onPopState = () => {
      if (leavingQuiz() || window.location.pathname !== quizPath) return;
      const to = quizEntryStep() ?? 1;
      const furthest = furthestQuizStep(latest.current.answers);
      // Forward can't skip a page whose answer was cleared.
      if (to > furthest) return window.history.go(furthest - to);
      setWaiting(false);
      show.current(to);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    if (!persistDraft || !restored.current) return;
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => writeDraft(step, d), 250);
    return () => window.clearTimeout(saveTimer.current);
  }, [d, owner, persistDraft, step]);

  useEffect(() => {
    if (!persistDraft) return;
    const flush = () => writeDraft(latest.current.step, latest.current.answers);
    const onHide = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flush);
    };
  }, [owner, persistDraft]);

  async function next() {
    if (step < TITLES.length) {
      if (counts) void countStep(QUIZ_STEPS[step - 1]);
      pushQuizStep(step + 1);
      return showStep(step + 1);
    }
    if (!d.sex || !d.activity || !d.diet || !d.meals || !ageOk || !heightOk || !weightOk || !goalOk) return;
    if (age === null || heightCm === null || weightKg === null || goalKg === null) return;
    // The building screen counts its 1.4 seconds from this tap, however long the saving takes.
    if (!waiting) markBuildTap();
    // The plan needs the meals and the account check. The questions don't, so only this step waits for them.
    if (!canBuild) return setWaiting(true);
    setBusy(true);
    onLeaving?.(true);
    if (counts) void countStep(QUIZ_STEPS[TITLES.length - 1]);
    const failure = await completeQuiz(
      {
        units: d.units, sex: d.sex, age, heightCm, startWeightKg: weightKg, goalWeightKg: goalKg,
        activityLevel: d.activity, dietPreference: d.diet, mealsPerDay: d.meals, pace: paceToSave(d.pace, weightKg, goalKg),
      },
      !!existing,
      { foodDislikes: d.foodDislikes, foodLikes: d.foodLikes, householdSize: state?.sharedDinners ? undefined : d.household ?? householdSize(state ?? {}), ...(d.gym ? { workoutMode: "gym" as const } : {}) },
    );
    // Once the plan is saved the button stays busy until the next page is there.
    if (failure) setBusy(false);
    if (failure) onLeaving?.(false);
    if (failure === "unpaid") return router.push(isPaywallEnabled() ? "/paywall" : SIGN_UP_PATH);
    if (failure) return toast(failureText(failure));
    finished.current = true;
    // Each finished quiz gets its own reveal; a reload of the plan keeps the same id and does not replay it.
    if (!existing || changing) startNewPlanRevealQuiz();
    // The plan page opens on its building ring. With reduced motion it does not, so the quiz stays up instead.
    if (!reduce && (demo ? !existing : existing ? changing : !signedIn)) setRing(true);
    if (demo) {
      await leaveQuizHistory();
      return router.replace(existing ? "/today" : "/demo/plan");
    }
    if (existing) {
      clearOnboardingDraft();
      await leaveQuizHistory();
      return router.replace(changing ? "/onboarding/plan" : "/today");
    }
    if (signedIn) {
      const synced = await commitOnboarding();
      if (synced === "consent") {
        await leaveQuizHistory();
        return router.replace("/agree?next=/onboarding");
      }
      finished.current = synced === "ok";
      setBusy(synced === "ok");
      if (synced !== "ok") onLeaving?.(false);
      if (synced !== "ok") return toast(failureText("offline"));
      await leaveQuizHistory();
      return router.replace("/today");
    }
    clearOnboardingDraft();
    await leaveQuizHistory();
    router.replace("/onboarding/plan");
  }

  const finish = useRef(next);
  finish.current = next;
  useEffect(() => {
    if (!waiting) return;
    if (canBuild) {
      setWaiting(false);
      void finish.current();
      return;
    }
    const slow = window.setTimeout(() => toast(failureText("offline")), 10_000);
    return () => window.clearTimeout(slow);
  }, [canBuild, toast, waiting]);

  const back = () => {
    if (step === 1) return router.replace(changing ? "/onboarding/plan" : existing ? "/progress" : "/");
    // The entry before this one holds the page before this one.
    if (quizEntryStep() === step) return window.history.back();
    showStep(step - 1);
  };

  const heightErrorId = useId();
  const ageError = quizAgeError(d.age, showCommittedError(touched.age, false));
  const heightTyped = d.units === "imperial" ? d.feet !== "" : d.cm !== "";
  const heightError = quizHeightError(heightOk, heightTyped, showCommittedError(touched.height, false));
  const weightError = quizWeightTooLowError(d.weight, d.units, heightOk ? heightCm : null, showCommittedError(touched.weight, false) && !weightFocused, "current")
    ?? quizWeightError(d.weight, d.units, showCommittedError(touched.weight, false) && !weightFocused);
  const goalError = quizWeightTooLowError(d.goal, d.units, heightOk ? heightCm : null, showCommittedError(touched.goal, false) && !goalFocused, "goal")
    ?? quizWeightError(d.goal, d.units, showCommittedError(touched.goal, false) && !goalFocused);

  const paceShown = step === 3 && goal === "lose" && !!d.sex && !!d.activity && age !== null && heightCm !== null && weightKg !== null && goalKg !== null;
  if (step === 3 && !paceShown) paceArrives.current = true;

  if (ring) return <PlanBuildingShell />;

  return (
    <QuizStep
      step={step}
      total={TITLES.length}
      title={TITLES[step - 1]}
      valid={valid && !busy && !waiting}
      hint={valid ? null : missingAnswer(QUIZ_TOPICS[step - 1], d)}
      continueLabel={busy || waiting ? "Building your plan…" : step === TITLES.length ? "See my plan" : "Continue"}
      onBack={back}
      onContinue={next}
      fill={step === 5}
    >
      {resumed && <p className="-mt-2 mb-4 text-sm text-muted">Picked up where you left off</p>}
      {step === 1 && (
        <div className="space-y-5 md:space-y-3 [@media(max-height:600px)]:space-y-4">
          <p className="text-sm text-muted">{ELIGIBILITY_NOTE}. We can&apos;t make a plan for anyone under 18.</p>
          <Segmented label="Units" options={[["imperial", "lb / ft"], ["metric", "kg / cm"]]} value={d.units} onChange={(u) => setDraft(convertUnits(d, u, switched.current))} />
          <div>
            <div role="radiogroup" aria-label="Sex" className="grid grid-cols-2 gap-3">
              <OptionCard label="Female" selected={d.sex === "female"} onSelect={() => set({ sex: "female" })} />
              <OptionCard label="Male" selected={d.sex === "male"} onSelect={() => set({ sex: "male" })} />
            </div>
            <p className="mt-2 text-sm text-muted">Used only to estimate your calorie needs</p>
          </div>
          {/* From a tablet up, age and height share a row, so the whole step fits the card. */}
          <div className="grid gap-5 md:-mb-2 md:grid-cols-3 md:gap-x-3 md:gap-y-1.5 [@media(max-height:600px)]:max-md:gap-4">
          <NumberField label="Age" unit="years" whole value={d.age} onChange={(v) => set({ age: v })} onBlur={() => setTouched((prev) => ({ ...prev, age: true }))} error={ageError} rowError />
          <div className="md:col-span-2">
            {d.units === "imperial" ? (
              <div className="flex gap-3">
                <NumberField label="Height" unit="ft" unitInName whole value={d.feet} onChange={(v) => set({ feet: v })} onBlur={() => setTouched((prev) => ({ ...prev, height: true }))} errorId={heightError ? heightErrorId : undefined} />
                <NumberField label="Inches" unit="in" unitInName whole value={d.inches} onChange={(v) => set({ inches: v })} onBlur={() => setTouched((prev) => ({ ...prev, height: true }))} errorId={heightError ? heightErrorId : undefined} />
              </div>
            ) : (
              <NumberField label="Height" unit="cm" value={d.cm} onChange={(v) => set({ cm: v })} onBlur={() => setTouched((prev) => ({ ...prev, height: true }))} errorId={heightError ? heightErrorId : undefined} />
            )}
            {heightError && <FieldError id={heightErrorId} className="mt-1.5 flex md:hidden">{heightError}</FieldError>}
          </div>
          {/* The row's one message line from a tablet up. Its room is always kept, so a message moves nothing under it. */}
          <div className="hidden min-h-5 md:col-span-3 md:block">
            {(ageError || heightError) && <FieldError className="flex">{[ageError, heightError].filter(Boolean).join(" ")}</FieldError>}
          </div>
          </div>
          <div
            onFocus={() => setWeightFocused(true)}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                setWeightFocused(false);
                setTouched((prev) => ({ ...prev, weight: true }));
              }
            }}
          >
            <NumberField label="Current weight" unit={weightUnit(d.units)} value={d.weight} onChange={(v) => set({ weight: v })} error={weightError} />
          </div>
        </div>
      )}
      {step === 2 && (
        <div className="space-y-4">
          <DoctorCheckNote />
          <div
            onFocus={() => setGoalFocused(true)}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                setGoalFocused(false);
                setTouched((prev) => ({ ...prev, goal: true }));
              }
            }}
          >
            <NumberField label="Goal weight" unit={weightUnit(d.units)} value={d.goal} onChange={(v) => set({ goal: v })} error={goalError} />
          </div>
          {!goalFocused && goalOk && weightOk && goal && goal !== "lose" && (
            <p className="rounded-control bg-brand-tint p-3 text-sm">
              {goal === "maintain" ? <>We&apos;ll set you up with a balanced maintenance-style plan.</> : <>We&apos;ll plan bigger portions for your goal to gain weight.</>}
            </p>
          )}
        </div>
      )}
      {step === 3 && (
        <div className="space-y-3">
          <p className="pb-1.5 text-sm text-muted">EasyLean works whether you walk at home or already lift. Daily steps are the movement target; workouts stay optional.</p>
          <div role="radiogroup" aria-label={TITLES[2]} className="grid gap-3 md:grid-cols-2">
            {ACTIVITIES.map((a) => <OptionCard key={a.id} label={a.label} description={a.description} selected={d.activity === a.id} onSelect={() => set({ activity: a.id })} />)}
          </div>
          {goal === "lose" && d.sex && d.activity && age !== null && heightCm !== null && weightKg !== null && goalKg !== null && (
            <Arrives reveal={paceArrives.current} className="space-y-1.5 pt-2">
              <p className="text-sm font-medium">Pace</p>
              <PacePicker
                value={d.pace}
                onChange={(pace: Pace) => set({ pace })}
                body={{ sex: d.sex, age, heightCm, startWeightKg: weightKg, goalWeightKg: goalKg, activityLevel: d.activity }}
              />
            </Arrives>
          )}
        </div>
      )}
      {step === 4 && (<>
        {!state?.sharedDinners && (
          <section aria-labelledby="quiz-household" className="mb-8 md:mb-6">
            <h2 id="quiz-household" className="card-title mb-1">How many do you cook dinner for?</h2>
            <p className="mb-3 text-sm text-muted">You included. Dinners and groceries are sized for everyone, and your calories stay yours.</p>
            <SizePicker value={d.household ?? householdSize(state ?? {})} onChange={(household) => set({ household })} id="quiz-household-size" />
          </section>
        )}
        <h2 className="card-title mb-3">What do you like?</h2>
        <div role="radiogroup" aria-label={TITLES[3]} className="grid gap-3 md:grid-cols-2">
          {EATING_STYLES.map((o) => <OptionCard key={o.id} label={o.label} icon={EATING_STYLE_ICON[o.id]} description={o.hint} selected={d.diet === o.id} onSelect={() => { set({ diet: o.id }); if (!d.meals) requestAnimationFrame(() => bringIntoView(mealsBlock.current, !!reduce)); }} />)}
        </div>
        <div ref={mealsBlock}>
        <h2 className="card-title mb-3 mt-8 md:mt-6">How many meals a day?</h2>
        <div role="radiogroup" aria-label="How many meals a day?" className="grid gap-3 md:grid-cols-2">
          <OptionCard label="2 meals + snack" description="Lunch, dinner, and a snack" selected={d.meals === 2} onSelect={() => set({ meals: 2 })} />
          <OptionCard label="3 meals + snack" description="Breakfast, lunch, dinner, and a snack" selected={d.meals === 3} onSelect={() => set({ meals: 3 })} />
        </div>
        </div>
      </>)}
      {step === 5 && (
        <div className={FILL_STEP}>
          <p className="text-sm text-muted">Skip anything you want. We never recommend foods you avoid, and we lean toward foods you like.</p>
          <AllergenNote />
          <FillList>
          <FoodPrefEditor
            dislikes={d.foodDislikes}
            likes={d.foodLikes}
            collapsible
            quiet
            defaultOpen={foodsOpen}
            onChange={({ dislikes, likes }) => set({ foodDislikes: dislikes, foodLikes: likes })}
          />
          </FillList>
        </div>
      )}
    </QuizStep>
  );
}

export function Onboarding({ demo = false, edit = false }: { demo?: boolean; edit?: boolean }) {
  const { state, accountUser, accountEmail, commitOnboarding } = useApp();
  const toast = useToast();
  const router = useRouter();
  const params = useSearchParams();
  const editing = edit || params.get("edit") === "1";
  /** "Change my answers" on the plan preview: the same quiz, filled in, that goes back there with a new plan. */
  const changing = !demo && editing && params.get("from") === "plan";
  const [early, setEarly] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const signedIn = !!accountUser || !!accountEmail;
  const previewReady = demo
    ? !!state?.profile && !!state.targets && state.plan.length > 0
    : hasCompletedQuiz(state);
  const incompletePlan = !demo && hasIncompleteQuizPlan(state);

  useEffect(() => setEarly(!demo && !editing && quizMayOpenEarly()), [demo, editing]);

  useEffect(() => {
    if (!state || demo || editing) return;
    if (incompletePlan) {
      void leaveQuizHistory().then(() => router.replace(signedIn ? FINISH_SETUP_PATH : `/signin?next=${encodeURIComponent(FINISH_SETUP_PATH)}`));
      return;
    }
    if (!previewReady) return;
    if (signedIn) {
      void commitOnboarding().then(async (synced) => {
        if (synced === "ok" || synced === "consent") await leaveQuizHistory();
        if (synced === "consent") {
          router.replace("/agree?next=/onboarding");
          return;
        }
        if (synced !== "ok") {
          toast(failureText("offline"));
          return;
        }
        router.replace("/today");
      });
      return;
    }
    clearOnboardingDraft();
    void leaveQuizHistory().then(() => router.replace("/onboarding/plan"));
  }, [commitOnboarding, demo, editing, incompletePlan, previewReady, router, signedIn, state, toast]);

  // The meals are still downloading. On a device with nothing saved the questions can start without them.
  if (!state && !early) return <QuizSkeleton />;
  // A quiz that has just saved its plan keeps its own screen until the next page is there: no grey flash on the way out.
  if (!leaving && !editing && (previewReady || incompletePlan) && !demo) return <Skeleton />;
  const persistDraft = ((!demo && !editing) || changing) && !demoSessionActive() && !filmingSessionActive() && !isFilming(state) && !isDemo(state);
  return <Quiz existing={editing && !isDemo(state) ? state?.profile ?? null : null} demo={demo} changing={changing} persistDraft={persistDraft} foodDislikes={state?.foodDislikes} foodLikes={state?.foodLikes} onLeaving={setLeaving} />;
}
