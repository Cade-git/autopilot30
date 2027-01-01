import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { person, START } from "./foodState";

/** What the store hands the screen. Each test sets the state it needs. */
const app = vi.hoisted(() => ({ state: null as unknown, today: "2027-01-04" }));
vi.mock("@/lib/store", () => ({
  useApp: () => ({ ...app, checked: true, sessionKnown: true, accountEmail: "someone@example.com", accountUser: { id: "user-1" }, commitOnboarding: () => {} }),
}));
vi.mock("next/navigation", () => ({ usePathname: () => "/today", useRouter: () => ({ replace: () => {}, push: () => {}, prefetch: () => {} }), useSearchParams: () => new URLSearchParams() }));
// The workout runner draws into the page's body. Here it is drawn in place.
vi.mock("react-dom", async (original) => ({ ...(await original<typeof import("react-dom")>()), createPortal: (node: unknown) => node }));

import TodayPage from "@/components/screens/Today";
import { BottomNav } from "@/components/layout/BottomNav";
import { tabStop } from "@/components/review/ReviewPrompt";
import { TodayShareCard } from "@/components/share/TodayShareCard";
import { BonusWorkoutSheet } from "@/components/today/BonusWorkoutSheet";
import { checklistRows, DailyChecklist } from "@/components/today/DailyChecklist";
import { OptionalExtras } from "@/components/today/OptionalExtras";
import { StepsCard } from "@/components/today/StepsCard";
import { WaterCard } from "@/components/today/WaterCard";
import { WorkoutRunner } from "@/components/today/WorkoutRunner";
import { CheckCircle } from "@/components/ui/CheckCircle";
import { closeWhenFree } from "@/components/ui/Toast";
import { routineForDay } from "@/lib/logic/routines";
import { dayChecklist } from "@/lib/progress";
import { buildTodayShareData } from "@/lib/shareCard";
import type { DailyLog } from "@/lib/types";

