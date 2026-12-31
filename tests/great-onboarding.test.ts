import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/onboarding/plan", useRouter: () => ({ push() {}, replace() {} }), useSearchParams: () => new URLSearchParams() }));
// With reduced motion the reveal skips its building ring, which is how a server render reaches the plan itself.
vi.mock("@/components/ui/motion", async (original) => ({ ...(await original<typeof import("@/components/ui/motion")>()), useReducedMotion: () => true, usePrefersReducedMotion: () => true }));
vi.mock("@/lib/store", async (original) => ({ ...(await original<typeof import("@/lib/store")>()), useApp: () => ({ commitOnboarding: async () => "ok" }) }));

import { AgreeForm } from "@/components/account/AgreeForm";
import { AUTH_CARD, AUTH_MAIN, AUTH_SWAP_H, Problem, startMode } from "@/components/account/authFrame";
import { NEW_LINK_PATH, NewPasswordForm, ResetLinkGone } from "@/components/account/NewPasswordForm";
import { MIN_PASSWORD, SignInForm, signUpProblem } from "@/components/account/SignInForm";
import { TextField } from "@/components/account/TextField";
import { FoodPrefEditor } from "@/components/food/FoodPrefEditor";
import { EATING_STYLE_ICON } from "@/components/onboarding/eatingStyleIcons";
import { CountUp } from "@/components/onboarding/CountUp";
import { asksInUnits } from "@/components/onboarding/FinishSetup";
import { FirstWeek } from "@/components/onboarding/FirstWeek";
import { NumberField } from "@/components/onboarding/NumberField";
import { OptionCard } from "@/components/onboarding/OptionCard";
import { BUILD_LINE_MS, BUILD_LINES, BUILD_MS, buildTimeLeft, PlanBuilding, PlanBuildingShell } from "@/components/onboarding/PlanBuilding";
import { PlanReveal } from "@/components/onboarding/PlanReveal";
import { chartNaming, ProjectedCurve } from "@/components/onboarding/ProjectedCurve";
import { FILL_LIST, foodsStartOpen, footRoomOf, PANE_FOOT_ROOM, QUIZ_FOOT_ROOM, scrollToShow } from "@/components/onboarding/quizLayout";
import { QuizSkeleton, QuizStep } from "@/components/onboarding/QuizStep";
import { ReminderPicks } from "@/components/onboarding/ReminderPicks";
import { switchedText } from "@/components/onboarding/unitSwitch";
import { CLICKWRAP_AGREEMENT } from "@/lib/clickwrap";
import { ELIGIBILITY_NOTE } from "@/lib/config";
import { createDemoState } from "@/lib/demoSeed";
import { EATING_STYLES } from "@/lib/eatingStyle";
import { CURVE_CAPTION } from "@/lib/ui/planCurve";

