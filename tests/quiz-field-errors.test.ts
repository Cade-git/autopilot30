import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { inToCm } from "@/lib/units";
import {
  quizAgeError,
  quizWeightError,
  quizWeightTooLowError,
  showCommittedError,
} from "@/lib/logic/quizFieldErrors";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
const HEIGHT_5_6 = inToCm(66);

describe("quiz field errors wait until blur or submit", () => {
  it("hides errors while the value is still being typed", () => {
    expect(showCommittedError(false, false)).toBe(false);
    expect(quizAgeError("1", false)).toBeNull();
    expect(quizAgeError("17", false)).toBeNull();
    expect(quizWeightError("1", "imperial", false)).toBeNull();
    expect(quizWeightError("18", "imperial", false)).toBeNull();
    expect(quizWeightTooLowError("80", "imperial", HEIGHT_5_6, false, "current")).toBeNull();
  });

  it("shows committed age, weight, and BMI errors after blur", () => {
    expect(showCommittedError(true, false)).toBe(true);
    expect(quizAgeError("17", true)).toBe("Enter an age of 18 or older.");
    expect(quizAgeError("18", true)).toBeNull();
    expect(quizWeightError("18", "imperial", true)).toBe("That doesn't look right. Check the number and units.");
    expect(quizWeightError("185", "imperial", true)).toBeNull();
    expect(quizWeightTooLowError("80", "imperial", HEIGHT_5_6, true, "current")).toContain("below the healthy range");
    expect(quizWeightTooLowError("185", "imperial", HEIGHT_5_6, true, "current")).toBeNull();
  });

  it("keeps NumberField from scrolling or zooming and defers onboarding errors", () => {
    const field = read("components/onboarding/NumberField.tsx");
    expect(field).toContain("text-base");
    expect(field).toContain("onBlur");
    expect(field).not.toContain("scrollIntoView");
    expect(field).not.toContain("autoFocus");

    const quiz = read("components/onboarding/Onboarding.tsx");
    expect(quiz).toContain("showCommittedError(touched.weight, false) && !weightFocused");
    expect(quiz).toContain("showCommittedError(touched.goal, false) && !goalFocused");
    expect(quiz).not.toContain("d.age.length >= 2");
    expect(quiz).not.toContain("text.length >= (d.units === \"imperial\" ? 3 : 2)");

    const finish = read("components/onboarding/FinishSetup.tsx");
    expect(finish).toContain("!weightFocused");
    expect(finish).toContain("quizWeightTooLowError");

    expect(read("components/today/WeighInCard.tsx")).toContain("Enter your weight");
    expect(read("app/settings/page.tsx")).toContain('label="Current weight"');
    expect(read("app/settings/page.tsx")).toContain('label="Goal weight"');
  });
});
