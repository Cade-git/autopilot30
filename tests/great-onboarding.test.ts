import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/onboarding/plan", useRouter: () => ({ push() {}, replace() {} }), useSearchParams: () => new URLSearchParams() }));
// With reduced motion the reveal skips its building ring, which is how a server render reaches the plan itself.
vi.mock("motion/react", async (original) => ({ ...(await original<typeof import("motion/react")>()), useReducedMotion: () => true }));
vi.mock("@/lib/store", async (original) => ({ ...(await original<typeof import("@/lib/store")>()), useApp: () => ({ commitOnboarding: async () => "ok" }) }));

import { AgreeForm } from "@/components/account/AgreeForm";
import { startMode } from "@/components/account/authFrame";
import { NEW_LINK_PATH, NewPasswordForm, ResetLinkGone } from "@/components/account/NewPasswordForm";
import { SignInForm } from "@/components/account/SignInForm";
import { FoodPrefEditor } from "@/components/food/FoodPrefEditor";
import { EATING_STYLE_ICON } from "@/components/onboarding/eatingStyleIcons";
import { FirstWeek } from "@/components/onboarding/FirstWeek";
import { NumberField } from "@/components/onboarding/NumberField";
import { OptionCard } from "@/components/onboarding/OptionCard";
import { BUILD_LINE_MS, BUILD_LINES, BUILD_MS, PlanBuilding, PlanBuildingShell } from "@/components/onboarding/PlanBuilding";
import { PlanReveal } from "@/components/onboarding/PlanReveal";
import { chartNaming, ProjectedCurve } from "@/components/onboarding/ProjectedCurve";
import { foodsStartOpen, footRoomOf, QUIZ_FOOT_ROOM, scrollToShow } from "@/components/onboarding/quizLayout";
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

  it("replaces the form with one way forward when a reset link is used up", () => {
    const gone = html(createElement(ResetLinkGone));
    expect(gone).not.toContain("<input");
    expect(gone).toMatch(/<p role="alert"[^>]*>This link has expired or was already used\.<\/p>/);
    expect(count(gone, "<a ")).toBe(1);
    expect(gone).toMatch(new RegExp(`<a[^>]*href="${NEW_LINK_PATH.replace("?", "\\?")}"[^>]*>Ask for a new link</a>`));
    // That link lands on the form that emails a new one, not on plain sign-in.
    expect(NEW_LINK_PATH).toBe("/signin?mode=forgot");
    expect(startMode("forgot", false)).toBe("forgot");
    expect(words(form("signin").replace(/.*<h1/, "<h1"))).toContain("Welcome back");
    expect(words(html(createElement(SignInForm, { next: null, google: true, googleFailed: false, legal: true, start: "forgot" })))).toContain("Reset your password");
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
