import { afterEach, describe, expect, it } from "vitest";
import {
  currentPlanRevealQuizId,
  hasSeenPlanReveal,
  markPlanRevealSeen,
  planRevealSeenKey,
  startNewPlanRevealQuiz,
} from "@/lib/ui/planRevealSeen";

const store = new Map<string, string>();

afterEach(() => store.clear());

function memoryStorage() {
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => { store.set(key, value); },
  };
}

describe("plan reveal seen flag", () => {
  it("keys the flag to a quiz id, not a shared start date", () => {
    const original = globalThis.localStorage;
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: memoryStorage() });
    const first = startNewPlanRevealQuiz();
    markPlanRevealSeen(first);
    expect(planRevealSeenKey(first)).toBe(`easylean:plan-reveal-seen:${first}`);
    expect(hasSeenPlanReveal(first)).toBe(true);
    const second = startNewPlanRevealQuiz();
    expect(second).not.toBe(first);
    expect(hasSeenPlanReveal(second)).toBe(false);
    expect(currentPlanRevealQuizId()).toBe(second);
    markPlanRevealSeen(second);
    expect(hasSeenPlanReveal(second)).toBe(true);
    expect(hasSeenPlanReveal(first)).toBe(true);

    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem: () => { throw new Error("blocked"); },
        setItem: () => { throw new Error("blocked"); },
      },
    });
    expect(hasSeenPlanReveal(first)).toBe(false);
    expect(() => markPlanRevealSeen(first)).not.toThrow();
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: original });
  });
});
