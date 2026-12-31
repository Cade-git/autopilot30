import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { googleProblemPath } from "@/app/api/auth/oauth";
import sitemap from "@/app/sitemap";
import { LegalChrome } from "@/components/legal/LegalChrome";
import { QuizSkeleton, QuizStep } from "@/components/onboarding/QuizStep";
import { SignedInProvider } from "@/components/site/SignedIn";
import { STORAGE_KEY } from "@/lib/config";
import { furthestQuizStep, missingAnswer, paceToSave, QUIZ_TOPICS } from "@/lib/logic/quizSteps";
import { draftIsSignedOut, ONBOARDING_DRAFT_KEY, ONBOARDING_STEP_COUNT, quizMayOpenEarly, saveOnboardingDraft, type OnboardingDraftAnswers } from "@/lib/onboardingDraft";
import { hasSessionCookie } from "@/lib/server/supabase";
import { goBackOnSite } from "@/lib/ui/goBackOnSite";
import { leaveQuizHistory, leavingQuiz, openQuizAt, pushQuizStep, quizEntryStep } from "@/lib/ui/quizHistory";
import { lbToKg } from "@/lib/units";

vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ push() {}, replace() {} }) }));

const read = (file: string) => readFileSync(path.resolve(import.meta.dirname, "..", file), "utf8");
const EMPTY: OnboardingDraftAnswers = {
  units: "imperial", sex: null, age: "", feet: "", inches: "", cm: "", weight: "", goal: "",
  activity: null, diet: null, meals: null, pace: "steady", foodDislikes: [], foodLikes: [],
};
const FULL: OnboardingDraftAnswers = { ...EMPTY, sex: "female", age: "45", feet: "5", inches: "5", weight: "180", goal: "160", activity: "light", diet: "everything", meals: 3 };

function memoryStorage(data: Record<string, string> = {}) {
  return { data, getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => void (data[k] = v), removeItem: (k: string) => void delete data[k] };
}

/** A browser tab: the landing page, then the page that opened. */
function tab() {
  const entries: { state: unknown }[] = [{ state: null }, { state: { __NA: true } }];
  const listeners = new Set<() => void>();
  let at = 1;
  const win = {
    history: {
      get state() { return entries[at].state; },
      pushState: (state: unknown) => { entries.splice(at + 1, Infinity, { state }); at += 1; },
      replaceState: (state: unknown) => { entries[at] = { state }; },
      go: (by: number) => setTimeout(() => { if (entries[at + by]) { at += by; for (const listener of [...listeners]) listener(); } }, 0),
    },
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
    setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms),
    clearTimeout: (id: number) => clearTimeout(id),
  };
  return { win: win as unknown as Window, at: () => at, length: () => entries.length };
}

describe("quiz pages", () => {
  it("has as many pages as the saved draft allows", () => {
    expect(QUIZ_TOPICS.length).toBe(ONBOARDING_STEP_COUNT);
  });

  it("names the first thing that is missing", () => {
    expect(missingAnswer("stats", EMPTY)).toBe("Choose Female or Male to continue.");
    expect(missingAnswer("stats", { ...FULL, age: "" })).toBe("Add your age to continue.");
    expect(missingAnswer("stats", { ...FULL, age: "17" })).toBe("Check your age to continue.");
    expect(missingAnswer("stats", { ...FULL, inches: "14" })).toBe("Check your height to continue.");
    expect(missingAnswer("stats", { ...FULL, weight: "80" })).toBe("Check your current weight to continue.");
    expect(missingAnswer("goal", { ...FULL, goal: "" })).toBe("Add your goal weight to continue.");
    expect(missingAnswer("eating", { ...FULL, meals: null })).toBe("Choose how many meals a day to continue.");
    expect(missingAnswer("eating", { ...FULL, diet: null, meals: null }, ["mealsPerDay"])).toBe("Choose how many meals a day to continue.");
    for (const topic of QUIZ_TOPICS) expect(missingAnswer(topic, FULL), topic).toBeNull();
  });

  it("never lets Forward past a cleared answer", () => {
    expect(furthestQuizStep(EMPTY)).toBe(1);
    expect(furthestQuizStep({ ...FULL, activity: null })).toBe(3);
    expect(furthestQuizStep(FULL)).toBe(5);
  });

  it("saves a pace only for losing weight", () => {
    expect(paceToSave("faster", lbToKg(180), lbToKg(160))).toBe("faster");
    expect(paceToSave("faster", lbToKg(150), lbToKg(165))).toBe("steady");
    expect(paceToSave("gentle", lbToKg(150), lbToKg(149))).toBe("steady");
  });

  it("shows the hint beside a Continue that is off, inside a main landmark", () => {
    const html = (valid: boolean) => renderToStaticMarkup(createElement(QuizStep, { step: 1, total: 5, title: "Tell us your stats", valid, hint: valid ? null : "Add your age to continue.", onBack() {}, onContinue() {} } as unknown as ComponentProps<typeof QuizStep>));
    // One main landmark, whatever it is styled with, and the form inside it.
    expect(html(false).split("<main").length - 1).toBe(1);
    expect(html(false)).toMatch(/<main[^>]*><form/);
    expect(html(false)).toMatch(/<p id="([^"]+)"[^>]*>Add your age to continue\.<\/p><button[^>]*aria-describedby="\1"/);
    expect(html(true)).not.toContain("aria-describedby");
  });
});

