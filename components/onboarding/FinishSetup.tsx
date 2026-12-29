"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Skeleton } from "@/components/layout/AppScreen";
import { FoodPrefEditor } from "@/components/food/FoodPrefEditor";
import { AllergenNote } from "@/components/legal/AllergenNote";
import { NumberField } from "@/components/onboarding/NumberField";
import { OptionCard } from "@/components/onboarding/OptionCard";
import { PacePicker } from "@/components/plan/PacePicker";
import { QuizStep } from "@/components/onboarding/QuizStep";
import { Segmented } from "@/components/ui/Segmented";
import { failureText, useToast } from "@/components/ui/Toast";
import {
  quizAgeAllowed,
  quizAgeError,
  quizHeightError,
  quizWeightAllowed,
  quizWeightError,
  quizWeightTooLowError,
  showCommittedError,
} from "@/lib/logic/quizFieldErrors";
import { demoSessionActive } from "@/lib/demoSession";
import { filmingSessionActive } from "@/lib/filming";
import { missingRequiredQuizFields, type RequiredQuizField } from "@/lib/profile/required";
import { FINISH_SETUP_PATH, markFinishSetupThisOpen, shouldShowFinishSetup } from "@/lib/profile/finishSetup";
import { useApp } from "@/lib/store";
import type { ActivityLevel, DietPreference, Pace, Sex, UnitSystem, UserProfile } from "@/lib/types";
import {
  cmToIn,
  fromDisplayWeight,
  inToCm,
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

const STATS_FIELDS: RequiredQuizField[] = ["sex", "age", "heightCm", "startWeightKg"];

type StepId = "stats" | "goal" | "activity" | "diet" | "meals" | "food";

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
  diet: DietPreference | null;
  meals: 2 | 3 | null;
  pace: Pace;
  foodDislikes: string[];
  foodLikes: string[];
}

const weightText = (kg: number, units: UnitSystem) =>
  String(Number(toDisplayWeight(kg, units).toFixed(units === "metric" ? 2 : 1)));

