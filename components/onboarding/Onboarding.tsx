"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Skeleton } from "@/components/layout/AppScreen";
import { FoodPrefEditor } from "@/components/food/FoodPrefEditor";
import { NumberField } from "@/components/onboarding/NumberField";
import { OptionCard } from "@/components/onboarding/OptionCard";
import { PlanReveal } from "@/components/onboarding/PlanReveal";
import { QuizStep } from "@/components/onboarding/QuizStep";
import { Segmented } from "@/components/ui/Segmented";
import { failureText, useToast } from "@/components/ui/Toast";
import { minHealthyKg } from "@/lib/calc";
import { SIGN_UP_PATH } from "@/lib/clickwrap";
import { isDemo } from "@/lib/demo";
import { isPaywallEnabled } from "@/lib/flags";
import { hasCompletedQuiz, hasIncompleteQuizPlan } from "@/lib/onboardingGate";
import { FINISH_SETUP_PATH } from "@/lib/profile/finishSetup";
import { useApp } from "@/lib/store";
import { AllergyEditor, typedAllergies } from "@/components/personal/AllergyEditor";
import { mealsChoice, type MealsChoice } from "@/components/personal/FitSettings";
import { BudgetField, CookTimeField, StepBandField } from "@/components/personal/fields";
import { targetsOn } from "@/lib/checkin";
import { todayKey } from "@/lib/dates";
import type { Allergen } from "@/lib/logic/allergens";
import { DEFAULT_BUDGET, DEFAULT_COOK_TIME, DEFAULT_STEP_BAND, emptyPersonal, type Budget, type CookTime, type Personal } from "@/lib/logic/personal";
import type { StepBand } from "@/lib/logic/stepRamp";
import { slotsFor } from "@/lib/plan";
import type { ActivityLevel, DietPreference, Pace, Sex, UnitSystem, UserProfile } from "@/lib/types";
import type { WorkoutMode } from "@/lib/logic/workouts";
import {
  cmToIn,
  fromDisplayWeight,
  inToCm,
  isPlausibleWeightKg,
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
const DIETS: { id: DietPreference; label: string; description: string }[] = [
  { id: "standard", label: "Standard", description: "I eat everything" },
  { id: "no_pork", label: "No pork", description: "Everything except pork" },
  { id: "vegetarian", label: "Vegetarian", description: "No meat or fish" },
  { id: "microwave_only", label: "Super lazy / microwave-only", description: "Microwave or no cooking at all" },
];
const PACES: { id: Pace; label: string; description: string }[] = [
  { id: "gentle", label: "Relaxed", description: "About 0.5 lb a week" },
  { id: "steady", label: "Steady", description: "About 1 lb a week. Right for most people" },
  { id: "faster", label: "Faster", description: "About 1.5 lb a week, never more than 1% of your weight" },
];
const TITLES = [
  "Tell us your stats",
  "What's your goal weight?",
  "How fast do you want to go?",
  "How active are you right now?",
  "Do you have gym access?",
  "Any food preferences?",
  "Any food allergies?",
  "How many meals a day?",
  "Time and budget",
  "Foods you like or avoid",
];

/** Text fields stay as typed text until they are read. */
interface Draft {
  units: UnitSystem;
  sex: Sex | null;
  age: string;
  feet: string;
  inches: string;
  cm: string;
  weight: string;
  goal: string;
  activity: ActivityLevel | null;
  gym: boolean | null;
  diet: DietPreference | null;
  meals: MealsChoice;
  pace: Pace;
  /** null = not answered. New people then get the usual answer for how active they are. */
  steps: StepBand | null;
  allergies: Allergen[];
  customAllergens: string[];
  typed: string;
  cookTime: CookTime;
  budget: Budget;
  foodDislikes: string[];
  foodLikes: string[];
}

const EMPTY: Draft = {
  units: "imperial", sex: null, age: "", feet: "", inches: "", cm: "", weight: "", goal: "",
  activity: null, gym: null, diet: null, meals: "3", pace: "steady", steps: null,
  allergies: [], customAllergens: [], typed: "", cookTime: DEFAULT_COOK_TIME, budget: DEFAULT_BUDGET, foodDislikes: [], foodLikes: [],
};

/** kg keeps two decimals so switching units back and forth returns the same lb value. */
const weightText = (kg: number, units: UnitSystem) =>
  String(Number(toDisplayWeight(kg, units).toFixed(units === "metric" ? 2 : 1)));

function heightText(cm: number) {
  const total = Math.round(cmToIn(cm));
  return { feet: String(Math.floor(total / 12)), inches: String(total % 12), cm: String(Math.round(cm)) };
}

function draftFrom(p: UserProfile, foodDislikes: string[] = [], foodLikes: string[] = [], workoutMode: WorkoutMode = "home", personal: Personal = emptyPersonal()): Draft {
  return {
    units: p.units, sex: p.sex, age: String(p.age), ...heightText(p.heightCm),
    weight: weightText(p.startWeightKg, p.units),
    goal: weightText(p.goalWeightKg, p.units),
    activity: p.activityLevel, gym: workoutMode === "gym", diet: p.dietPreference, meals: mealsChoice(p.mealsPerDay, personal.snack),
    pace: p.pace ?? "steady", steps: personal.usualSteps?.band ?? null, allergies: personal.allergies, customAllergens: personal.customAllergens, typed: "",
    cookTime: personal.cookTime ?? DEFAULT_COOK_TIME, budget: personal.budget ?? DEFAULT_BUDGET,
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

function Quiz({ existing, demo = false, foodDislikes = [], foodLikes = [], workoutMode = "home", personal }: { personal: Personal; existing: UserProfile | null; demo?: boolean; foodDislikes?: string[]; foodLikes?: string[]; workoutMode?: WorkoutMode }) {
  const { completeQuiz, accountUser, accountEmail, commitOnboarding } = useApp();
  const signedIn = !!accountUser || !!accountEmail;
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(1);
  const [d, setDraft] = useState<Draft>(() => (existing ? draftFrom(existing, foodDislikes, foodLikes, workoutMode, personal) : EMPTY));
  const set = (patch: Partial<Draft>) => setDraft((prev) => ({ ...prev, ...patch }));

  const age = parseNumber(d.age);
  const heightCm = readHeightCm(d);
  const weightKg = readWeightKg(d.weight, d.units);
  const goalKg = readWeightKg(d.goal, d.units);

  const ageOk = age !== null && Number.isInteger(age) && age >= 18 && age <= 80;
  const heightOk = heightCm !== null && heightCm >= 120 && heightCm <= 230;
  const weightOk = weightKg !== null && isPlausibleWeightKg(weightKg);
  const goalOk = goalKg !== null && isPlausibleWeightKg(goalKg);
  // The server refuses these too (see app/api/plan).
  const tooLow = (kg: number | null) => heightOk && kg !== null && kg < minHealthyKg(heightCm);
  const weightTooLow = weightOk && tooLow(weightKg);
  const goalTooLow = goalOk && tooLow(goalKg);
  const lowest = heightOk ? `${Math.ceil(toDisplayWeight(minHealthyKg(heightCm), d.units))} ${weightUnit(d.units)}` : "";
  const valid = [!!d.sex && ageOk && heightOk && weightOk && !weightTooLow, goalOk && !goalTooLow, true, !!d.activity, d.gym !== null, !!d.diet, true, true, true, true][step - 1];
  const mealsPerDay = d.meals.startsWith("2") ? 2 : 3;
  const snack = d.meals.endsWith("s");

  const goTo = (n: number) => {
    setStep(n);
    window.scrollTo(0, 0);
  };

  async function next() {
    if (step < TITLES.length) return goTo(step + 1);
    if (!d.sex || !d.activity || d.gym === null || !d.diet || !ageOk || !heightOk || !weightOk || !goalOk) return;
    // Somebody editing an older plan who skips the steps question keeps the step goal they have.
    const band = d.steps ?? (existing ? null : DEFAULT_STEP_BAND[d.activity]);
    const usualSteps = !band ? null : band === personal.usualSteps?.band ? personal.usualSteps : { band, since: todayKey() };
    setBusy(true);
    const failure = await completeQuiz(
      {
        units: d.units, sex: d.sex, age, heightCm, startWeightKg: weightKg, goalWeightKg: goalKg,
        activityLevel: d.activity, dietPreference: d.diet, mealsPerDay, pace: d.pace,
        ...(existing?.dailyStepTarget !== undefined ? { dailyStepTarget: existing.dailyStepTarget } : {}),
      },
      !!existing,
      { foodDislikes: d.foodDislikes, foodLikes: d.foodLikes, workoutMode: d.gym ? "gym" : "home",
        personal: { ...personal, ...typedAllergies(d), usualSteps, cookTime: d.cookTime, budget: d.budget, snack } },
    );
    setBusy(false);
    if (failure === "unpaid") return router.push(isPaywallEnabled() ? "/paywall" : SIGN_UP_PATH);
    if (failure) return toast(failureText(failure));
    if (demo) return router.push(existing ? "/today" : "/demo/plan");
    if (existing) return router.push("/today");
    if (signedIn) {
      await commitOnboarding();
      return router.push("/today");
    }
    router.push("/onboarding/plan");
  }

  if (step > TITLES.length) return <Reveal />;

  // Errors wait until enough has been typed that they are not just noise.
  const ageError = d.age.length >= 2 && !ageOk ? "Enter an age from 18 to 80." : null;
  const weightError = (text: string, ok: boolean) =>
    text.length >= (d.units === "imperial" ? 3 : 2) && !ok ? "That doesn't look right. Check the number and units." : null;
  const heightTyped = d.units === "imperial" ? d.feet !== "" : d.cm.length >= 3;

  return (
    <QuizStep
      step={step}
      total={TITLES.length}
      title={TITLES[step - 1]}
      valid={valid && !busy}
      continueLabel={step === TITLES.length ? "See my plan" : "Continue"}
      onBack={() => (step === 1 ? (demo ? router.push(existing ? "/progress" : "/") : router.push("/")) : goTo(step - 1))}
      onContinue={next}
    >
      {step === 1 && (
        <div className="space-y-5">
          <Segmented label="Units" options={[["imperial", "lb / ft"], ["metric", "kg / cm"]]} value={d.units} onChange={(u) => setDraft((prev) => convertUnits(prev, u))} />
          <div>
            <div role="radiogroup" aria-label="Sex" className="grid grid-cols-2 gap-3">
              <OptionCard label="Female" selected={d.sex === "female"} onSelect={() => set({ sex: "female" })} />
              <OptionCard label="Male" selected={d.sex === "male"} onSelect={() => set({ sex: "male" })} />
            </div>
            <p className="mt-2 text-sm text-muted">Used only to estimate your calorie needs</p>
          </div>
          <NumberField label="Age" unit="years" value={d.age} onChange={(v) => set({ age: v })} error={ageError} />
          <div>
            {d.units === "imperial" ? (
              <div className="flex gap-3">
                <NumberField label="Height" unit="ft" value={d.feet} onChange={(v) => set({ feet: v })} />
                <NumberField label="Inches" unit="in" value={d.inches} onChange={(v) => set({ inches: v })} />
              </div>
            ) : (
              <NumberField label="Height" unit="cm" value={d.cm} onChange={(v) => set({ cm: v })} />
            )}
            {heightTyped && !heightOk && <p className="mt-1.5 text-sm text-streak-dark">Check your height.</p>}
          </div>
          <NumberField label="Current weight" unit={weightUnit(d.units)} value={d.weight} onChange={(v) => set({ weight: v })} error={weightTooLow ? "You're already below the healthy range for your height, so a weight-loss plan isn't right for you. Please talk to a doctor." : weightError(d.weight, weightOk)} />
        </div>
      )}
      {step === 2 && (
        <div className="space-y-4">
          <NumberField label="Goal weight" unit={weightUnit(d.units)} value={d.goal} onChange={(v) => set({ goal: v })} error={goalTooLow ? `That's below the healthy range for your height. Choose ${lowest} or more.` : weightError(d.goal, goalOk)} />
          {goalOk && weightOk && goalKg >= weightKg && (
            <p className="rounded-control bg-brand-tint p-3 text-sm">We&apos;ll set you up with a balanced maintenance-style plan.</p>
          )}
        </div>
      )}
      {step === 3 && (
        <div className="space-y-3">
          <p className="text-sm text-muted">You can change this any time in Settings. We never set calories below a safe minimum.</p>
          <div role="radiogroup" aria-label={TITLES[2]} className="space-y-3">
            {PACES.map((p) => <OptionCard key={p.id} label={p.label} description={p.description} selected={d.pace === p.id} onSelect={() => set({ pace: p.id })} />)}
          </div>
        </div>
      )}
      {step === 4 && (
        <div className="space-y-3">
          <p className="text-sm text-muted">EasyLean works whether you walk at home or already lift. Daily steps are the movement target; workouts stay optional.</p>
          <div role="radiogroup" aria-label={TITLES[3]} className="space-y-3">
            {ACTIVITIES.map((a) => <OptionCard key={a.id} label={a.label} description={a.description} selected={d.activity === a.id} onSelect={() => set({ activity: a.id })} />)}
          </div>
          <div className="pt-4">
            <StepBandField value={d.steps ?? (d.activity && !existing ? DEFAULT_STEP_BAND[d.activity] : null)} onChange={(steps) => set({ steps })} />
          </div>
        </div>
      )}
      {step === 5 && (
        <div className="space-y-3">
          <p className="text-sm text-muted">This only changes the optional bonus workouts. Daily steps still come from how active you are.</p>
          <div role="radiogroup" aria-label={TITLES[4]} className="space-y-3">
            <OptionCard label="No gym" description="Home circuits, walks, and bodyweight moves" selected={d.gym === false} onSelect={() => set({ gym: false })} />
            <OptionCard label="Yes, I can use a gym" description="Machine and free-weight sessions" selected={d.gym === true} onSelect={() => set({ gym: true })} />
          </div>
        </div>
      )}
      {step === 6 && (
        <div role="radiogroup" aria-label={TITLES[5]} className="space-y-3">
          {DIETS.map((o) => <OptionCard key={o.id} label={o.label} description={o.description} selected={d.diet === o.id} onSelect={() => set({ diet: o.id })} />)}
        </div>
      )}
      {step === 7 && (
        <div className="space-y-3">
          <p className="text-sm text-muted">Pick any that apply, or skip this. We keep them out of every meal, swap and grocery list.</p>
          <AllergyEditor
            value={d}
            onChange={set}
            diet={d.diet ?? "standard"}
            slots={slotsFor(mealsPerDay, snack)}
          />
        </div>
      )}
      {step === 8 && (
        <div role="radiogroup" aria-label={TITLES[7]} className="space-y-3">
          <OptionCard label="2 meals" description="Lunch and dinner" selected={d.meals === "2"} onSelect={() => set({ meals: "2" })} />
          {existing && mealsChoice(existing.mealsPerDay, personal.snack) === "2s" && (
            <OptionCard label="2 meals + snack" description="Lunch, dinner, and a snack" selected={d.meals === "2s"} onSelect={() => set({ meals: "2s" })} />
          )}
          <OptionCard label="3 meals" description="Breakfast, lunch, and dinner" selected={d.meals === "3"} onSelect={() => set({ meals: "3" })} />
          <OptionCard label="3 meals + snack" description="Breakfast, lunch, dinner, and a snack" selected={d.meals === "3s"} onSelect={() => set({ meals: "3s" })} />
        </div>
      )}
      {step === 9 && (
        <div className="space-y-6">
          <CookTimeField value={d.cookTime} onChange={(cookTime) => set({ cookTime })} />
          <BudgetField value={d.budget} onChange={(budget) => set({ budget })} />
          <p className="text-sm text-muted">We pick meals that fit. Not sure? These defaults work for most people.</p>
        </div>
      )}
      {step === 10 && (
        <div className="space-y-3">
          <p className="text-sm text-muted">Skip anything you want. We never recommend foods you avoid, and we lean toward foods you like.</p>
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
  return <PlanReveal profile={state.profile} targets={targetsOn({ ...state, targets: state.targets }, today)} plan={state.plan} today={today} />;
}

export function Onboarding({ demo = false, edit = false }: { demo?: boolean; edit?: boolean }) {
  const { state, accountUser, accountEmail, commitOnboarding } = useApp();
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
      void commitOnboarding().finally(() => router.replace("/today"));
      return;
    }
    router.replace("/onboarding/plan");
  }, [commitOnboarding, demo, editing, incompletePlan, previewReady, router, signedIn, state]);

  if (!state) return <Skeleton />;
  if (!editing && (previewReady || incompletePlan) && !demo) return <Skeleton />;
  return <Quiz existing={editing && !isDemo(state) ? state.profile : null} demo={demo} foodDislikes={state.foodDislikes} foodLikes={state.foodLikes} workoutMode={state.workoutMode} personal={isDemo(state) ? emptyPersonal() : state.personal} />;
}
