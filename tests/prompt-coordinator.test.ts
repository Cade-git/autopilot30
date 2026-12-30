import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { claimPrompt, INSTALL_DAY_KEY, PROMPT_SESSION_KEY, PROMPT_SLOT_KEY, promptTurn, takePromptSlot } from "@/lib/ui/promptCoordinator";

const area = () => {
  const data = new Map<string, string>();
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value), clear: () => data.clear() };
};
let localStorage = area(), sessionStorage = area();
const newSession = () => { sessionStorage.clear(); };
beforeEach(() => { localStorage = area(); sessionStorage = area(); vi.stubGlobal("window", { localStorage, sessionStorage }); });
afterEach(() => vi.unstubAllGlobals());

describe("one prompt at a time", () => {
  it("gives the slot to the first, for the session and the day", () => {
    expect(claimPrompt("reminders", "2027-01-01", { reminders: true })).toBe(true);
    expect(claimPrompt("reminders", "2027-01-01", { reminders: true })).toBe(true); // drawn again
    expect(claimPrompt("review", "2027-01-01", { review: true })).toBe(false);
    expect(claimPrompt("review", "2027-01-02", { review: true })).toBe(false); // still the same session
    newSession();
    expect(claimPrompt("review", "2027-01-01", { review: true })).toBe(false); // still the same day
    expect(claimPrompt("review", "2027-01-02", { review: true })).toBe(true);
    expect(JSON.parse(localStorage.getItem(PROMPT_SLOT_KEY)!)).toEqual({ kind: "review", localDate: "2027-01-02", sessionId: sessionStorage.getItem(PROMPT_SESSION_KEY) });
  });
  it("lets the Home Screen card go first on its first day and a due review after that", () => {
    const due = { install: true, review: true };
    expect(claimPrompt("review", "2027-01-03", due)).toBe(false);
    expect(localStorage.getItem(PROMPT_SLOT_KEY)).toBeNull(); // waiting took nothing
    expect(claimPrompt("install", "2027-01-03", due)).toBe(true);
    newSession();
    expect(claimPrompt("install", "2027-01-04", due)).toBe(false);
    expect(claimPrompt("review", "2027-01-04", due)).toBe(true);
    expect(localStorage.getItem(INSTALL_DAY_KEY)).toBe("2027-01-03");
  });
  it("lets the reminders and the Home Screen card take turns, so neither waits forever", () => {
    const due = { install: true, reminders: true };
    expect(promptTurn(due, "2027-01-03", "2027-01-04", "install")).toBe("reminders");
    expect(promptTurn(due, "2027-01-03", "2027-01-05", "reminders")).toBe("install");
    expect(promptTurn({ ...due, review: true }, "2027-01-03", "2027-01-05", "reminders")).toBe("review");
    expect(promptTurn({}, null, "2027-01-05", null)).toBeNull();
  });
  it("lets the one-time welcome go before everything", () => {
    const due = { welcome: true, install: true, review: true, reminders: true };
    expect(claimPrompt("reminders", "2027-01-04", due)).toBe(false);
    expect(claimPrompt("review", "2027-01-04", due)).toBe(false);
    expect(claimPrompt("welcome", "2027-01-04", { welcome: true })).toBe(true);
    newSession();
    expect(claimPrompt("reminders", "2027-01-04", { reminders: true })).toBe(false);
    expect(claimPrompt("reminders", "2027-01-05", { reminders: true })).toBe(true);
    // On a day that is taken already, the welcome waits.
    newSession();
    expect(claimPrompt("welcome", "2027-01-05", { welcome: true })).toBe(false);
  });
  it("counts something they opened themself", () => {
    takePromptSlot("install", "2027-01-04");
    expect(claimPrompt("review", "2027-01-04", { review: true })).toBe(false);
  });
  it("holds without storage", () => {
    vi.stubGlobal("window", { get localStorage() { throw new Error("blocked"); }, get sessionStorage() { throw new Error("blocked"); } });
    expect(claimPrompt("review", "2027-01-01", { review: true })).toBe(true);
    expect(claimPrompt("reminders", "2027-01-01", { reminders: true })).toBe(false);
  });
  it("is asked by everything that prompts, before anything is drawn or counted", () => {
    const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
    expect(read("components/today/NextStepCard.tsx")).toContain("claimPrompt(");
    expect(read("components/today/NextStepCard.tsx")).toContain("const waiting = !app.checked"); // or a due review never gets its turn
    expect(read("components/pwa/InstallProvider.tsx")).toContain("takePromptSlot(");
    const host = read("components/review/ReviewPromptHost.tsx");
    expect(host.indexOf("claimPrompt(")).toBeLessThan(host.indexOf("markShown();"));
  });
});