function heightText(cm: number) {
  const total = Math.round(cmToIn(cm));
  return { feet: String(Math.floor(total / 12)), inches: String(total % 12), cm: String(Math.round(cm)) };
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

function draftFrom(profile: Partial<UserProfile> | null, foodDislikes: string[], foodLikes: string[]): Draft {
  const units = profile?.units === "metric" ? "metric" : "imperial";
  const height = typeof profile?.heightCm === "number" ? heightText(profile.heightCm) : { feet: "", inches: "", cm: "" };
  return {
    units,
    sex: profile?.sex === "female" || profile?.sex === "male" ? profile.sex : null,
    age: typeof profile?.age === "number" ? String(profile.age) : "",
    ...height,
    weight: typeof profile?.startWeightKg === "number" ? weightText(profile.startWeightKg, units) : "",
    goal: typeof profile?.goalWeightKg === "number" ? weightText(profile.goalWeightKg, units) : "",
    activity: profile?.activityLevel ?? null,
    diet: profile?.dietPreference ?? null,
    meals: profile?.mealsPerDay === 2 || profile?.mealsPerDay === 3 ? profile.mealsPerDay : null,
    pace: profile?.pace ?? "steady",
    foodDislikes,
    foodLikes,
  };
}

function stepsFor(missing: readonly RequiredQuizField[]): StepId[] {
  const steps: StepId[] = [];
  if (missing.some((field) => STATS_FIELDS.includes(field))) steps.push("stats");
  if (missing.includes("goalWeightKg")) steps.push("goal");
  if (missing.includes("activityLevel")) steps.push("activity");
  if (missing.includes("dietPreference")) steps.push("diet");
  if (missing.includes("mealsPerDay")) steps.push("meals");
  steps.push("food");
  return steps;
}

const STEP_TITLE: Record<StepId, string> = {
  stats: "Finish setting up your plan",
  goal: "What's your goal weight?",
  activity: "How active are you right now?",
  diet: "Any food preferences?",
  meals: "How many meals a day?",
  food: "Foods you like or avoid",
};

export function FinishSetup() {
  const app = useApp();
  const router = useRouter();
  const toast = useToast();
  const { state, checked, accountUser, accountEmail } = app;
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(1);
  const [touched, setTouched] = useState({ age: false, height: false, weight: false, goal: false });
  const [weightFocused, setWeightFocused] = useState(false);
  const [goalFocused, setGoalFocused] = useState(false);
  const missing = useMemo(() => missingRequiredQuizFields(state?.profile), [state?.profile]);
  const steps = useMemo(() => stepsFor(missing), [missing]);
  const seeded = useRef(false);
  const [d, setDraft] = useState<Draft>(() => draftFrom(state?.profile ?? null, state?.foodDislikes ?? [], state?.foodLikes ?? []));
  const set = (patch: Partial<Draft>) => setDraft((prev) => ({ ...prev, ...patch }));

  const demo = typeof window !== "undefined" && demoSessionActive();
  const filming = typeof window !== "undefined" && filmingSessionActive();
  const signedIn = !!accountUser || !!accountEmail;
  const show = shouldShowFinishSetup(state, {
    signedIn,
    demo,
    filming,
    pathname: FINISH_SETUP_PATH,
    onboarding: false,
  });

  useEffect(() => {
    if (!checked || !state) return;
    if (demo || filming) {
      router.replace(demo ? "/demo" : "/film");
      return;
    }
    if (!signedIn) {
      router.replace(`/signin?next=${encodeURIComponent(FINISH_SETUP_PATH)}`);
      return;
    }
    if (!show) router.replace(state.profile && state.targets ? "/today" : "/onboarding");
  }, [checked, demo, filming, router, show, signedIn, state]);

  useEffect(() => {
    if (show) markFinishSetupThisOpen();
  }, [show]);

  useEffect(() => {
    if (!state?.profile || seeded.current) return;
    seeded.current = true;
    setDraft(draftFrom(state.profile, state.foodDislikes, state.foodLikes));
  }, [state]);

  if (!state || !checked || !show) return <Skeleton />;

  const current = steps[step - 1] ?? "food";
  const age = parseNumber(d.age);
  const heightCm = readHeightCm(d);
  const weightKg = readWeightKg(d.weight, d.units);
  const goalKg = readWeightKg(d.goal, d.units);
  const ageOk = quizAgeAllowed(d.age);
  const heightOk = heightCm !== null && heightCm >= 120 && heightCm <= 230;
  const weightOk = quizWeightAllowed(d.weight, d.units);
  const goalOk = quizWeightAllowed(d.goal, d.units);
  const weightTooLow = !!quizWeightTooLowError(d.weight, d.units, heightOk ? heightCm : null, true, "current");
  const goalTooLow = !!quizWeightTooLowError(d.goal, d.units, heightOk ? heightCm : null, true, "goal");
  const showWeightError = showCommittedError(touched.weight, false) && !weightFocused;
  const showGoalError = showCommittedError(touched.goal, false) && !goalFocused;
  const weightError = quizWeightTooLowError(d.weight, d.units, heightOk ? heightCm : null, showWeightError, "current")
    ?? quizWeightError(d.weight, d.units, showWeightError);
  const goalError = quizWeightTooLowError(d.goal, d.units, heightOk ? heightCm : null, showGoalError, "goal")
    ?? quizWeightError(d.goal, d.units, showGoalError);
  const ageError = quizAgeError(d.age, showCommittedError(touched.age, false));
  const heightTyped = d.units === "imperial" ? d.feet !== "" : d.cm !== "";
  const heightError = quizHeightError(heightOk, heightTyped, showCommittedError(touched.height, false));
  const statsOk =
    (!missing.includes("sex") || !!d.sex) &&
    (!missing.includes("age") || ageOk) &&
    (!missing.includes("heightCm") || heightOk) &&
    (!missing.includes("startWeightKg") || (weightOk && !weightTooLow));
  const valid =
    current === "stats" ? statsOk
      : current === "goal" ? goalOk && !goalTooLow
        : current === "activity" ? !!d.activity
          : current === "diet" ? !!d.diet
            : current === "meals" ? !!d.meals
              : true;

  async function submit() {
    const profile = state?.profile;
    if (!profile) return;
    const nextSex = d.sex ?? profile.sex;
    const nextAge = ageOk ? age! : profile.age;
    const nextHeight = heightOk ? heightCm! : profile.heightCm;
    const nextWeight = weightOk ? weightKg! : profile.startWeightKg;
    const nextGoal = goalOk ? goalKg! : profile.goalWeightKg;
    const nextActivity = d.activity ?? profile.activityLevel;
    const nextDiet = d.diet ?? profile.dietPreference;
    const nextMeals = d.meals ?? profile.mealsPerDay;
    if (!nextSex || !nextActivity || !nextDiet || !nextMeals) return;
    setBusy(true);
    const failure = await app.finishSetup(
      {
        units: d.units,
        sex: nextSex,
        age: nextAge,
        heightCm: nextHeight,
        startWeightKg: nextWeight,
        goalWeightKg: nextGoal,
        activityLevel: nextActivity,
        dietPreference: nextDiet,
        mealsPerDay: nextMeals,
        pace: d.pace,
        dailyStepTarget: profile.dailyStepTarget,
      },
      { foodDislikes: d.foodDislikes, foodLikes: d.foodLikes },
    );
    setBusy(false);
    if (failure) return toast(failureText(failure));
    router.replace("/today");
  }

  async function next() {
    if (step < steps.length) {
      setStep(step + 1);
      window.scrollTo(0, 0);
      return;
    }
    await submit();
  }

  return (
    <QuizStep
      step={step}
      total={steps.length}
      title={STEP_TITLE[current]}
      valid={valid && !busy}
      continueLabel={step === steps.length ? "Save and rebuild my plan" : "Continue"}
      onBack={() => (step === 1 ? undefined : setStep(step - 1))}
      onContinue={next}
    >
      {current === "stats" && (
        <div className="space-y-5">
          <p className="text-sm text-muted">A few answers never made it onto your saved plan. Fill in only what is missing.</p>
          {missing.includes("sex") || missing.includes("age") || missing.includes("heightCm") || missing.includes("startWeightKg") ? (
            <Segmented label="Units" options={[["imperial", "lb / ft"], ["metric", "kg / cm"]]} value={d.units} onChange={(units) => set({ units })} />
          ) : null}
          {missing.includes("sex") && (
            <div role="radiogroup" aria-label="Sex" className="grid grid-cols-2 gap-3">
              <OptionCard label="Female" selected={d.sex === "female"} onSelect={() => set({ sex: "female" })} />
              <OptionCard label="Male" selected={d.sex === "male"} onSelect={() => set({ sex: "male" })} />
            </div>
          )}
          {missing.includes("age") && <NumberField label="Age" unit="years" value={d.age} onChange={(v) => set({ age: v })} onBlur={() => setTouched((prev) => ({ ...prev, age: true }))} error={ageError} />}
          {missing.includes("heightCm") && (
            d.units === "imperial" ? (
              <div className="flex gap-3">
                <NumberField label="Height" unit="ft" value={d.feet} onChange={(v) => set({ feet: v })} onBlur={() => setTouched((prev) => ({ ...prev, height: true }))} />
                <NumberField label="Inches" unit="in" value={d.inches} onChange={(v) => set({ inches: v })} onBlur={() => setTouched((prev) => ({ ...prev, height: true }))} />
              </div>
            ) : (
              <NumberField label="Height" unit="cm" value={d.cm} onChange={(v) => set({ cm: v })} onBlur={() => setTouched((prev) => ({ ...prev, height: true }))} />
            )
          )}
          {missing.includes("heightCm") && heightError && <p className="mt-1.5 text-sm text-streak-dark">{heightError}</p>}
          {missing.includes("startWeightKg") && (
            <div
              onFocus={() => setWeightFocused(true)}
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                  setWeightFocused(false);
                  setTouched((prev) => ({ ...prev, weight: true }));
                }
              }}
            >
              <NumberField
                label="Current weight"
                unit={weightUnit(d.units)}
                value={d.weight}
                onChange={(v) => set({ weight: v })}
                error={weightError}
              />
            </div>
          )}
        </div>
      )}
      {current === "goal" && (
        <div
          onFocus={() => setGoalFocused(true)}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
              setGoalFocused(false);
              setTouched((prev) => ({ ...prev, goal: true }));
            }
          }}
        >
          <NumberField
            label="Goal weight"
            unit={weightUnit(d.units)}
            value={d.goal}
            onChange={(v) => set({ goal: v })}
            error={goalError}
          />
        </div>
      )}
      {current === "activity" && (
        <div role="radiogroup" aria-label={STEP_TITLE.activity} className="space-y-3">
          {ACTIVITIES.map((a) => <OptionCard key={a.id} label={a.label} description={a.description} selected={d.activity === a.id} onSelect={() => set({ activity: a.id })} />)}
        </div>
      )}
      {current === "diet" && (
        <div role="radiogroup" aria-label={STEP_TITLE.diet} className="space-y-3">
          {DIETS.map((o) => <OptionCard key={o.id} label={o.label} description={o.description} selected={d.diet === o.id} onSelect={() => set({ diet: o.id })} />)}
        </div>
      )}
      {current === "meals" && (
        <div role="radiogroup" aria-label={STEP_TITLE.meals} className="space-y-3">
          <OptionCard label="2 meals + snack" description="Lunch, dinner, and a snack" selected={d.meals === 2} onSelect={() => set({ meals: 2 })} />
          <OptionCard label="3 meals + snack" description="Breakfast, lunch, dinner, and a snack" selected={d.meals === 3} onSelect={() => set({ meals: 3 })} />
        </div>
      )}
      {current === "food" && (
        <div className="space-y-3">
          {(() => {
            const profile = state.profile;
            const sex = d.sex ?? profile?.sex;
            const nextAge = ageOk ? age! : profile?.age;
            const nextHeight = heightOk ? heightCm! : profile?.heightCm;
            const nextWeight = weightOk ? weightKg! : profile?.startWeightKg;
            const nextGoal = goalOk ? goalKg! : profile?.goalWeightKg;
            const nextActivity = d.activity ?? profile?.activityLevel;
            if (!sex || nextAge == null || nextHeight == null || nextWeight == null || nextGoal == null || !nextActivity) return null;
            return (
              <PacePicker
                value={d.pace}
                onChange={(pace) => set({ pace })}
                body={{ sex, age: nextAge, heightCm: nextHeight, startWeightKg: nextWeight, goalWeightKg: nextGoal, activityLevel: nextActivity }}
              />
            );
          })()}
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
