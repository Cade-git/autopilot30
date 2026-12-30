"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Skeleton } from "@/components/layout/AppScreen";
import { SizePicker } from "@/components/household/SizePicker";
import { FoodPrefEditor } from "@/components/food/FoodPrefEditor";
import { AllergenNote } from "@/components/legal/AllergenNote";
import { DoctorCheckNote } from "@/components/legal/DoctorCheckNote";
import { NumberField } from "@/components/onboarding/NumberField";
import { OptionCard } from "@/components/onboarding/OptionCard";
import { PacePicker } from "@/components/plan/PacePicker";
import { QuizStep } from "@/components/onboarding/QuizStep";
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
import { countStep } from "@/lib/insights/funnel";
import { leaveQuizHistory, leavingQuiz, openQuizAt, pushQuizStep, quizEntryStep } from "@/lib/ui/quizHistory";
import { goalOf } from "@/lib/calc";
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
import type { ActivityLevel, DietPreference, Pace, UnitSystem, UserProfile } from "@/lib/types";
import {
  cmToIn,
  parseNumber,
  toDisplayWeight,
  weightUnit,
} from "@/lib/units";

const ACTIVITIES: { id: ActivityLevel; label: string; description: string }[] = [
  { id: "sedentary", label: "Mostly sitting", description: "Desk job, little walking" },
  { id: "light", label: "Lightly active", description: "Walks some days, light activity 1–3 days/week" },
  { id: "moderate", label: "Moderately active", description: "Active most days, exercise 3–5 days/week" },
  { id: "very", label: "Very active", description: "Physical job or hard exercise 6–7 days/week" },
];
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

/** kg keeps two decimals so switching units back and forth returns the same lb value. */
const weightText = (kg: number, units: UnitSystem) =>
  String(Number(toDisplayWeight(kg, units).toFixed(units === "metric" ? 2 : 1)));

function heightText(cm: number) {
  const total = Math.round(cmToIn(cm));
  return { feet: String(Math.floor(total / 12)), inches: String(total % 12), cm: String(Math.round(cm)) };
}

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

function convertUnits(d: Draft, units: UnitSystem): Draft {
  if (d.units === units) return d;
  const convert = (text: string) => {
    const kg = readWeightKg(text, d.units);
    return kg === null ? "" : weightText(kg, units);
  };
  const cm = readHeightCm(d);
  return { ...d, units, ...(cm === null ? {} : heightText(cm)), weight: convert(d.weight), goal: convert(d.goal) };
}

interface QuizProps {
  existing: UserProfile | null;
  demo?: boolean;
  changing?: boolean;
  persistDraft?: boolean;
  foodDislikes?: string[];
  foodLikes?: string[];
}