describe("quiz in the browser history", () => {
  it("adds one entry a page and leaves none behind", async () => {
    const { win, at, length } = tab();
    expect(openQuizAt(1, 1, win)).toBe(1);
    for (let step = 2; step <= 5; step++) pushQuizStep(step, win);
    expect([at(), length(), quizEntryStep(win)]).toEqual([5, 6, 5]);
    const both = Promise.all([leaveQuizHistory(win), leaveQuizHistory(win)]);
    expect(leavingQuiz()).toBe(true);
    await both;
    // Back on the quiz's first entry, which the plan then replaces. One more Back is the landing page.
    expect([at(), quizEntryStep(win), leavingQuiz()]).toEqual([1, 1, false]);
    await leaveQuizHistory(win);
    expect(at()).toBe(1);
  });

  it("gives a reopened draft the pages before it, and keeps the page on reload", () => {
    const { win, at } = tab();
    expect(openQuizAt(4, 5, win)).toBe(4);
    expect([at(), quizEntryStep(win)]).toEqual([4, 4]);
    expect(openQuizAt(1, 5, win)).toBe(4);
    expect(at()).toBe(4);
  });

  it("steps back when the answers for this page are gone", async () => {
    const { win, at } = tab();
    openQuizAt(4, 5, win);
    expect(openQuizAt(1, 1, win)).toBe(1);
    await new Promise((done) => setTimeout(done, 5));
    expect([at(), quizEntryStep(win)]).toEqual([1, 1]);
  });
});

describe("quiz before the meals are here", () => {
  it("opens early only on a device with nothing saved on it", () => {
    expect(quizMayOpenEarly(memoryStorage())).toBe(true);
    const typed = memoryStorage();
    saveOnboardingDraft({ owner: null, step: 2, answers: FULL }, typed);
    expect(quizMayOpenEarly(typed)).toBe(true);
    const account = memoryStorage();
    saveOnboardingDraft({ owner: "user-a", step: 2, answers: FULL }, account);
    expect(quizMayOpenEarly(account)).toBe(false);
    // Asking never deletes somebody's draft.
    expect(account.data[ONBOARDING_DRAFT_KEY]).toBeTruthy();
    expect(quizMayOpenEarly(memoryStorage({ [STORAGE_KEY]: JSON.stringify({ sync: null }) }))).toBe(false);
    expect(draftIsSignedOut(memoryStorage({ [STORAGE_KEY]: JSON.stringify({ sync: { user: "user-a" } }) }))).toBe(false);
  });

  it("keeps the store waiting for the meals and makes only the last page wait with it", () => {
    expect(read("lib/store.tsx")).toContain("if (unused || (!libraryReady && !openedHere.current)) return;");
    const quiz = read("components/onboarding/Onboarding.tsx");
    // While the meals download, a device with nothing saved gets the questions; anyone else gets the quiz's own loading shape.
    expect(quizMayOpenEarly(memoryStorage())).toBe(true);
    expect(renderToStaticMarkup(createElement(QuizSkeleton))).toContain('role="status"');
    expect(quiz.indexOf("if (!canBuild) return setWaiting(true);")).toBeGreaterThan(-1);
    expect(quiz.indexOf("if (!canBuild) return setWaiting(true);")).toBeLessThan(quiz.indexOf("await completeQuiz("));
  });
});