const html = (node: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(node);
/** What a person reads: tags out, entities back. */
const words = (markup: string) => markup.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");
const count = (markup: string, part: string | RegExp) => markup.split(part).length - 1;
const quizStep = (props: Partial<ComponentProps<typeof QuizStep>>) =>
  html(createElement(QuizStep, { step: 1, total: 5, title: "Tell us your stats", valid: false, onContinue: () => {}, children: null, ...props } as ComponentProps<typeof QuizStep>));

describe("the building screen", () => {
  it("lasts 1.4 seconds, the owner's number, and gives each of its three lines an equal share", () => {
    expect(BUILD_MS).toBe(1400);
    expect(BUILD_LINES).toHaveLength(3);
    expect(BUILD_LINE_MS * BUILD_LINES.length).toBeLessThanOrEqual(BUILD_MS);
    expect(BUILD_LINE_MS).toBeGreaterThanOrEqual(450);
  });

  it("counts its 1.4 seconds from the tap, and never holds the plan back longer than that", () => {
    // No tap known (the page was opened cold): the whole ring.
    expect(buildTimeLeft(5000, null)).toBe(BUILD_MS);
    // The saving took 0.3 s before the ring could show: the ring gets what is left, so tap to plan is still 1.4 s.
    expect(buildTimeLeft(1300, 1000)).toBe(BUILD_MS - 300);
    // The saving took longer than the ring's whole time: no wait is added on top.
    expect(buildTimeLeft(1000 + BUILD_MS, 1000)).toBe(0);
    expect(buildTimeLeft(9000, 1000)).toBe(0);
    // A clock that reads oddly can never stretch it.
    expect(buildTimeLeft(900, 1000)).toBe(BUILD_MS);
  });

  it("reads each line out, and keeps Skip as its own button", () => {
    const building = html(createElement(PlanBuilding, { onDone: () => {} }));
    expect(building).toMatch(/<p role="status" aria-live="polite"[^>]*>Reading your stats<\/p>/);
    expect(building).toMatch(/<button[^>]*aria-label="Skip plan building"[^>]*><\/button>/);
    // The line people see is not read twice.
    expect(building).toMatch(/<p[^>]*aria-hidden="true"[^>]*>Reading your stats<\/p>/);
  });

  it("has a still version the quiz shows first: the same ring, nothing filling, nothing to press", () => {
    const shell = html(createElement(PlanBuildingShell));
    const building = html(createElement(PlanBuilding, { onDone: () => {} }));
    expect(shell).not.toContain("plan-build-ring");
    expect(shell).not.toContain("<button");
    expect(building).toContain("plan-build-ring");
    // Same frame and same ring track, so the swap from one to the other moves nothing.
    const frame = (markup: string) => markup.slice(0, markup.indexOf("<svg"));
    expect(frame(shell)).toBe(frame(building));
  });
});

describe("the quiz frame", () => {
  it("sends its form by POST, so a tap before the app is ready cannot put answers in the address", () => {
    expect(quizStep({})).toMatch(/<form[^>]*method="post"/);
  });

  it("shows Back only when there is somewhere to go back to, and keeps its room when there is not", () => {
    const withBack = quizStep({ onBack: () => {} });
    const without = quizStep({});
    expect(withBack).toContain('aria-label="Back"');
    expect(without).not.toContain('aria-label="Back"');
    // The mark stays centred: something of the same size sits where Back was.
    expect(without).toMatch(/<span class="[^"]*size-11[^"]*" aria-hidden="true"><\/span>/);
  });

  it("says what is missing, and points Continue at it", () => {
    const missing = quizStep({ hint: "Add your age to continue." });
    const id = /<p id="([^"]+)" aria-live="polite"/.exec(missing)?.[1];
    expect(id).toBeTruthy();
    expect(missing).toContain(`aria-describedby="${id}"`);
    expect(missing).toMatch(/<button[^>]*type="submit"[^>]*disabled=""/);
    const ready = quizStep({ valid: true });
    expect(ready).not.toContain("aria-describedby");
    expect(ready).not.toMatch(/<button[^>]*type="submit"[^>]*disabled=""/);
  });

  it("shows a save that failed where the hint goes, as an alert with a mark, and points the button at it", () => {
    const failed = quizStep({ valid: true, problem: "That needs a connection. Check yours and try again." });
    const alert = /<p id="([^"]+)" role="alert"[^>]*>(.*?)<\/p>/.exec(failed);
    expect(alert).toBeTruthy();
    expect(words(alert![2])).toContain("That needs a connection. Check yours and try again.");
    // Not colour alone: a mark comes with the words, and a screen reader skips the mark.
    expect(alert![2]).toMatch(/<svg[^>]*aria-hidden="true"/);
    expect(failed).toContain(`aria-describedby="${alert![1]}"`);
    // The button stays usable, so the save can be tried again.
    expect(failed).not.toMatch(/<button[^>]*type="submit"[^>]*disabled=""/);
    expect(quizStep({ valid: true })).not.toContain('role="alert"');
  });

  it("keeps the mark in the middle: the sides around it are equal, in the quiz and while it loads", () => {
    for (const markup of [quizStep({ onBack: () => {} }), quizStep({}), html(createElement(QuizSkeleton))]) expect(markup).toContain("grid-cols-[1fr_auto_1fr]");
  });

  it("lets a list that scrolls by itself run on under the button strip, and its last row clear it", () => {
    const px = (text: string, find: RegExp) => Number(find.exec(text)?.[1] ?? NaN);
    const foot = (markup: string) => /<div class="([^"]*)" data-quiz-foot=""/.exec(markup)?.[1] ?? "";
    const over = px(foot(quizStep({ fill: true, valid: true })), /:!-mt-\[(\d+)px\]/);
    const fade = px(foot(quizStep({ fill: true, valid: true })), /surface\)\)_calc\(100%-(4\d)px\)/);
    // The list goes further under the strip than the fade is tall, so the fade is over rows, not over an empty gap.
    expect(over).toBeGreaterThan(fade);
    // The room under the last row (Tailwind steps of 4px) is more than what the strip covers.
    expect(px(FILL_LIST, /:pb-(\d+)/) * 4).toBeGreaterThan(over);
    // With a message in the strip, it is solid behind the words. Steps that do not scroll a list keep the usual strip.
    expect(foot(quizStep({ fill: true, valid: true, problem: "Try again." }))).not.toContain(`calc(100%-${fade}px)`);
    expect(foot(quizStep({ valid: true }))).not.toContain("!-mt-");
  });

  it("keeps Back and the progress bar together above the title", () => {
    const step = quizStep({ onBack: () => {}, step: 3 });
    const back = step.indexOf('aria-label="Back"');
    const bar = step.indexOf('role="progressbar"');
    expect(back).toBeGreaterThan(-1);
    expect(bar).toBeGreaterThan(back);
    expect(step.indexOf("<h1")).toBeGreaterThan(bar);
  });

  it("loads into the same frame it will have a moment later", () => {
    const skeleton = html(createElement(QuizSkeleton));
    expect(skeleton).toContain('role="status"');
    expect(skeleton).toContain('aria-label="Loading"');
    const frameOf = (markup: string, tag: string) => new RegExp(`<${tag}[^>]*class="(group [^"]*)"`).exec(markup)?.[1];
    expect(frameOf(skeleton, "div")).toBeTruthy();
    expect(frameOf(skeleton, "div")).toBe(frameOf(quizStep({}), "form"));
  });
});

