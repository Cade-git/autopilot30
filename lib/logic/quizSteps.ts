import { goalOf } from "../calc";
import type { OnboardingDraftAnswers } from "../onboardingDraft";
import { REQUIRED_QUIZ_FIELDS, type RequiredQuizField } from "../profile/required";
import type { Pace, UnitSystem } from "../types";
import { fromDisplayWeight, inToCm, parseNumber } from "../units";
import { quizAgeAllowed, quizGoalContinueEnabled, quizWeightAllowed, quizWeightTooLowError } from "./quizFieldErrors";

/** The quiz pages in order. Page numbers start at 1. */
export const QUIZ_TOPICS = ["stats", "goal", "activity", "eating", "food"] as const;
export type QuizTopic = (typeof QUIZ_TOPICS)[number];
type Answers = Pick<OnboardingDraftAnswers, "units" | "sex" | "age" | "feet" | "inches" | "cm" | "weight" | "goal" | "activity" | "diet" | "meals">;


export function readHeightCm(d: Pick<Answers, "units" | "feet" | "inches" | "cm">): number | null {
  if (d.units === "metric") return parseNumber(d.cm);
  const ft = parseNumber(d.feet);
  const inch = d.inches.trim() === "" ? 0 : parseNumber(d.inches);
  return ft === null || inch === null || inch >= 12 ? null : inToCm(ft * 12 + inch);
}

export function readWeightKg(text: string, units: UnitSystem): number | null {
  const v = parseNumber(text);
  return v === null ? null : fromDisplayWeight(v, units);
}

export const heightAllowed = (heightCm: number | null): heightCm is number => heightCm !== null && heightCm >= 120 && heightCm <= 230;

const typed = (text: string, what: string) => `${text.trim() === "" ? "Add" : "Check"} your ${what} to continue.`;

/** What still keeps Continue off on this page, in words, or null. `fields` is what the quiz asks for. */
export function missingAnswer(topic: QuizTopic, d: Answers, fields: readonly RequiredQuizField[] = REQUIRED_QUIZ_FIELDS): string | null {
  const cm = readHeightCm(d);
  const heightCm = heightAllowed(cm) ? cm : null;
  switch (topic) {
    case "stats":
      if (fields.includes("sex") && !d.sex) return "Choose Female or Male to continue.";
      if (fields.includes("age") && !quizAgeAllowed(d.age)) return typed(d.age, "age");
      if (fields.includes("heightCm") && heightCm === null) return typed(d.units === "metric" ? d.cm : d.feet, "height");
      if (fields.includes("startWeightKg") && (!quizWeightAllowed(d.weight, d.units) || quizWeightTooLowError(d.weight, d.units, heightCm, true, "current"))) return typed(d.weight, "current weight");
      return null;
    case "goal":
      return quizGoalContinueEnabled({ goal: d.goal, units: d.units, heightOk: heightCm !== null, heightCm }) ? null : typed(d.goal, "goal weight");
    case "activity":
      return d.activity ? null : "Choose how active you are to continue.";
    case "eating":
      if (fields.includes("dietPreference") && !d.diet) return "Choose how you like to eat to continue.";
      if (fields.includes("mealsPerDay") && !d.meals) return "Choose how many meals a day to continue.";
      return null;
    case "food":
      return null;
  }
}

/** The furthest page these answers allow: the first one with something missing, or the last. */
export function furthestQuizStep(d: Answers): number {
  const open = QUIZ_TOPICS.findIndex((topic) => missingAnswer(topic, d) !== null);
  return open === -1 ? QUIZ_TOPICS.length : open + 1;
}

/** Pace only changes a plan for losing weight, so nobody else is asked, and nobody else saves one they can't see. */
export function paceToSave(pace: Pace, startWeightKg: number, goalWeightKg: number): Pace {
  return goalOf({ startWeightKg, goalWeightKg }) === "lose" ? pace : "steady";
}
