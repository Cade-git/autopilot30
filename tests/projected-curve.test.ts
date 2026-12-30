import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(path, "utf8");

describe("projected curve caption", () => {
  it("uses Legal's caption and draws no finish date or day axis", () => {
    const curve = read("components/onboarding/ProjectedCurve.tsx");
    expect(curve).toContain("Illustration of your goal, not a prediction. Results vary.");
    expect(curve).not.toContain("Illustration of your goal, not a prediction.\"");
    expect(curve).not.toMatch(/Day 30|by [A-Z][a-z]+ \d|Today/);
    expect(curve).toContain("text-[12px]");
    expect(curve).not.toContain("Day 30");
  });
});