describe("quiz answers", () => {
  it("keeps the picture out of what a screen reader says for an eating style", () => {
    const style = EATING_STYLES[0];
    const card = html(createElement(OptionCard, { label: style.label, icon: EATING_STYLE_ICON[style.id], description: style.hint, selected: false, onSelect: () => {} }));
    expect(card).toContain('role="radio"');
    // The picture is a drawn icon, hidden from a screen reader; no emoji is shown; the name is read alone.
    expect(card).toMatch(/<svg[^>]*aria-hidden="true"/);
    expect(card).not.toContain(style.emoji);
    expect(words(card).trim()).toBe(`${style.label} ${style.hint}`);
    // Every style has an icon, and no style is ever called vegan.
    for (const each of EATING_STYLES) {
      expect(EATING_STYLE_ICON[each.id]).toBeTruthy();
      expect(`${each.label} ${each.hint}`).not.toMatch(/vegan/i);
    }
  });

  it("holds the room for an answer's check mark, so picking one moves nothing", () => {
    const card = (selected: boolean) => html(createElement(OptionCard, { label: "Lightly active", description: "Mostly sitting, some walking", selected, onSelect: () => {} }));
    const slot = (markup: string) => /<span class="([^"]*size-\[22px\][^"]*)"/.exec(markup)?.[1];
    expect(slot(card(false))).toBeTruthy();
    expect(slot(card(false))).toBe(slot(card(true)));
    // The mark itself only shows on the picked answer, and the answer says so without it.
    expect(count(card(false), "<svg")).toBe(0);
    expect(count(card(true), "<svg")).toBe(1);
    expect(card(true)).toContain('aria-checked="true"');
    expect(card(false)).toContain('aria-checked="false"');
  });

  it("gives back the exact weight after a look at the other units", () => {
    const toKg = (text: string) => (Number(text) * 0.45359237).toFixed(1);
    const toLb = (text: string) => (Number(text) / 0.45359237).toFixed(1);
    const there = switchedText("205", undefined, toKg);
    expect(there.text).toBe("93.0");
    // Straight back: what was typed, not 205.0 or 204.9.
    expect(switchedText(there.text, there.memory, toLb).text).toBe("205");
    // Changed while in kilograms: a real conversion of the new number.
    expect(switchedText("90", there.memory, toLb).text).toBe("198.4");
    // An empty box stays empty both ways.
    expect(switchedText("", undefined, (text) => text).text).toBe("");
  });

  it("can read a unit with its label, for the two height boxes", () => {
    const feet = html(createElement(NumberField, { label: "Height", unit: "ft", unitInName: true, value: "", onChange: () => {} }));
    const named = /aria-labelledby="([^" ]+) ([^" ]+)"/.exec(feet);
    expect(named).toBeTruthy();
    expect(feet).toContain(`<label id="${named![1]}"`);
    expect(feet).toMatch(new RegExp(`<span id="${named![2]}"[^>]*>ft</span>`));
    const plain = html(createElement(NumberField, { label: "Age", unit: "years", value: "", onChange: () => {} }));
    expect(plain).not.toContain("aria-labelledby");
  });

  it("keeps a field's message tied to the field when the row shows it on a line of its own", () => {
    const age = html(createElement(NumberField, { label: "Age", unit: "years", value: "16", onChange: () => {}, error: "Enter an age of 18 or older.", rowError: true }));
    const id = /aria-describedby="([^"]+)"/.exec(age)?.[1];
    expect(id).toBeTruthy();
    const message = new RegExp(`<p id="${id}"[^>]*>(.*?)</p>`).exec(age)?.[1] ?? "";
    expect(words(message).trim()).toBe("Enter an age of 18 or older.");
    // Not colour alone: a mark comes with the words, and a screen reader skips it.
    expect(message).toMatch(/<svg[^>]*aria-hidden="true"/);
    expect(age).toContain('aria-invalid="true"');
  });

  it("asks for units on finish setup only when a height or weight is asked for", () => {
    expect(asksInUnits(["age"])).toBe(false);
    expect(asksInUnits(["sex", "age"])).toBe(false);
    expect(asksInUnits(["heightCm"])).toBe(true);
    expect(asksInUnits(["age", "startWeightKg"])).toBe(true);
  });

  it("moves the card's own pane the same careful way where the card holds one height", () => {
    // A block 60px past the pane's bottom edge: the pane moves just far enough to clear the fade over that edge.
    expect(scrollToShow(300, 460, 400, PANE_FOOT_ROOM)).toBe(460 - (400 - PANE_FOOT_ROOM));
    expect(scrollToShow(100, 300, 400, PANE_FOOT_ROOM)).toBe(0);
  });

  it("moves the page only as far as a new block needs to clear the button", () => {
    // Already showing: nothing moves.
    expect(scrollToShow(300, 386, 844)).toBe(0);
    // Hidden behind the button on a small phone: just enough to show it.
    expect(scrollToShow(576, 662, 667)).toBe(662 - (667 - QUIZ_FOOT_ROOM));
    // Never so far that the block's own top leaves the screen.
    expect(scrollToShow(40, 900, 568)).toBe(24);
    expect(scrollToShow(10, 900, 568)).toBe(0);
  });

  it("measures the button strip when it can, and falls back to the usual room when it cannot", () => {
    expect(footRoomOf(116)).toBe(128);
    expect(footRoomOf(0)).toBe(QUIZ_FOOT_ROOM);
    expect(footRoomOf(null)).toBe(QUIZ_FOOT_ROOM);
    expect(footRoomOf(undefined)).toBe(QUIZ_FOOT_ROOM);
    // A taller strip (a hint line above Continue) asks for more of the page to move.
    expect(scrollToShow(480, 620, 667, footRoomOf(128))).toBeGreaterThan(scrollToShow(480, 620, 667));
  });

  it("starts the food list closed only on a short phone", () => {
    expect(foodsStartOpen({ width: 320, height: 568 })).toBe(false);
    expect(foodsStartOpen({ width: 375, height: 667 })).toBe(true);
    expect(foodsStartOpen({ width: 390, height: 844 })).toBe(true);
    // A short desktop window is not a short phone.
    expect(foodsStartOpen({ width: 1280, height: 580 })).toBe(true);
    // The server cannot know, and says open, as before.
    expect(foodsStartOpen(null)).toBe(true);
  });

  it("keeps the food list one tap away when it starts closed, and says how many are saved", () => {
    const closed = html(createElement(FoodPrefEditor, { dislikes: ["Mushrooms"], likes: [], collapsible: true, defaultOpen: false, onChange: () => {} }));
    expect(closed).not.toMatch(/<details[^>]*\sopen=""/);
    expect(words(closed)).toContain("Foods to avoid and likes");
    expect(words(closed)).toContain("1 saved");
    const open = html(createElement(FoodPrefEditor, { dislikes: [], likes: [], collapsible: true, defaultOpen: true, onChange: () => {} }));
    expect(open).toMatch(/<details[^>]*\sopen=""/);
    expect(words(open)).toContain("Optional");
  });
});

