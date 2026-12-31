import { describe, expect, it, vi } from "vitest";
import { claimPrompt, promptTurn } from "@/lib/ui/promptCoordinator";
import { readWeekCard, weekCardDue, writeWeekCard } from "@/lib/ui/weekCard";

describe("the week card", () => {
  it("is due on the chosen weekday only, until it is answered that day", () => {
    expect(weekCardDue("2027-01-03", "Sun", null)).toBe(true); // a Sunday
    expect(weekCardDue("2027-01-04", "Sun", null)).toBe(false);
    expect(weekCardDue("2027-01-04", "Mon", null)).toBe(true);
    expect(weekCardDue("2027-01-03", "Sun", "2027-01-03")).toBe(false);
    expect(weekCardDue("2027-01-10", "Sun", "2027-01-03")).toBe(true);
  });

  it("stays away for the week once their reminder has shown it to them", () => {
    const saved = new Map<string, string>();
    vi.stubGlobal("window", { localStorage: { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v) } });
    writeWeekCard("2027-01-03");
    expect(weekCardDue("2027-01-03", "Sun", readWeekCard())).toBe(false);
    expect(weekCardDue("2027-01-10", "Sun", readWeekCard())).toBe(true);
    vi.unstubAllGlobals();
  });

  it("waits for everything else that would like to ask", () => {
    expect(promptTurn({ week: true }, null, "2027-01-03", null)).toBe("week");
    for (const other of ["install", "review", "reminders"] as const) expect(promptTurn({ week: true, [other]: true }, null, "2027-01-03", null)).toBe(other);
    const box = () => { const data = new Map<string, string>(); return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) }; };
    vi.stubGlobal("window", { localStorage: box(), sessionStorage: box() });
    expect(claimPrompt("week", "2027-01-03", { week: true, review: true })).toBe(false);
    expect(claimPrompt("week", "2027-01-03", { week: true })).toBe(true);
    expect(claimPrompt("reminders", "2027-01-03", { reminders: true })).toBe(false);
    vi.unstubAllGlobals();
  });
});