const draw = (element: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(element);
const words = (html: string) => html.replace(/<[^>]+>/g, "");
const attr = (tag: string, name: string) => new RegExp(` ${name}="([^"]*)"`).exec(tag)?.[1];
/** Every button on a screen: its opening tag and what is in it. */
const buttons = (html: string) => [...html.matchAll(/(<button[^>]*>)([\s\S]*?)<\/button>/g)].map(([, tag, inside]) => ({ tag, inside }));
/** The words an aria-labelledby points at, in order. An id that is not on the page throws. */
const labelledBy = (html: string, tag: string) =>
  attr(tag, "aria-labelledby")!.split(" ").map((id) => {
    const found = new RegExp(`<(\\w+)[^>]* id="${id}"[^>]*>([^<]*)</\\1>`).exec(html);
    if (!found) throw new Error(`nothing has the id ${id}`);
    return found[2];
  }).join(" ");

const s = person();

beforeEach(() => {
  app.state = s;
  app.today = START;
});

describe("the three jumps on Today", () => {
  it("say how far each is, and which are done", () => {
    const meals = s.plan[0].meals.map((meal, i) => ({ ...meal, eaten: i === 0 }));
    const log = { date: START, steps: s.targets!.stepTarget, stepsDone: true } as DailyLog;
    const html = draw(createElement(DailyChecklist, { rows: checklistRows(dayChecklist({ ...s.plan[0], meals }, log), log, s.targets!, "imperial") }));
    const goal = s.targets!.stepTarget.toLocaleString("en-US");
    expect(buttons(html).map(({ tag }) => attr(tag, "aria-label"))).toEqual([
      `Meals: jump to card, 1 of ${meals.length} eaten`,
      `Steps: jump to card, ${goal} / ${goal} (done)`,
      "Weigh-in: jump to card, When you like",
    ]);
  });
});

describe("words and marks on Today", () => {
  it("keeps a space between a water amount and its hint, so the words match the button's name", () => {
    const presets = buttons(draw(createElement(WaterCard, { date: START, onSaid: () => {} }))).filter(({ tag }) => tag.includes("data-water-add"));
    expect(presets).toHaveLength(3);
    for (const { tag, inside } of presets) expect(words(inside)).toBe(attr(tag, "aria-label"));
  });
  it("draws the empty circle with the ring the grocery boxes have", () => {
    expect(draw(createElement(CheckCircle, { done: false }))).toContain("border-muted/80");
    expect(draw(createElement(CheckCircle, { done: true }))).not.toContain("border-muted/80");
  });
  it("offers the bonus workout as something to open, not as a switch", () => {
    const html = draw(createElement(OptionalExtras, { date: START, dayNumber: 1, onSaid: () => {} }));
    const opener = buttons(html).find(({ tag }) => tag.includes('aria-haspopup="dialog"'))!;
    expect(opener.tag).not.toContain("aria-pressed");
  });
  it("does not run the waiting check-in into the word Today in the tab bar", () => {
    app.state = { ...s, settings: { ...s.settings, newTargets: { calorieTarget: 1, stepTarget: 1 } } };
    expect(words(draw(createElement(BottomNav)))).toContain("Today Plan check-in waiting");
  });
  it("puts no page title in the picture to share, which is shown in a sheet with a title of its own", () => {
    const html = draw(createElement(TodayShareCard, { data: buildTodayShareData(s, START)! }));
    expect(html).toContain("data-today-share-card");
    expect(html).not.toMatch(/<h[1-6]/);
  });
  it("lets focus land on Steps done, which takes the place of Hit goal", () => {
    const html = draw(createElement(StepsCard, { steps: 8000, target: 8000, done: true, isToday: true, onChange: () => {}, onToggleDone: () => {} }));
    expect(/<p data-steps-done[^>]*>/.exec(html)![0]).toContain('tabindex="-1"');
  });
  it("names every Remove after its food", () => {
    const food = (id: string, name: string) => ({ id, name, servingSize: "1", multiplier: 1, calories: 100, proteinG: 1, carbs: 1, fat: 1, fiber: 1, source: "x" });
    app.state = { ...s, logs: { [START]: { date: START, extraFoods: [food("a b", "Oat bar"), food("c", "Plum")] } } };
    const html = draw(createElement(TodayPage));
    const names = buttons(html).filter(({ inside }) => inside === "Remove").map(({ tag }) => labelledBy(html, tag));
    expect(names).toEqual(["Remove Oat bar", "Remove Plum"]);
  });
});

describe("the bonus workout sheet", () => {
  const sheet = () => draw(createElement(BonusWorkoutSheet, { dayNumber: 1, done: false, mode: "gym", onMode: () => {}, onToggle: () => {}, onSave: () => {}, onClose: () => {} }));
  it("outlines the chosen style, so colour is not the only sign", () => {
    const styles = buttons(sheet()).filter(({ tag }) => tag.includes("aria-pressed"));
    expect(styles).toHaveLength(4);
    for (const { tag } of styles) expect(tag.includes("shadow-[inset_0_0_0_1.5px")).toBe(tag.includes('aria-pressed="true"'));
  });
  it("names every Swap after its exercise", () => {
    const html = sheet();
    const names = buttons(html).filter(({ inside }) => inside === "Swap").map(({ tag }) => labelledBy(html, tag));
    expect(names).toEqual(routineForDay("gym", 1).moves.map((move) => `Swap ${move.name}`));
  });
});

describe("the guided workout", () => {
  afterEach(() => void vi.unstubAllGlobals());
  it("has one line for screen readers: the phase, the exercise and the set, without the seconds", () => {
    vi.stubGlobal("document", { body: {} });
    const routine = routineForDay("home", 1);
    const html = draw(createElement(WorkoutRunner, { routine, onClose: () => {}, onSave: () => {} }));
    const said = [...html.matchAll(/<p role="status"[^>]*>([^<]*)<\/p>/g)].map((m) => m[1]);
    expect(said).toEqual([`Ready, ${routine.moves[0].name}, Set 1 of ${routine.moves[0].sets}`]);
    expect(/<h2[^>]*>/.exec(html)![0]).toContain('tabindex="-1"');
  });
});

describe("a message with a button", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  it("leaves on time when nobody is on it", () => {
    const close = vi.fn();
    closeWhenFree(6000, () => false, close);
    vi.advanceTimersByTime(5999);
    expect(close).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(close).toHaveBeenCalledTimes(1);
  });
  it("stays while someone is on it, and leaves soon after they go", () => {
    const close = vi.fn();
    let on = true;
    closeWhenFree(6000, () => on, close);
    vi.advanceTimersByTime(60_000);
    expect(close).not.toHaveBeenCalled();
    on = false;
    vi.advanceTimersByTime(2000);
    expect(close).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(60_000);
    expect(close).toHaveBeenCalledTimes(1);
  });
  it("can be called off, also while it waits", () => {
    const close = vi.fn();
    const stop = closeWhenFree(6000, () => true, close);
    vi.advanceTimersByTime(7000);
    stop();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("Tab in the review question", () => {
  it("goes round inside the card and leaves the steps in between to the browser", () => {
    expect(tabStop(4, 5, false)).toBe(0);
    expect(tabStop(0, 5, true)).toBe(4);
    expect(tabStop(2, 5, false)).toBeNull();
    expect(tabStop(2, 5, true)).toBeNull();
  });
  it("starts at the first or the last from the card itself", () => {
    expect(tabStop(-1, 5, false)).toBe(0);
    expect(tabStop(-1, 5, true)).toBe(4);
  });
  it("stays on the only button of the thank-you", () => {
    expect(tabStop(0, 1, false)).toBe(0);
    expect(tabStop(0, 1, true)).toBe(0);
  });
});