describe("the plan reveal", () => {
  const state = createDemoState("2027-01-04");
  const reveal = () => html(createElement(PlanReveal, { profile: state.profile!, targets: state.targets!, plan: state.plan, today: state.profile!.startDate, preview: true }));

  it("opens on food: the title, the three numbers, the week's meals, then the estimate", () => {
    const text = words(reveal());
    const order = ["Here's your first week", "Daily calories", "Protein floor", "Daily steps", "Day 1 meals", "Every day", "Your first 30 days", CURVE_CAPTION, "No counting needed.", "Why this number?", "Change my answers", "Remind me what's for dinner", "Create Free Account"];
    const at = order.map((part) => text.indexOf(part));
    expect(at.every((index) => index >= 0), JSON.stringify(at)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it("keeps the estimate's wording whole: the caption, and the (estimate) label", () => {
    const text = words(reveal());
    expect(CURVE_CAPTION).toBe("Estimate based on your plan's pace, not a promise. Results vary.");
    expect(count(text, CURVE_CAPTION)).toBe(1);
    expect(text).toMatch(/\d+ lb → ~\d+ lb \(estimate\)|Stay around \d+ lb/);
    expect(text).not.toMatch(/you will lose|lose \d+ (lb|kg) in|GLP-1/i);
  });

  it("names the estimate chart for a screen reader, with the estimate note as its description", () => {
    const profile = state.profile!;
    const chart = html(createElement(ProjectedCurve, { startKg: profile.startWeightKg, goalKg: profile.goalWeightKg, units: profile.units, targets: state.targets!, animate: false }));
    // The drawing itself is put in once the page is running; the three lines that name it are there from the start.
    const id = /<p id="([^"]+)-title"/.exec(chart)?.[1] ?? "";
    expect(id).not.toBe("");
    const naming = chartNaming(id);
    expect(naming.role).toBe("img");
    const [title, range] = naming["aria-labelledby"].split(" ");
    const textOf = (part: string) => words(new RegExp(`id="${part}"[^>]*>(.*?)</p>`).exec(chart)?.[1] ?? "").trim();
    expect(textOf(title)).toBe("Your first 30 days");
    expect(textOf(range)).toMatch(/\(estimate\)$|^Stay around/);
    expect(textOf(naming["aria-describedby"])).toBe(CURVE_CAPTION);
    // Said once on the page: the note is pointed at, not repeated.
    expect(count(words(chart), CURVE_CAPTION)).toBe(1);
  });

  it("shows the three numbers as one quiet strip above the meals", () => {
    const markup = reveal();
    const strip = /<div class="surface-card[^"]*grid-cols-3[^"]*"[^>]*>(.*?)<\/div><\/div>/.exec(markup)?.[0] ?? "";
    expect(words(strip)).toMatch(/Daily calories.*Protein floor.*Daily steps/);
    expect(count(strip, "surface-card")).toBe(1);
    expect(markup.indexOf("grid-cols-3")).toBeLessThan(markup.indexOf("Day 1 meals"));
  });

  it("puts the main button in the sticky foot, with nothing else in it", () => {
    const markup = reveal();
    const foot = /<div class="sticky-foot[^"]*">(.*?)<\/div>/.exec(markup)?.[1] ?? "";
    expect(words(foot).trim()).toBe("Create Free Account");
    expect(count(foot, /<a |<button/)).toBe(1);
  });

  it("marks Change my answers as a link by more than its colour", () => {
    const link = /<a class="([^"]*)" href="\/onboarding\?edit=1&amp;from=plan">\s*Change my answers\s*<\/a>/.exec(reveal())?.[1] ?? "";
    expect(link.split(" ")).toContain("underline");
  });

  it("holds a counting number's full width from the first frame, and reads the finished number once", () => {
    const counting = html(createElement(CountUp, { value: 2080, suffix: " g" }));
    // The finished number is in the page (it sets the width and is what a screen reader reads) ...
    expect(counting).toMatch(/<span class="[^"]*opacity-0[^"]*">2,080 g<\/span>/);
    // ... and the digits that move are laid over it and skipped by a screen reader.
    expect(counting).toMatch(/<span aria-hidden="true" class="[^"]*absolute[^"]*">[^<]*<\/span>/);
    expect(counting).toContain("tabular-nums");
  });

  it("gives the title a place for focus to land when the ring is gone", () => {
    expect(reveal()).toMatch(/<h1[^>]*tabindex="-1"/);
  });

  it("shows a day's meals with a photo each, before the two totals lines", () => {
    const week = html(createElement(FirstWeek, { plan: state.plan, targets: state.targets! }));
    const days = /aria-label="Day of your first week"[^>]*>(.*?)<\/div>/.exec(week)?.[1] ?? "";
    expect(count(days, "<button")).toBe(7);
    expect(count(days, 'aria-pressed="true"')).toBe(1);
    expect(count(week, "<img")).toBe(state.plan[0].meals.length);
    expect(week.indexOf("<img")).toBeLessThan(week.indexOf("<ul"));
    expect(week.indexOf("Day 1 meals")).toBeLessThan(week.indexOf("<img"));
    expect(words(week)).not.toMatch(/vegan|safe to eat/i);
  });

  it("has the first meal half there in the very first frame of its first play, and all of them there on a replay", () => {
    const meals = (animate: boolean) => html(createElement(FirstWeek, { plan: state.plan, targets: state.targets!, animate })).split('<div class="space-y-2">')[1].split("<ul")[0];
    expect(meals(true)).toMatch(/^<div style="opacity:0\.5/);
    expect(meals(false)).not.toMatch(/^<div style="opacity:0/);
  });

  it("asks about reminders with one switch and nothing else", () => {
    const card = html(createElement(ReminderPicks));
    expect(count(card, 'role="switch"')).toBe(1);
    expect(count(card, /<button|<input|<select/)).toBe(1);
    expect(card).toContain('aria-checked="false"');
    expect(words(card)).toContain("Change it anytime in Settings.");
  });
});