function Quiz({ existing, demo = false, changing = false, persistDraft = false, foodDislikes = [], foodLikes = [] }: QuizProps) {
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
  const restored = useRef(false);
  const finished = useRef(false);
  const saveTimer = useRef(0);
  const latest = useRef({ step: 1, answers: existing ? draftFrom(existing, foodDislikes, foodLikes) : EMPTY });
  const set = (patch: Partial<Draft>) => setDraft((prev) => ({ ...prev, ...patch }));
  latest.current = { step, answers: d };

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
    if (counts) countStep("Quiz Start");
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
      if (counts) countStep(QUIZ_STEPS[step - 1]);
      pushQuizStep(step + 1);
      return showStep(step + 1);
    }
    if (!d.sex || !d.activity || !d.diet || !d.meals || !ageOk || !heightOk || !weightOk || !goalOk) return;
    if (age === null || heightCm === null || weightKg === null || goalKg === null) return;
    // The plan needs the meals and the account check. The questions don't, so only this step waits for them.
    if (!canBuild) return setWaiting(true);
    setBusy(true);
    if (counts) countStep(QUIZ_STEPS[TITLES.length - 1]);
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
    if (failure === "unpaid") return router.push(isPaywallEnabled() ? "/paywall" : SIGN_UP_PATH);
    if (failure) return toast(failureText(failure));
    finished.current = true;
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

  const ageError = quizAgeError(d.age, showCommittedError(touched.age, false));
  const heightTyped = d.units === "imperial" ? d.feet !== "" : d.cm !== "";
  const heightError = quizHeightError(heightOk, heightTyped, showCommittedError(touched.height, false));
  const weightError = quizWeightTooLowError(d.weight, d.units, heightOk ? heightCm : null, showCommittedError(touched.weight, false) && !weightFocused, "current")
    ?? quizWeightError(d.weight, d.units, showCommittedError(touched.weight, false) && !weightFocused);
  const goalError = quizWeightTooLowError(d.goal, d.units, heightOk ? heightCm : null, showCommittedError(touched.goal, false) && !goalFocused, "goal")
    ?? quizWeightError(d.goal, d.units, showCommittedError(touched.goal, false) && !goalFocused);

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
    >
      {resumed && <p className="-mt-2 mb-4 text-sm text-muted">Picked up where you left off</p>}
      {step === 1 && (
        <div className="space-y-5">
          <p className="text-sm text-muted">{ELIGIBILITY_NOTE}. We can&apos;t make a plan for anyone under 18.</p>
          <Segmented label="Units" options={[["imperial", "lb / ft"], ["metric", "kg / cm"]]} value={d.units} onChange={(u) => setDraft((prev) => convertUnits(prev, u))} />
          <div>
            <div role="radiogroup" aria-label="Sex" className="grid grid-cols-2 gap-3">
              <OptionCard label="Female" selected={d.sex === "female"} onSelect={() => set({ sex: "female" })} />
              <OptionCard label="Male" selected={d.sex === "male"} onSelect={() => set({ sex: "male" })} />
            </div>
            <p className="mt-2 text-sm text-muted">Used only to estimate your calorie needs</p>
          </div>
          <NumberField label="Age" unit="years" whole value={d.age} onChange={(v) => set({ age: v })} onBlur={() => setTouched((prev) => ({ ...prev, age: true }))} error={ageError} />
          <div>
            {d.units === "imperial" ? (
              <div className="flex gap-3">
                <NumberField label="Height" unit="ft" whole value={d.feet} onChange={(v) => set({ feet: v })} onBlur={() => setTouched((prev) => ({ ...prev, height: true }))} />
                <NumberField label="Inches" unit="in" whole value={d.inches} onChange={(v) => set({ inches: v })} onBlur={() => setTouched((prev) => ({ ...prev, height: true }))} />
              </div>
            ) : (
              <NumberField label="Height" unit="cm" value={d.cm} onChange={(v) => set({ cm: v })} onBlur={() => setTouched((prev) => ({ ...prev, height: true }))} />
            )}
            {heightError && <p className="mt-1.5 text-sm text-streak-dark">{heightError}</p>}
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
          <p className="text-sm text-muted">EasyLean works whether you walk at home or already lift. Daily steps are the movement target; workouts stay optional.</p>
          <div role="radiogroup" aria-label={TITLES[2]} className="space-y-3">
            {ACTIVITIES.map((a) => <OptionCard key={a.id} label={a.label} description={a.description} selected={d.activity === a.id} onSelect={() => set({ activity: a.id })} />)}
          </div>
          {goal === "lose" && d.sex && d.activity && age !== null && heightCm !== null && weightKg !== null && goalKg !== null && (
            <div className="space-y-1.5 pt-2">
              <p className="text-sm font-medium">Pace</p>
              <PacePicker
                value={d.pace}
                onChange={(pace: Pace) => set({ pace })}
                body={{ sex: d.sex, age, heightCm, startWeightKg: weightKg, goalWeightKg: goalKg, activityLevel: d.activity }}
              />
            </div>
          )}
        </div>
      )}
      {step === 4 && (<>
        {!state?.sharedDinners && (
          <section aria-labelledby="quiz-household" className="mb-8">
            <h2 id="quiz-household" className="card-title mb-1">How many do you cook dinner for?</h2>
            <p className="mb-3 text-sm text-muted">You included. Dinners and groceries are sized for everyone, and your calories stay yours.</p>
            <SizePicker value={d.household ?? householdSize(state ?? {})} onChange={(household) => set({ household })} id="quiz-household-size" />
          </section>
        )}
        <h2 className="card-title mb-3">What do you like?</h2>
        <div role="radiogroup" aria-label={TITLES[3]} className="space-y-3">
          {EATING_STYLES.map((o) => <OptionCard key={o.id} label={`${o.emoji} ${o.label}`} description={o.hint} selected={d.diet === o.id} onSelect={() => set({ diet: o.id })} />)}
        </div>
        <h2 className="card-title mb-3 mt-8">How many meals a day?</h2>
        <div role="radiogroup" aria-label="How many meals a day?" className="space-y-3">
          <OptionCard label="2 meals + snack" description="Lunch, dinner, and a snack" selected={d.meals === 2} onSelect={() => set({ meals: 2 })} />
          <OptionCard label="3 meals + snack" description="Breakfast, lunch, dinner, and a snack" selected={d.meals === 3} onSelect={() => set({ meals: 3 })} />
        </div>
      </>)}
      {step === 5 && (
        <div className="space-y-3">
          <p className="text-sm text-muted">Skip anything you want. We never recommend foods you avoid, and we lean toward foods you like.</p>
          <AllergenNote />
          <FoodPrefEditor
            dislikes={d.foodDislikes}
            likes={d.foodLikes}
            collapsible
            defaultOpen
            onChange={({ dislikes, likes }) => set({ foodDislikes: dislikes, foodLikes: likes })}
          />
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
  if (!state && !early) return <Skeleton />;
  if (!editing && (previewReady || incompletePlan) && !demo) return <Skeleton />;
  const persistDraft = ((!demo && !editing) || changing) && !demoSessionActive() && !filmingSessionActive() && !isFilming(state) && !isDemo(state);
  return <Quiz existing={editing && !isDemo(state) ? state?.profile ?? null : null} demo={demo} changing={changing} persistDraft={persistDraft} foodDislikes={state?.foodDislikes} foodLikes={state?.foodLikes} />;
}
