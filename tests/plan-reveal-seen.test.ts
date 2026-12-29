import { afterEach, describe, expect, it } from "vitest";
import { hasSeenPlanReveal, markPlanRevealSeen, planRevealSeenKey } from "@/lib/ui/planRevealSeen";

const store = new Map<string, string>();

afterEach(() => store.clear());

describe("plan reveal seen flag", () => {
  it("keys the flag by owner and plan, and survives a blocked store", () => {
    const original = globalThis.localStorage;
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => { store.set(key, value); },
      },
    });
    expect(planRevealSeenKey("anon", "2027-01-01")).toBe("easylean:plan-reveal-seen:anon:2027-01-01");
    expect(hasSeenPlanReveal("anon", "2027-01-01")).toBe(false);
    markPlanRevealSeen("anon", "2027-01-01");
    expect(hasSeenPlanReveal("anon", "2027-01-01")).toBe(true);
    expect(hasSeenPlanReveal("user-2", "2027-01-01")).toBe(false);

    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem: () => { throw new Error("blocked"); },
        setItem: () => { throw new Error("blocked"); },
      },
    });
    expect(hasSeenPlanReveal("anon", "2027-01-01")).toBe(false);
    expect(() => markPlanRevealSeen("anon", "2027-01-01")).not.toThrow();
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: original });
  });
});