describe("account forms", () => {
  const form = (start: "signin" | "signup", google = true) =>
    html(createElement(SignInForm, { next: null, google, googleFailed: false, legal: true, start }));

  it("cannot send a password the browser's own way: POST, and no submit button until the app is running", () => {
    for (const markup of [form("signin"), form("signup"), html(createElement(NewPasswordForm, { token: "abc" }))]) {
      expect(markup).toMatch(/<form[^>]*method="post"/);
      expect(markup).not.toContain('type="submit"');
      expect(markup).not.toMatch(/<input[^>]*type="hidden"/);
    }
  });

  it("does not turn the sign-in button grey while the page wakes up", () => {
    expect(form("signin")).toMatch(/<button type="button"[^>]*aria-disabled="false"[^>]*>Sign in<\/button>/);
    expect(form("signin")).not.toMatch(/<button[^>]*disabled=""[^>]*>Sign in/);
  });

  it("keeps the consent and 18+ wording exactly, and the line that says what to do", () => {
    for (const google of [true, false]) {
      const text = words(form("signup", google));
      expect(text.replace(/ ,/g, ",")).toContain(CLICKWRAP_AGREEMENT);
      expect(text).toContain(`${ELIGIBILITY_NOTE}.`);
      expect(count(text, "Check the box above to continue.")).toBe(1);
      expect(text).toContain("Agree to continue");
    }
    expect(words(form("signin"))).not.toContain("Check the box above to continue.");
  });

  it("holds the room for that line, so ticking the box moves nothing", () => {
    // The line is always in the page; only whether it shows changes.
    const line = /<p class="([^"]*)"[^>]*>\s*Check the box above to continue\.\s*<\/p>/.exec(form("signup"))?.[1] ?? "";
    expect(line).not.toBe("");
    expect(line).not.toMatch(/grid-rows|invisible/);
  });

  it("keeps every word of the agree screen, under the same mark and title as sign-in", () => {
    const agree = html(createElement(AgreeForm, { next: null }));
    const text = words(agree);
    expect(text.replace(/ ,/g, ",")).toContain(CLICKWRAP_AGREEMENT);
    expect(text).toContain(`${ELIGIBILITY_NOTE}.`);
    expect(text).toContain("Please confirm the Terms and Privacy Policy before EasyLean opens.");
    expect(agree).toMatch(/<h1[^>]*>Agree to continue<\/h1>/);
    // The same title style on both screens, so they cannot drift apart.
    const titleClass = (markup: string) => /<h1 class="([^"]*)"/.exec(markup)?.[1];
    expect(titleClass(agree)).toBe(titleClass(form("signin")));
    expect(agree.indexOf("EasyLean")).toBeLessThan(agree.indexOf("<h1"));
  });

  it("keeps the new-password form's own words", () => {
    const markup = html(createElement(NewPasswordForm, { token: "abc" }));
    expect(words(markup)).toContain("At least 8 characters. Your other devices will be signed out.");
    expect(words(markup)).toContain("Save and sign in");
  });

  it("keeps room for a message on the new-password form, so the button stays put", () => {
    const markup = html(createElement(NewPasswordForm, { token: "abc" }));
    expect(markup).toMatch(/<div class="[^"]*min-h-10[^"]*"><\/div><button/);
    // The length rule is a line of its own, so it can turn into the message; the other sentence stays a plain line.
    const hint = /<p id="[^"]+"[^>]*>(.*?)<\/p>/.exec(markup)?.[1];
    expect(hint).toBe("At least 8 characters.");
  });

  it("replaces the form with one way forward when a reset link is used up", () => {
    const gone = html(createElement(ResetLinkGone));
    expect(gone).not.toContain("<input");
    const alert = /<p role="alert"[^>]*>(.*?)<\/p>/.exec(gone)?.[1] ?? "";
    expect(words(alert).trim()).toBe("This link has expired or was already used.");
    expect(alert).toMatch(/<svg[^>]*aria-hidden="true"/);
    expect(count(gone, "<a ")).toBe(1);
    expect(gone).toMatch(new RegExp(`<a[^>]*href="${NEW_LINK_PATH.replace("?", "\\?")}"[^>]*>Ask for a new link</a>`));
    // That link lands on the form that emails a new one, not on plain sign-in.
    expect(NEW_LINK_PATH).toBe("/signin?mode=forgot");
    expect(startMode("forgot", false)).toBe("forgot");
    expect(words(form("signin").replace(/.*<h1/, "<h1"))).toContain("Welcome back");
    expect(words(html(createElement(SignInForm, { next: null, google: true, googleFailed: false, legal: true, start: "forgot" })))).toContain("Reset your password");
  });

  it("answers a too-short password itself on sign-up, in the hint's own words, instead of the browser's bubble", () => {
    // The browser's check is off on sign-up only; the form reads the same two rules itself.
    expect(form("signup")).toMatch(/<form[^>]*novalidate=""/i);
    expect(form("signin")).not.toMatch(/<form[^>]*novalidate/i);
    expect(MIN_PASSWORD).toBe(8);
    expect(signUpProblem(true, "abc")).toBe("password");
    expect(signUpProblem(true, "abcdefg")).toBe("password");
    expect(signUpProblem(true, "abcdefgh")).toBeNull();
    // The email is looked at first, so one message shows at a time.
    expect(signUpProblem(false, "abc")).toBe("email");
    expect(signUpProblem(false, "abcdefgh")).toBe("email");
    // Until it is wrong, the hint is a plain hint.
    expect(words(form("signup"))).toContain("At least 8 characters.");
    expect(form("signup")).not.toContain('role="alert"');
  });

  it("turns a field's hint into the message without changing its words", () => {
    const field = (hintIsProblem: boolean) => html(createElement(TextField, { label: "Password", type: "password", hint: "At least 8 characters.", hintIsProblem, value: "", onChange: () => {} }));
    const plain = field(false);
    const wrong = field(true);
    expect(plain).not.toContain('role="alert"');
    expect(plain).not.toContain("aria-invalid");
    const alert = /<p id="([^"]+)" role="alert"[^>]*>(.*?)<\/p>/.exec(wrong);
    expect(alert).toBeTruthy();
    expect(words(alert![2]).trim()).toBe("At least 8 characters.");
    expect(alert![2]).toMatch(/<svg[^>]*aria-hidden="true"/);
    expect(wrong).toContain('aria-invalid="true"');
    expect(wrong).toContain(`aria-describedby="${alert![1]}"`);
  });

  it("marks every form message as a problem with more than its colour", () => {
    const message = html(createElement(Problem, null, "That email and password don't match."));
    expect(message).toMatch(/^<p role="alert"/);
    expect(message).toMatch(/<svg[^>]*aria-hidden="true"/);
    expect(words(message)).toContain("That email and password don't match.");
  });

  it("keeps the title still between sign in, forgot password and link sent from a tablet up", () => {
    // The card is placed where a card of one set height sits centred, and holds at least that height, on both forms.
    // ("Link sent" is the forgot form's own state, so it shares the forgot rule.)
    for (const mode of ["signin", "forgot"]) {
      expect(AUTH_MAIN).toContain(`md:has-[[data-auth=${mode}]]:!pt-[max(1rem,calc((100dvh-${AUTH_SWAP_H}px)/2))]`);
      expect(AUTH_CARD).toContain(`md:has-[[data-auth=${mode}]]:min-h-[${AUTH_SWAP_H}px]`);
    }
    const sent = html(createElement(SignInForm, { next: null, google: true, googleFailed: false, legal: true, start: "forgot" }));
    expect(sent).toContain('data-auth="forgot"');
  });

  it("opens on the right form: a checkout or ?mode=signup starts an account, anything else signs in", () => {
    expect(startMode("signup", false)).toBe("signup");
    expect(startMode(undefined, true)).toBe("signup");
    expect(startMode("forgot", true)).toBe("signup");
    expect(startMode(undefined, false)).toBe("signin");
    expect(startMode(["forgot"], false)).toBe("signin");
    expect(startMode("anything", false)).toBe("signin");
  });

  it("says which form it is showing, so the page can lay sign-up out in two columns on a wide screen", () => {
    expect(form("signup")).toMatch(/<div class="[^"]*lg:grid-cols-2[^"]*" data-auth="signup">/);
    expect(form("signin")).toMatch(/<div class="w-full ?" data-auth="signin">/);
    // In both, the agreement comes before the buttons it unlocks.
    const signup = form("signup");
    expect(signup.indexOf('type="checkbox"')).toBeLessThan(signup.indexOf("Continue with Google"));
    expect(signup.indexOf('type="checkbox"')).toBeLessThan(signup.indexOf('type="email"'));
  });
});
