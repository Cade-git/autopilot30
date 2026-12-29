import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { failureText, INVALID_WEIGHT, NO_CONNECTION } from "@/components/ui/Toast";
import { quizWeightError, quizWeightTooLowError } from "@/lib/logic/quizFieldErrors";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

describe("signed-in weight blur validation", () => {
  it("hides kg errors while typing and shows the quiz copy after blur", () => {
    expect(quizWeightError("18", "metric", false)).toBeNull();
    expect(quizWeightError("1850", "metric", false)).toBeNull();
    expect(quizWeightError("18", "metric", true)).toBe("That doesn't look right. Check the number and units.");
    expect(quizWeightError("1850", "metric", true)).toBe("That doesn't look right. Check the number and units.");
    expect(quizWeightError("70", "metric", true)).toBeNull();
    expect(quizWeightTooLowError("40", "metric", 165, false, "current")).toBeNull();
    expect(quizWeightTooLowError("40", "metric", 165, true, "current")).toContain("below the healthy range");
  });

  it("wires Today and Settings to blur helpers and blocks Save while invalid", () => {
    const weigh = read("components/today/WeighInCard.tsx");
    expect(weigh).toContain("quizWeightError");
    expect(weigh).toContain("quizWeightTooLowError");
    expect(weigh).toContain("setTouched(true)");
    expect(weigh).toContain("disabled={!canSave}");
    expect(weigh).not.toContain("Enter your weight in");

    const settings = read("app/settings/page.tsx");
    expect(settings).toContain("quizWeightError");
    expect(settings).toContain("quizWeightTooLowError");
    expect(settings).toContain("disabled={busy || !planWeightsOk}");
    expect(settings).toContain("if (!planWeightsOk) return;");
  });

  it("maps a 400 plan response to a validation message, not the connection copy", () => {
    expect(failureText("invalid")).toBe(INVALID_WEIGHT);
    expect(failureText("invalid")).not.toBe(NO_CONNECTION);
    expect(failureText("offline")).toBe(NO_CONNECTION);
    const planFetch = read("lib/api.ts").slice(read("lib/api.ts").indexOf("export async function fetchPlan"));
    expect(planFetch).toContain('if (res.status === 400) return "invalid"');
    expect(planFetch).toContain('return res.ok ? await res.json() : "offline"');
  });
});
