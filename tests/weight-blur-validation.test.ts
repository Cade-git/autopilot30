import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { failureText, INVALID_WEIGHT, NO_CONNECTION } from "@/components/ui/Toast";
import { fetchPlan } from "@/lib/api";
import { createDemoState } from "@/lib/demoSeed";
import { quizWeightError, quizWeightTooLowError } from "@/lib/logic/quizFieldErrors";
import { planWeightBlock } from "@/components/settings/settingsView";
import { parseNumber } from "@/lib/units";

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
    // Save plan stays live so a tap always answers, and a bad weight still never saves: it shows the field instead.
    const good = { text: "180", error: null };
    expect(planWeightBlock(good, { text: "160", error: null }, parseNumber)).toBeNull();
    expect(planWeightBlock({ text: "40", error: "That doesn't look right." }, good, parseNumber)).toEqual({ field: "weight", needsMessage: false });
    expect(planWeightBlock(good, { text: "9", error: "Too low." }, parseNumber)).toEqual({ field: "goal", needsMessage: false });
    expect(planWeightBlock({ text: "", error: null }, good, parseNumber)).toEqual({ field: "weight", needsMessage: true });
    expect(planWeightBlock(good, { text: "", error: null }, parseNumber)).toEqual({ field: "goal", needsMessage: true });
    // The stop for a bad weight comes before anything is sent.
    expect(settings).toMatch(/if \(weightBlock\) \{[\s\S]*?return;\s*\}[\s\S]*?app\.updatePlanSettings/);
  });

  it("maps a 400 plan response to a validation message, not the connection copy", async () => {
    expect(failureText("invalid")).toBe(INVALID_WEIGHT);
    expect(failureText("invalid")).not.toBe(NO_CONNECTION);
    expect(failureText("offline")).toBe(NO_CONNECTION);
    const answers = createDemoState("2027-01-07").profile!;
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "bad_request" }, { status: 400 })));
    expect(await fetchPlan(answers)).toBe("invalid");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "try_again" }, { status: 503 })));
    expect(await fetchPlan(answers)).toBe("offline");
    vi.unstubAllGlobals();
  });
});
