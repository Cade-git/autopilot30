"use client";

import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Skeleton } from "@/components/layout/AppScreen";
import { FoodPrefEditor } from "@/components/food/FoodPrefEditor";
import { AllergenNote } from "@/components/legal/AllergenNote";
import { Armchair, Ban, Dumbbell, Flame, Footprints, House, Leaf, Microwave, PersonStanding, Salad, Soup, Utensils } from "lucide-react";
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
import { SIGN_UP_PATH } from "@/lib/clickwrap";
import { ELIGIBILITY_NOTE } from "@/lib/config";
import { isDemo, isFilming } from "@/lib/demo";
import { demoSessionActive } from "@/lib/demoSession";
import { filmingSessionActive } from "@/lib/filming";
import { isPaywallEnabled } from "@/lib/flags";
import {
  clearOnboardingDraft,
  readOnboardingDraft,
  resolveOnboardingDraftOwner,
  saveOnboardingDraft,
  type OnboardingDraftAnswers,
} from "@/lib/onboardingDraft";
import { hasCompletedQuiz, hasIncompleteQuizPlan } from "@/lib/onboardingGate";
import { currentPlanRevealQuizId, startNewPlanRevealQuiz } from "@/lib/ui/planRevealSeen";
import { FINISH_SETUP_PATH } from "@/lib/profile/finishSetup";
import { useApp } from "@/lib/store";
import type { ActivityLevel, DietPreference, Pace, UnitSystem, UserProfile } from "@/lib/types";
import type { WorkoutMode } from "@/lib/logic/workouts";

const PlanReveal = dynamic(() => import("@/components/onboarding/PlanReveal").then((mod) => mod.PlanReveal));
import {
  cmToIn,
  fromDisplayWeight,
  inToCm,
  parseNumber,
  toDisplayWeight,
  weightUnit,
} from "@/lib/units";

const ACTIVITIES: { id: ActivityLevel; label: string; description: string; icon: typeof Armchair }[] = [
  { id: "sedentary", label: "Mostly sitting", description: "Desk job, little walking", icon: Armchair },
  { id: "light", label: "Lightly active", description: "Walks some days, light activity 1–3 days/week", icon: Footprints },
  { id: "moderate", label: "Moderately active", description: "Active most days, exercise 3–5 days/week", icon: PersonStanding },
  { id: "very", label: "Very active", description: "Physical job or hard exercise 6–7 days/week", icon: Flame },
];
const DIETS: { id: DietPreference; label: string; description: string; icon: typeof Utensils }[] = [
  { id: "standard", label: "Standard", description: "I eat everything", icon: Utensils },
  { id: "no_pork", label: "No pork", description: "Everything except pork", icon: Ban },
  { id: "vegetarian", label: "Vegetarian", description: "No meat or fish", icon: Leaf },
  { id: "microwave_only", label: "Super lazy / microwave-only", description: "Microwave or no cooking at all", icon: Microwave },
];
const STEP_HINTS = [
  "Fill in your stats to continue",
  "Enter a goal weight to continue",
  "Choose an activity level to continue",
  "Choose a gym option to continue",
  "Choose a food preference to continue",
  "Choose how many meals to continue",
  "",
];
const TITLES = [
  "Tell us your stats",
  "What's your goal weight?",
  "How active are you right now?",
  "Do you have gym access?",
  "Any food preferences?",
  "How many meals a day?",
  "Foods you like or avoid",
];

/** Text fields stay as typed text until they are read. */
type Draft = OnboardingDraftAnswers;

const EMPTY: Draft = {
  units: "imperial", sex: null, age: "", feet: "", inches: "", cm: "", weight: "", goal: "",
  activity: null, gym: null, diet: null, meals: null, pace: "steady", foodDislikes: [], foodLikes: [],
};

/** kg keeps two decimals so switching units back and forth returns the same lb value. */
const weightText = (kg: number, units: UnitSystem) =>
  String(Number(toDisplayWeight(kg, units).toFixed(units === "metric" ? 2 : 1)));

function heightText(cm: number) {
  const total = Math.round(cmToIn(cm));
  return { feet: String(Math.floor(total / 12)), inches: String(total % 12), cm: String(Math.round(cm)) };
}

