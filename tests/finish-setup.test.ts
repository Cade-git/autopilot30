import { describe, expect, it } from "vitest";
import { applyFinishSetup, applyLocalQuiz } from "@/lib/demoPlan";
import { hasCompletedQuiz, hasIncompleteQuizPlan } from "@/lib/onboardingGate";
import { missingRequiredQuizFields } from "@/lib/profile/required";
import { shouldShowFinishSetup } from "@/lib/profile/finishSetup";
import { shouldShowReviewPrompt } from "@/lib/review/prompt";
import { emptyState } from "@/lib/state";
import { isAppState } from "@/lib/storage/validate";
import type { AppState, UserProfile } from "@/lib/types";
import { inToCm, lbToKg } from "@/lib/units";

const TODAY = "2027-01-12";
const ANSWERS = {
  units: "imperial" as const,
  sex: "female" as const,
  age: 30,
  heightCm: inToCm(63),
  startWeightKg: lbToKg(120),
  goalWeightKg: lbToKg(110),
  activityLevel: "sedentary" as const,
  dietPreference: "everything" as const,
  mealsPerDay: 3 as const,
};

function completeState(): AppState {
  const planned = applyLocalQuiz(emptyState(), ANSWERS, TODAY, false, "user-complete", { foodDislikes: ["chicken"] });
  if (typeof planned === "string") throw new Error("unhealthy");
  return {
    ...planned,
    access: "paid",
    logs: {
      [TODAY]: { date: TODAY, stepsDone: true, steps: 7200, weightKg: lbToKg(119.2), waterOz: 48, workout: true },
    },
    workoutLogs: [{ id: "w-1", date: TODAY, mode: "home", title: "Upper & Core", durationSec: 900, completedSets: 12, estKcal: 70 }],
    cycleStartDate: TODAY,
    reviewPromptShownAt: "2027-01-12T15:00:00.000Z",
    reviewPromptDismissCount: 1,
    reviewPromptLastDismissedAt: "2027-01-12T15:00:00.000Z",
  };
}

function incompleteState(): AppState {
  const complete = completeState();
  const profile = {
    ...complete.profile!,
    sex: null,
    age: null,
    activityLevel: null,
  } as unknown as UserProfile;
  return { ...complete, profile };
}

const signedIn = {
  signedIn: true,
  demo: false,
  filming: false,
  pathname: "/today",
  onboarding: false,
};

describe("required quiz fields", () => {
  it("lists missing required answers in one place", () => {
    expect(missingRequiredQuizFields(completeState().profile)).toEqual([]);
    expect(missingRequiredQuizFields(incompleteState().profile)).toEqual(["sex", "age", "activityLevel"]);
    expect(missingRequiredQuizFields({ id: "x" })).toEqual([
      "sex",
      "age",
      "heightCm",
      "startWeightKg",
      "goalWeightKg",
      "activityLevel",
      "dietPreference",
      "mealsPerDay",
    ]);
  });
});

describe("finish-setup gate", () => {
  it("shows for a signed-in saved plan with missing quiz fields", () => {
    const state = incompleteState();
    expect(isAppState(state)).toBe(true);
    expect(hasIncompleteQuizPlan(state)).toBe(true);
    expect(hasCompletedQuiz(state)).toBe(false);
    expect(shouldShowFinishSetup(state, signedIn)).toBe(true);
  });

  it("hides for a complete profile", () => {
    const state = completeState();
    expect(hasCompletedQuiz(state)).toBe(true);
    expect(shouldShowFinishSetup(state, signedIn)).toBe(false);
  });

  it("hides in demo and filming, and while the first quiz is in progress", () => {
    const state = incompleteState();
    expect(shouldShowFinishSetup(state, { ...signedIn, demo: true })).toBe(false);
    expect(shouldShowFinishSetup(state, { ...signedIn, filming: true, pathname: "/film" })).toBe(false);
    expect(shouldShowFinishSetup(state, { ...signedIn, pathname: "/onboarding", onboarding: true })).toBe(false);
    expect(shouldShowFinishSetup(state, { ...signedIn, signedIn: false })).toBe(false);
  });

  it("hides after submit and keeps logged data", () => {
    const before = incompleteState();
    const profile: UserProfile = {
      ...ANSWERS,
      id: before.profile!.id,
      startDate: before.profile!.startDate,
      createdAt: before.profile!.createdAt,
    };
    const after = applyFinishSetup(before, profile, TODAY, { foodDislikes: ["chicken"], foodLikes: ["salmon"] });
    expect(after).not.toBe("unhealthy");
    if (typeof after === "string") return;
    expect(missingRequiredQuizFields(after.profile)).toEqual([]);
    expect(shouldShowFinishSetup(after, signedIn)).toBe(false);
    expect(hasCompletedQuiz(after)).toBe(true);
    expect(after.logs[TODAY]?.weightKg).toBe(before.logs[TODAY]?.weightKg);
    expect(after.logs[TODAY]?.waterOz).toBe(48);
    expect(after.logs[TODAY]?.workout).toBe(true);
    expect(after.workoutLogs).toEqual(before.workoutLogs);
    expect(after.cycleStartDate).toBe(before.cycleStartDate);
    expect(after.reviewPromptShownAt).toBe(before.reviewPromptShownAt);
    expect(after.reviewPromptDismissCount).toBe(1);
    expect(after.foodDislikes).toEqual(["chicken"]);
    expect(after.foodLikes).toEqual(["salmon"]);
    expect(after.plan).toHaveLength(30);
  });

  it("does not show the review prompt on the same open as finish-setup", () => {
    expect(
      shouldShowReviewPrompt(
        {
          reviewPromptShownAt: null,
          reviewPromptDismissCount: 0,
          reviewPromptLastDismissedAt: null,
          reviewSubmittedAt: null,
          appDay: 8,
          signedIn: true,
          pathname: "/today",
          demo: false,
          filming: false,
          onboarding: false,
          workoutActive: false,
          finishSetup: true,
        },
        new Date("2027-01-20T15:00:00.000Z"),
      ),
    ).toBe(false);
  });
});