describe("signed in or not", () => {
  it("knows the sign-in cookie from the other cookies that share its name", () => {
    expect(hasSessionCookie(["__Host-easylean"])).toBe(true);
    expect(hasSessionCookie(["other", "__Host-easylean.0", "__Host-easylean.1"])).toBe(true);
    expect(hasSessionCookie(["__Host-easylean_next", "__Host-easylean-code-verifier"])).toBe(false);
  });

  it("offers no Log in on the legal pages to somebody signed in", () => {
    const html = (value: boolean) => renderToStaticMarkup(createElement(SignedInProvider, { value } as ComponentProps<typeof SignedInProvider>, createElement(LegalChrome, null, "text")));
    expect(html(true)).not.toMatch(/Log in|Get Started/);
    expect(html(false)).toMatch(/Log in.*Get Started/);
  });

  it("goes back to the page of this site they came from, past jumps on the same page", () => {
    const went: string[] = [];
    const at = (paths: string[]) => {
      const entries = paths.map((p, index) => ({ key: p, index, url: `https://easylean.app${p}` }));
      return { location: { pathname: "/terms" }, navigation: { currentEntry: entries.at(-1), entries: () => entries, traverseTo: (key: string) => went.push(key) } } as unknown as Window;
    };
    expect(goBackOnSite(at(["/today", "/settings", "/terms", "/terms#who"]))).toBe(true);
    expect(went).toEqual(["/settings"]);
    expect(goBackOnSite(at(["/terms", "/terms#who"]))).toBe(false);
    // Older browsers: how the page was opened says it.
    const older = (opened: string, referrer: string) => {
      const back = vi.fn();
      const win = { location: { pathname: "/terms", origin: "https://easylean.app" }, document: { referrer }, history: { back }, performance: { getEntriesByType: () => [{ name: opened }] } } as unknown as Window;
      return [goBackOnSite(win), back.mock.calls.length];
    };
    expect(older("https://easylean.app/today", "")).toEqual([true, 1]);
    expect(older("https://easylean.app/terms", "https://easylean.app/")).toEqual([true, 1]);
    expect(older("https://easylean.app/terms", "https://www.google.com/")).toEqual([false, 0]);
  });

  it("returns a cancelled Google sign-up to sign-up, with next kept", () => {
    expect(googleProblemPath(true, "/today")).toBe("/login?mode=signup&problem=google&next=%2Ftoday");
    expect(googleProblemPath(false, null)).toBe("/login?problem=google");
  });
});

describe("shared links and search", () => {
  it("lists the public pages only", () => {
    expect(sitemap().map((entry) => new URL(entry.url).pathname)).toEqual(["/", "/privacy", "/terms", "/refunds", "/consumer-health-data", "/support"]);
    for (const page of ["privacy", "terms", "refunds", "consumer-health-data", "support"]) expect(read(`app/${page}/page.tsx`)).toContain(`canonical: "/${page}"`);
  });

  it("has a 1200 by 630 picture under 300 KB that other sites may show", () => {
    const png = readFileSync(path.resolve(import.meta.dirname, "../app/opengraph-image.png"));
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
    expect(png.length).toBeLessThan(300_000);
    expect(read("app/opengraph-image.alt.txt")).toContain("Skip the food tracking. Your meals are planned.");
    expect(read("app/layout.tsx")).toContain('card: "summary_large_image"');
    expect(read("next.config.ts")).toContain('source: "/opengraph-image.png"');
    // A page with its own openGraph would lose the picture.
    expect(read("app/page.tsx")).not.toContain("openGraph");
  });
});