function draftFrom(p: UserProfile, foodDislikes: string[] = [], foodLikes: string[] = [], workoutMode: WorkoutMode = "home"): Draft {
  return {
    units: p.units, sex: p.sex, age: String(p.age), ...heightText(p.heightCm),
    weight: weightText(p.startWeightKg, p.units),
    goal: weightText(p.goalWeightKg, p.units),
    activity: p.activityLevel, gym: workoutMode === "gym", diet: p.dietPreference, meals: p.mealsPerDay,
    pace: p.pace ?? "steady",
    foodDislikes, foodLikes,
  };
}

function readHeightCm(d: Draft): number | null {
  if (d.units === "metric") return parseNumber(d.cm);
  const ft = parseNumber(d.feet);
  const inch = d.inches.trim() === "" ? 0 : parseNumber(d.inches);
  return ft === null || inch === null || inch >= 12 ? null : inToCm(ft * 12 + inch);
}

function readWeightKg(text: string, units: UnitSystem): number | null {
  const v = parseNumber(text);
  return v === null ? null : fromDisplayWeight(v, units);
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

function Quiz({ existing, demo = false, persistDraft = false, foodDislikes = [], foodLikes = [], workoutMode = "home" }: { existing: UserProfile | null; demo?: boolean; persistDraft?: boolean; foodDislikes?: string[]; foodLikes?: string[]; workoutMode?: WorkoutMode }) {
  const { completeQuiz, accountUser, accountEmail, commitOnboarding, checked, sessionKnown } = useApp();
  const signedIn = !!accountUser || !!accountEmail;
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(1);
  const [touched, setTouched] = useState({ age: false, height: false, weight: false, goal: false });
  const [weightFocused, setWeightFocused] = useState(false);
  const [goalFocused, setGoalFocused] = useState(false);
  const [d, setDraft] = useState<Draft>(() => (existing ? draftFrom(existing, foodDislikes, foodLikes, workoutMode) : EMPTY));
  const [resumed, setResumed] = useState(false);
  const restored = useRef(false);
  const quizIdReady = useRef(false);
  const saveTimer = useRef(0);
  const latest = useRef({ step: 1, answers: existing ? draftFrom(existing, foodDislikes, foodLikes, workoutMode) : EMPTY });
  const set = (patch: Partial<Draft>) => setDraft((prev) => ({ ...prev, ...patch }));
  latest.current = { step, answers: d };

  const owner = resolveOnboardingDraftOwner(accountUser, sessionKnown);

  const writeDraft = (nextStep: number, answers: Draft) => {
    if (!persistDraft || !restored.current) return;
    saveOnboardingDraft({ owner, step: nextStep, answers });
  };

  const age = parseNumber(d.age);
  const heightCm = readHeightCm(d);
  const weightKg = readWeightKg(d.weight, d.units);
  const goalKg = readWeightKg(d.goal, d.units);

  const ageOk = quizAgeAllowed(d.age);
  const heightOk = heightCm !== null && heightCm >= 120 && heightCm <= 230;
  const weightOk = quizWeightAllowed(d.weight, d.units);
  const goalOk = quizWeightAllowed(d.goal, d.units);
  // The server refuses these too (see app/api/plan). Continue stays blocked even while the field is focused.
  const valid = [
    quizStatsContinueEnabled({ sexSelected: !!d.sex, age: d.age, heightOk, heightCm, weight: d.weight, units: d.units }),
    quizGoalContinueEnabled({ goal: d.goal, units: d.units, heightOk, heightCm }),
    !!d.activity,
    d.gym !== null,
    !!d.diet,
    !!d.meals,
    true,
  ][step - 1];

  const goTo = (n: number) => {
    setStep(n);
    writeDraft(n, d);
    window.scrollTo(0, 0);
  };

  useEffect(() => {
    if (quizIdReady.current || existing) return;
    if (persistDraft && !checked) return;
    quizIdReady.current = true;
    const saved = persistDraft ? readOnboardingDraft(resolveOnboardingDraftOwner(accountUser, sessionKnown)) : null;
    if (saved) currentPlanRevealQuizId();
    else startNewPlanRevealQuiz();
  }, [accountUser, checked, existing, persistDraft, sessionKnown]);

  useEffect(() => {
    if (!persistDraft) {
      restored.current = true;
      return;
    }
    if (!checked || restored.current) return;
    restored.current = true;
    const saved = readOnboardingDraft(resolveOnboardingDraftOwner(accountUser, sessionKnown));
    if (!saved) return;
    setDraft(saved.answers);
    setStep(saved.step);
    const progressed = saved.step > 1 || saved.answers.sex !== null || saved.answers.age !== "" || saved.answers.weight !== "" || saved.answers.goal !== "";
    if (progressed) setResumed(true);
  }, [accountUser, checked, persistDraft, sessionKnown]);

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
    if (step < TITLES.length) return goTo(step + 1);
    if (!d.sex || !d.activity || d.gym === null || !d.diet || !d.meals || !ageOk || !heightOk || !weightOk || !goalOk) return;
    if (age === null || heightCm === null || weightKg === null || goalKg === null) return;
    setBusy(true);
    const failure = await completeQuiz(
      {
        units: d.units, sex: d.sex, age, heightCm, startWeightKg: weightKg, goalWeightKg: goalKg,
        activityLevel: d.activity, dietPreference: d.diet, mealsPerDay: d.meals, pace: d.pace,
      },
      !!existing,
      { foodDislikes: d.foodDislikes, foodLikes: d.foodLikes, workoutMode: d.gym ? "gym" : "home" },
    );
    setBusy(false);
    if (failure === "unpaid") return router.push(isPaywallEnabled() ? "/paywall" : SIGN_UP_PATH);
    if (failure) return toast(failureText(failure));
    if (demo) return router.push(existing ? "/today" : "/demo/plan");
    if (existing) {
      clearOnboardingDraft();
      return router.push("/today");
    }
    if (signedIn) {
      const synced = await commitOnboarding();
      if (synced === "consent") return router.replace("/agree?next=/onboarding");
      if (synced !== "ok") return toast(failureText("offline"));
      return router.push("/today");
    }
    clearOnboardingDraft();
    router.push("/onboarding/plan");
  }

  if (step > TITLES.length) return <Reveal />;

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
      valid={valid && !busy}
      continueLabel={step === TITLES.length ? "See my plan" : "Continue"}
      disabledHint={STEP_HINTS[step - 1]}
      onBack={() => (step === 1 ? (demo ? router.push(existing ? "/progress" : "/") : router.push("/")) : goTo(step - 1))}
      onContinue={next}
    >
      {resumed && <p className="-mt-2 mb-4 text-sm text-muted">Picked up where you left off</p>}
      {step === 1 && (
        <div className="space-y-5">
          <p className="text-[14px] leading-[1.45] text-muted">{ELIGIBILITY_NOTE}. We can&apos;t make a plan for anyone under 18.</p>
          <Segmented label="Units" options={[["imperial", "lb / ft"], ["metric", "kg / cm"]]} value={d.units} onChange={(u) => setDraft((prev) => convertUnits(prev, u))} />
          <div>
            <div role="radiogroup" aria-label="Sex" className="grid grid-cols-2 gap-3">
              <OptionCard label="Female" selected={d.sex === "female"} onSelect={() => set({ sex: "female" })} />
              <OptionCard label="Male" selected={d.sex === "male"} onSelect={() => set({ sex: "male" })} />
            </div>
            <p className="mt-2 text-sm text-muted">Used only to estimate your calorie needs</p>
          </div>
          <NumberField label="Age" unit="years" value={d.age} onChange={(v) => set({ age: v })} onBlur={() => setTouched((prev) => ({ ...prev, age: true }))} error={ageError} />
          <div>
            {d.units === "imperial" ? (
              <div className="flex gap-3">
                <NumberField label="Height" unit="ft" value={d.feet} onChange={(v) => set({ feet: v })} onBlur={() => setTouched((prev) => ({ ...prev, height: true }))} />
                <NumberField label="Inches" unit="in" value={d.inches} onChange={(v) => set({ inches: v })} onBlur={() => setTouched((prev) => ({ ...prev, height: true }))} />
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
          {!goalFocused && goalOk && weightOk && goalKg !== null && weightKg !== null && goalKg >= weightKg && (
            <p className="rounded-control bg-brand-tint p-3 text-sm">We&apos;ll set you up with a balanced maintenance-style plan.</p>
          )}
        </div>
      )}
      {step === 3 && (
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-muted">EasyLean works whether you walk at home or already lift. Daily steps are the movement target; workouts stay optional.</p>
          <div role="radiogroup" aria-label={TITLES[2]} className="space-y-4">
            {ACTIVITIES.map((a) => <OptionCard key={a.id} icon={a.icon} label={a.label} description={a.description} selected={d.activity === a.id} onSelect={() => set({ activity: a.id })} />)}
          </div>
          {d.sex && d.activity && age !== null && heightCm !== null && weightKg !== null && goalKg !== null && (
            <PacePicker
              value={d.pace}
              onChange={(pace: Pace) => set({ pace })}
              body={{ sex: d.sex, age, heightCm, startWeightKg: weightKg, goalWeightKg: goalKg, activityLevel: d.activity }}
            />
          )}
        </div>
      )}
      {step === 4 && (
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-muted">This only changes the optional bonus workouts. Daily steps still come from how active you are.</p>
          <div role="radiogroup" aria-label={TITLES[3]} className="space-y-4">
            <OptionCard icon={House} label="No gym" description="Home circuits, walks, and bodyweight moves" selected={d.gym === false} onSelect={() => set({ gym: false })} />
            <OptionCard icon={Dumbbell} label="Yes, I can use a gym" description="Machine and free-weight sessions" selected={d.gym === true} onSelect={() => set({ gym: true })} />
          </div>
        </div>
      )}
      {step === 5 && (
        <div role="radiogroup" aria-label={TITLES[4]} className="space-y-4">
          {DIETS.map((o) => <OptionCard key={o.id} icon={o.icon} label={o.label} description={o.description} selected={d.diet === o.id} onSelect={() => set({ diet: o.id })} />)}
        </div>
      )}
      {step === 6 && (
        <div role="radiogroup" aria-label={TITLES[5]} className="space-y-4">
          <OptionCard icon={Soup} label="2 meals + snack" description="Lunch, dinner, and a snack" selected={d.meals === 2} onSelect={() => set({ meals: 2 })} />
          <OptionCard icon={Salad} label="3 meals + snack" description="Breakfast, lunch, dinner, and a snack" selected={d.meals === 3} onSelect={() => set({ meals: 3 })} />
        </div>
      )}
      {step === 7 && (
        <div className="space-y-3">
          <p className="text-sm text-muted">Skip anything you want. We never recommend foods you avoid, and we lean toward foods you like.</p>
          <AllergenNote />
          <FoodPrefEditor
            dislikes={d.foodDislikes}
            likes={d.foodLikes}
            collapsible
            defaultOpen
            scrollSuggestions
            onChange={({ dislikes, likes }) => set({ foodDislikes: dislikes, foodLikes: likes })}
          />
        </div>
      )}
    </QuizStep>
  );
}

function Reveal() {
  const { state, today } = useApp();
  if (!state?.profile || !state.targets) return <Skeleton />;
  return <PlanReveal profile={state.profile} targets={state.targets} plan={state.plan} today={today} />;
}

export function Onboarding({ demo = false, edit = false }: { demo?: boolean; edit?: boolean }) {
  const { state, accountUser, accountEmail, commitOnboarding } = useApp();
  const toast = useToast();
  const router = useRouter();
  const editing = edit || useSearchParams().get("edit") === "1";
  const signedIn = !!accountUser || !!accountEmail;
  const previewReady = demo
    ? !!state?.profile && !!state.targets && state.plan.length > 0
    : hasCompletedQuiz(state);
  const incompletePlan = !demo && hasIncompleteQuizPlan(state);

  useEffect(() => {
    if (!state || demo || editing) return;
    if (incompletePlan) {
      router.replace(signedIn ? FINISH_SETUP_PATH : `/signin?next=${encodeURIComponent(FINISH_SETUP_PATH)}`);
      return;
    }
    if (!previewReady) return;
    if (signedIn) {
      void commitOnboarding().then((synced) => {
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
    router.replace("/onboarding/plan");
  }, [commitOnboarding, demo, editing, incompletePlan, previewReady, router, signedIn, state, toast]);

  if (!state) return <Skeleton />;
  if (!editing && (previewReady || incompletePlan) && !demo) return <Skeleton />;
  const persistDraft = !demo && !editing && !demoSessionActive() && !filmingSessionActive() && !isFilming(state) && !isDemo(state);
  return <Quiz existing={editing && !isDemo(state) ? state.profile : null} demo={demo} persistDraft={persistDraft} foodDislikes={state.foodDislikes} foodLikes={state.foodLikes} workoutMode={state.workoutMode} />;
}
