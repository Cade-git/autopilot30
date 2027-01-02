import { describe, expect, it } from "vitest";
import { applyLocalQuiz } from "@/lib/demoPlan";
import { createDemoState, createFilmingState } from "@/lib/demoSeed";
import { mergeQuizOnSignIn } from "@/lib/quizMerge";
import { emptyState } from "@/lib/state";
import { inToCm, lbToKg } from "@/lib/units";

const TODAY = "2027-01-12";
const ANSWERS = {
  units: "imperial" as const,
  sex: "female" as const,
  age: 35,
  heightCm: inToCm(65),
  startWeightKg: lbToKg(180),
  goalWeightKg: lbToKg(155),
  activityLevel: "light" as const,
  dietPreference: "everything" as const,
  mealsPerDay: 3 as const,
};
const OTHER = { ...ANSWERS, age: 41, startWeightKg: lbToKg(190), goalWeightKg: lbToKg(160) };

function quiz(answers = ANSWERS, prefs = { foodLikes: ["chicken"], foodDislikes: ["fish_seafood"] }) {
  const planned = applyLocalQuiz(emptyState(), answers, TODAY, false, undefined, prefs);
  if (typeof planned === "string") throw new Error("quiz");
  return planned;
}

describe("quiz answers survive sign-in", () => {
  it("keeps a completed local quiz when the new account is empty", () => {
    const local = quiz();
    const merged = mergeQuizOnSignIn(local, emptyState());
    expect(merged.profile?.age).toBe(35);
    expect(merged.foodLikes).toEqual(["chicken"]);
    expect(merged.plan).toHaveLength(30);
  });

  it("does not overwrite a complete account plan with an empty local copy", () => {
    const remote = quiz(OTHER, { foodLikes: ["tofu"], foodDislikes: ["mushrooms"] });
    const merged = mergeQuizOnSignIn(emptyState(), remote);
    expect(merged.profile?.age).toBe(41);
    expect(merged.foodLikes).toEqual(["tofu"]);
    expect(merged.plan).toHaveLength(30);
  });

  it("lets the account win when both sides already have a complete plan", () => {
    const local = quiz();
    const remote = quiz(OTHER, { foodLikes: ["tofu"], foodDislikes: ["mushrooms"] });
    const merged = mergeQuizOnSignIn(local, remote);
    expect(merged.profile?.age).toBe(41);
    expect(merged.profile?.startWeightKg).toBe(lbToKg(190));
    expect(merged.foodLikes).toEqual(["chicken"]);
    expect(merged.foodDislikes).toEqual(["fish_seafood"]);
  });

  it("keeps unsynced local food prefs when the account plan is already complete", () => {
    const local = quiz(ANSWERS, { foodLikes: ["Salmon", "Pasta"], foodDislikes: ["Mushrooms"] });
    const remote = quiz(OTHER, { foodLikes: [], foodDislikes: [] });
    const merged = mergeQuizOnSignIn(local, remote);
    expect(merged.profile?.age).toBe(41);
    expect(merged.foodLikes).toEqual(["Salmon", "Pasta"]);
    expect(merged.foodDislikes).toEqual(["Mushrooms"]);
  });

  it("never treats demo or filming placeholders as the account quiz", () => {
    const remote = quiz();
    expect(mergeQuizOnSignIn(createDemoState(TODAY), remote).profile?.age).toBe(35);
    expect(mergeQuizOnSignIn(createFilmingState(TODAY), emptyState()).profile).toBeNull();
    expect(mergeQuizOnSignIn(createFilmingState(TODAY), remote).profile?.id).not.toBe("filming");
  });
});
