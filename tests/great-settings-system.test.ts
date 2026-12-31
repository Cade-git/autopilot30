import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ScreenSkeleton } from "@/components/layout/ScreenSkeleton";
import { describe, expect, it } from "vitest";
import AccountLoading from "@/app/account/loading";
import NotFound, { metadata as notFoundMetadata } from "@/app/not-found";
import SupportPage from "@/app/support/page";
import { offersToday, RecoveryScreen, RETRY_SHOWN_MS, retryShownLeft, todayLeads } from "@/components/layout/RecoveryScreen";
import { SubscriptionCard } from "@/components/account/SubscriptionCard";
import { InstallGuideModal, IphoneSteps } from "@/components/pwa/InstallGuideModal";
import { MainPushChoices } from "@/components/settings/PushChoices";
import { SharePlanButton } from "@/components/share/SharePlanButton";
import { shareOrCopyText } from "@/components/share/shareText";
import { DEFAULT_PUSH_PREFERENCES } from "@/lib/logic/pushSchedule";
import { backLink } from "@/components/settings/accountBack";
import { emailParts, foldScroll, lastGoodWeights, planWeightBlock, weightToSave, wholeRowShift, zoneLabel, type GoodWeights } from "@/components/settings/settingsView";
import { activeSection, colorBehind, stripEnd } from "@/components/site/navSpy";
import { SignedInProvider } from "@/components/site/SignedIn";
import { calcTargets, STEP_TARGET_MAX, STEP_TARGET_MIN } from "@/lib/calc";
import { APP_NAME, SUPPORT_EMAIL } from "@/lib/config";
import { rebuildUpcomingPlan } from "@/lib/demoPlan";
import { createDemoState } from "@/lib/demoSeed";
import { planSettingsChange, withStepGoal } from "@/lib/logic/planSettings";
import { quizWeightError, quizWeightTooLowError } from "@/lib/logic/quizFieldErrors";
import { planShareText } from "@/lib/sharePlan";
import type { AppState, UserProfile } from "@/lib/types";
import { fromDisplayWeight, parseNumber, toDisplayWeight } from "@/lib/units";

const html = (node: React.ReactNode) => renderToStaticMarkup(node);

/** Somebody partway through a plan, with ticks on the grocery list and things logged. */
function midPlan(): { state: AppState; profile: UserProfile; today: string } {
  const today = "2026-06-15";
  const seeded = createDemoState(today);
  const firstDay = seeded.plan[0].date;
  const state: AppState = {
    ...seeded,
    groceryChecks: { "0:eggs": true, "0:spinach": true, "1:rice": true },
    logs: {
      ...seeded.logs,
      [firstDay]: { ...(seeded.logs[firstDay] ?? { date: firstDay }), date: firstDay, weightKg: 80, water: 5, steps: 9000, stepsDone: true, workout: true },
    },
  };
  return { state, profile: state.profile!, today };
}

describe("Save plan in Settings: what has to happen", () => {
  const { profile } = midPlan();
  const shownSteps = 8000;

  it("does nothing when every value is the one already saved", () => {
    expect(planSettingsChange(profile, shownSteps, {})).toBe("none");
    expect(
      planSettingsChange(profile, shownSteps, {
        startWeightKg: profile.startWeightKg,
        goalWeightKg: profile.goalWeightKg,
        pace: profile.pace,
        mealsPerDay: profile.mealsPerDay,
        dietPreference: profile.dietPreference,
        quickMeals: profile.quickMeals,
        dailyStepTarget: profile.dailyStepTarget ?? shownSteps,
      }),
    ).toBe("none");
  });

  it("treats Quick meals off and never set as the same, and a weight that only differs by rounding as the same", () => {
    expect(planSettingsChange({ ...profile, quickMeals: undefined }, shownSteps, { quickMeals: false })).toBe("none");
    expect(planSettingsChange(profile, shownSteps, { startWeightKg: profile.startWeightKg + 0.0000004 })).toBe("none");
  });

  it("keeps the meals when only the step goal moved", () => {
    const base = { ...profile, dailyStepTarget: 8000 };
    expect(planSettingsChange(base, shownSteps, { dailyStepTarget: 9000 })).toBe("steps");
    expect(planSettingsChange(base, shownSteps, { dailyStepTarget: 8000 })).toBe("none");
    // Never set before: the number on screen is the saved one.
    expect(planSettingsChange({ ...profile, dailyStepTarget: undefined }, 7500, { dailyStepTarget: 7500 })).toBe("none");
    expect(planSettingsChange({ ...profile, dailyStepTarget: undefined }, 7500, { dailyStepTarget: 10000 })).toBe("steps");
  });

  it("rebuilds for anything that decides calories or meals, also together with a new step goal", () => {
    const changes: Parameters<typeof planSettingsChange>[2][] = [
      { startWeightKg: profile.startWeightKg + 2 },
      { goalWeightKg: profile.goalWeightKg - 2 },
      { mealsPerDay: profile.mealsPerDay === 2 ? 3 : 2 },
      { dietPreference: profile.dietPreference === "vegetarian" ? "none" : "vegetarian" } as Parameters<typeof planSettingsChange>[2],
      { quickMeals: !profile.quickMeals },
      { pace: "gentle" },
    ];
    for (const patch of changes) {
      if (patch.pace && (profile.pace ?? "steady") === patch.pace) continue;
      expect(planSettingsChange(profile, shownSteps, patch), JSON.stringify(patch)).toBe("plan");
      expect(planSettingsChange(profile, shownSteps, { ...patch, dailyStepTarget: 11000 }), JSON.stringify(patch)).toBe("plan");
    }
  });
});

describe("Save plan in Settings: what it leaves alone", () => {
  it("a new step goal changes the step target and nothing else: same meals, same grocery ticks, same logs", () => {
    const { state } = midPlan();
    const next = withStepGoal(state, 9500);
    expect(next.profile!.dailyStepTarget).toBe(9500);
    expect(next.targets!.stepTarget).toBe(9500);
    expect(next.targets!.calorieTarget).toBe(state.targets!.calorieTarget);
    expect(next.targets!.proteinFloorG).toBe(state.targets!.proteinFloorG);
    expect(next.plan).toBe(state.plan);
    expect(next.groceryChecks).toBe(state.groceryChecks);
    expect(next.logs).toBe(state.logs);
    expect(next.adjustments).toBe(state.adjustments);
  });

  it("keeps a step goal inside the allowed range", () => {
    const { state } = midPlan();
    expect(withStepGoal(state, 50)!.targets!.stepTarget).toBe(STEP_TARGET_MIN);
    expect(withStepGoal(state, 999_999)!.targets!.stepTarget).toBe(STEP_TARGET_MAX);
    expect(withStepGoal(state, 999_999)!.profile!.dailyStepTarget).toBe(withStepGoal(state, 999_999)!.targets!.stepTarget);
  });

  it("a changed plan input rebuilds the coming meals and clears the grocery ticks, and still keeps everything logged", () => {
    const { state, profile, today } = midPlan();
    const patch = { mealsPerDay: (profile.mealsPerDay === 2 ? 3 : 2) as 2 | 3 };
    expect(planSettingsChange(profile, state.targets!.stepTarget, patch)).toBe("plan");
    const made = rebuildUpcomingPlan(state, today, { ...profile, ...patch });
    if (typeof made === "string") throw new Error(made);
    expect(made.groceryChecks).toEqual({});
    expect(made.profile!.mealsPerDay).toBe(patch.mealsPerDay);
    // Weights, water, steps, workouts and what was eaten are all in the logs.
    expect(made.logs).toEqual(state.logs);
    // Days already lived keep the meals they had.
    const lived = (s: AppState) => s.plan.filter((day) => day.date < today);
    expect(lived(made)).toEqual(lived(state));
  });
});

describe("Edit your plan: a weight nobody touched", () => {
  const toKg = (n: number) => fromDisplayWeight(n, "imperial");
  it("is sent back exactly as saved, so pounds on screen never read as a change", () => {
    const savedKg = 81.65; // shows as 180.0 lb, which is 81.6466 kg
    const shown = String(Number(toDisplayWeight(savedKg, "imperial").toFixed(1)));
    expect(toKg(Number(shown))).not.toBe(savedKg);
    expect(weightToSave(shown, shown, savedKg, toKg, parseNumber)).toBe(savedKg);
    expect(weightToSave(` ${shown} `, shown, savedKg, toKg, parseNumber)).toBe(savedKg);
  });
  it("is converted when it was edited, and is nothing when it cannot be read", () => {
    expect(weightToSave("175", "180", 81.65, toKg, parseNumber)).toBeCloseTo(toKg(175), 6);
    expect(weightToSave("", "180", 81.65, toKg, parseNumber)).toBeNull();
  });
});

describe("a Settings fold that has just opened", () => {
  it("stays put when all of it is in view", () => {
    expect(foldScroll(100, 400, 76, 700)).toBeNull();
  });
  it("moves the least it can when it fits but runs under the tab bar or the top bar", () => {
    expect(foldScroll(500, 760, 76, 700)).toBe("nearest");
    expect(foldScroll(20, 300, 76, 700)).toBe("nearest");
  });
  it("puts its heading at the top when it is taller than the space", () => {
    expect(foldScroll(300, 1900, 76, 700)).toBe("start");
  });
});

describe("the landing nav's section mark", () => {
  const at = (how: number, features: number, price: number) => [
    { id: "how" as const, top: how },
    { id: "features" as const, top: features },
    { id: "price" as const, top: price },
  ];
  it("marks nothing at the top of the page", () => {
    expect(activeSection(at(900, 2000, 3000), 0)).toBe("top");
  });
  it("marks nothing while the part about other apps is on screen, before How it works arrives", () => {
    expect(activeSection(at(900, 2000, 3000), 600)).toBe("top");
    expect(activeSection(at(400, 1500, 2500), 1100)).toBe("top");
  });
  it("marks the section that has reached the nav", () => {
    expect(activeSection(at(120, 1200, 2200), 1500)).toBe("how");
    expect(activeSection(at(-700, 130, 1100), 2400)).toBe("features");
    expect(activeSection(at(-2500, -1200, 100), 4000)).toBe("price");
  });
  it("keeps a long section marked until the next one arrives", () => {
    expect(activeSection(at(-900, 600, 1600), 2300)).toBe("how");
  });
});

describe("recovery screens", () => {
  const screen = (signedIn: boolean, node: React.ReactNode) => html(createElement(SignedInProvider, { value: signedIn } as ComponentProps<typeof SignedInProvider>, node));

  it("offers Back to Today on a missing page only to somebody who is signed in", () => {
    expect(offersToday("signedIn", true)).toBe(true);
    expect(offersToday("signedIn", false)).toBe(false);
    expect(offersToday(true, false)).toBe(true);
    expect(offersToday(false, true)).toBe(false);
    const out = screen(false, createElement(NotFound));
    const signedIn = screen(true, createElement(NotFound));
    expect(out).toContain("Go to the home page");
    expect(out).not.toContain("Back to Today");
    expect(signedIn).toContain("Go to the home page");
    expect(signedIn).toMatch(/<a[^>]*href="\/today"[^>]*>Back to Today<\/a>/);
  });

  it("leads with Today for somebody signed in on a missing page, and with the home page for everybody else", () => {
    expect(todayLeads("signedIn", true, true)).toBe(true);
    expect(todayLeads("signedIn", false, true)).toBe(false);
    // A crash screen keeps Try again first, whoever is looking.
    expect(todayLeads(true, true, false)).toBe(false);
    expect(todayLeads("signedIn", true, false)).toBe(false);
    const signedIn = screen(true, createElement(NotFound));
    expect(signedIn.indexOf("Back to Today")).toBeLessThan(signedIn.indexOf("Go to the home page"));
    // The filled button is the first one; the second is the quiet one. Both keep their own destination.
    const links = [...signedIn.matchAll(/<a([^>]*)>([^<]+)<\/a>/g)].map((m) => ({ href: /href="([^"]+)"/.exec(m[1])?.[1], filled: m[1].includes("btn-action"), text: m[2] }));
    expect(links.map((l) => [l.text, l.href])).toEqual([["Back to Today", "/today"], ["Go to the home page", "/"]]);
    expect(links[0].filled).toBe(true);
    expect(links[1].filled).toBe(false);
  });

  it("keeps Try again dimmed across a retry that fails and draws the screen anew", () => {
    expect(retryShownLeft(0, 5_000)).toBe(0); // never tapped
    expect(retryShownLeft(1_000, 1_150)).toBe(RETRY_SHOWN_MS - 150); // the new screen, 150 ms after the tap
    expect(retryShownLeft(1_000, 1_000 + RETRY_SHOWN_MS)).toBe(0);
    expect(retryShownLeft(1_000, 9_000)).toBe(0); // a later visit starts ready
    expect(retryShownLeft(2_000, 1_000)).toBe(0); // a clock that went backwards never locks the button
  });

  it("names the missing page in the browser tab", () => {
    expect(notFoundMetadata.title).toBe(`That page isn't here: ${APP_NAME}`);
  });

  it("has one heading, and the name at the top is a link home", () => {
    const out = screen(false, createElement(RecoveryScreen, { title: "This page didn't load", body: "Body", primaryLabel: "Try again", onPrimary: () => {} }));
    expect(out.match(/<h1/g)).toHaveLength(1);
    expect(out).toMatch(new RegExp(`<a[^>]*href="/"[^>]*>.*${APP_NAME}.*</a>`));
    expect(out).toMatch(/<button[^>]*>Try again<\/button>/);
    expect(out).toContain("Back to Today");
  });
});

describe("support page layout", () => {
  const out = html(SupportPage());
  it("makes emailing the first thing to do, as one full-width button with the same words", () => {
    expect(out).toMatch(new RegExp(`<a href="mailto:${SUPPORT_EMAIL}" class="[^"]*legal-document-button[^"]*">Email(?:<!-- -->)? ?(?:<!-- -->)?${SUPPORT_EMAIL}</a>`));
  });
  it("marks each question as a heading under FAQ, so a screen reader can jump between them", () => {
    const faq = out.slice(out.indexOf("3. FAQ"));
    expect(faq.match(/<h3>/g)).toHaveLength(5);
    expect(faq).toContain("<h3>How do I delete my account?</h3>");
    expect(out).not.toContain("<strong>");
  });
  it("keeps links inside sentences in the line", () => {
    expect(out).toMatch(/<a class="legal-document-tap legal-document-tap-inline" href="\/reset">\/reset<\/a>/);
  });
});

describe("install guide", () => {
  it("ends with a plain way to close it", () => {
    const out = html(createElement(InstallGuideModal, { onClose: () => {} }));
    const buttons = [...out.matchAll(/<button[^>]*>(.*?)<\/button>/g)].map((m) => m[1].replace(/<[^>]+>/g, ""));
    expect(buttons.at(-1)).toBe("Close");
  });
  it("keeps Close under the steps, where it stays in view while they scroll", () => {
    const out = html(createElement(InstallGuideModal, { onClose: () => {} }));
    expect(out.indexOf("Confirm.")).toBeGreaterThan(0);
    expect(out.indexOf("data-sheet-foot")).toBeGreaterThan(out.indexOf("Confirm."));
    expect(out.indexOf(">Close</button>")).toBeGreaterThan(out.indexOf("data-sheet-foot"));
  });
  it("drops pictures, never a step, on a short phone", () => {
    const out = html(createElement(IphoneSteps, { topShare: false }));
    for (const step of ["Tap Share", "Add to Home Screen", "Tap Add"]) expect(out).toContain(step);
    // All three pictures follow one rule, so a phone never shows some steps with a picture and some without. Each is hidden from a screen reader anyway.
    const pictures = out.match(/<div aria-hidden="true" class="[^"]*"/g) ?? [];
    expect(pictures).toHaveLength(3);
    expect(new Set(pictures).size).toBe(1);
    expect(pictures[0]).toContain("[@media(max-height:700px)]:hidden");
  });
  it("shows only Install when the browser can install it in one tap", () => {
    const out = html(createElement(InstallGuideModal, { onClose: () => {}, onInstall: () => {} }));
    expect(out).toContain("Install");
    expect(out).not.toMatch(/>Close<\/button>/);
  });
});

describe("Settings: small things that have to read right", () => {
  it("lets a long email break before the @, and keeps every character", () => {
    expect(emailParts("gf1798697033728@example.com")).toEqual(["gf1798697033728", "@example.com"]);
    expect(emailParts("a@b@example.com").join("")).toBe("a@b@example.com");
    expect(emailParts("nobody")).toEqual(["nobody", ""]);
  });

  it("names a time zone the way people say it, never as a raw id", () => {
    const winter = new Date("2026-01-15T12:00:00Z");
    expect(zoneLabel("America/Chicago", winter)).toBe("Central Time");
    expect(zoneLabel("America/New_York", new Date("2026-07-15T12:00:00Z"))).toBe("Eastern Time");
    expect(zoneLabel("Not/A_Real_Zone", winter)).toBe("A Real Zone");
  });

  it("opens the plan sheet on a whole row: scrolls back by what the heading would cut, or not at all", () => {
    const rows = [{ top: 40, bottom: 120 }, { top: 120, bottom: 200 }, { top: 200, bottom: 280 }];
    expect(wholeRowShift(rows, 120)).toBe(0);
    expect(wholeRowShift(rows, 150)).toBe(30);
    expect(wholeRowShift(rows, 120.6)).toBe(0);
    expect(wholeRowShift([], 150)).toBe(0);
  });

  it("sends the account page's top link back to where the visitor came from", () => {
    expect(backLink(true, true)).toEqual({ href: "/settings", label: "Settings" });
    expect(backLink(true, false)).toEqual({ href: "/today", label: "Back to my plan" });
    expect(backLink(false, true)).toEqual({ href: "/#price", label: "See the plans" });
  });
});

describe("the strip above the landing nav", () => {
  const bands = [
    { top: -900, bottom: 20, color: "rgba(0, 0, 0, 0)" },
    { top: 20, bottom: 50, color: "rgb(29, 29, 31)" },
    { top: 50, bottom: 900, color: "transparent" },
  ];
  it("takes the colour of the band behind the nav, and the page colour when that band has none", () => {
    expect(colorBehind(bands, 34)).toBe("rgb(29, 29, 31)");
    expect(colorBehind(bands, 10)).toBe("");
    expect(colorBehind(bands, 60)).toBe("");
    expect(colorBehind([], 34)).toBe("");
  });
  it("ends where that band ends, so one section's colour never lies over the next", () => {
    expect(stripEnd(bands, 34, 68)).toBe("50px");
    expect(stripEnd(bands, 60, 68)).toBe("");
    expect(stripEnd([], 34, 68)).toBe("");
  });
});

describe("the header on Support and the policy pages", () => {
  const header = (signedIn: boolean) => {
    const out = html(createElement(SignedInProvider, { value: signedIn } as ComponentProps<typeof SignedInProvider>, createElement(SupportPage)));
    return out.slice(out.indexOf("<header"), out.indexOf("</header>"));
  };
  it("gives somebody signed in the way to their plan, and nothing asking them to sign up", () => {
    expect(header(true)).toMatch(/<a[^>]*href="\/today"[^>]*>Open my plan<\/a>/);
    expect(header(true)).not.toContain("Get Started");
    expect(header(true)).not.toContain("Log in");
  });
  it("offers Log in and Get Started to everybody else", () => {
    expect(header(false)).toContain("Log in");
    expect(header(false)).toContain("Get Started");
    expect(header(false)).not.toContain("Open my plan");
  });
});

describe("account page while it loads", () => {
  it("shows the page's shape at once, and says Loading to a screen reader", () => {
    const out = html(createElement(AccountLoading));
    expect(out).toContain('role="status"');
    expect(out).toContain("Loading");
    expect(out).toContain("Your account");
    expect(out).toContain("motion-reduce:animate-none");
  });
});

describe("the loading frames of the five tabs", () => {
  const frame = (pathname: string) => renderToStaticMarkup(createElement(ScreenSkeleton, { pathname }));
  const tabs = ["/today", "/meals", "/groceries", "/progress", "/settings"];

  it("hold still for people who asked for less motion", () => {
    for (const pathname of [...tabs, "/meals/import"]) {
      const bones = frame(pathname).match(/class="[^"]*animate-pulse[^"]*"/g) ?? [];
      expect(bones.length).toBeGreaterThan(1);
      for (const bone of bones) expect(bone).toContain("motion-reduce:animate-none");
    }
  });

  it("keep the tab bar's own place and height, and say Loading once to a screen reader", () => {
    for (const pathname of tabs) {
      const html = frame(pathname);
      expect(html).toContain("h-[var(--tabbar-h)]");
      expect(html).toContain("bottom-[calc(var(--tabbar-gap)+var(--safe-bottom))]");
      expect(html.match(/role="status"/g)).toHaveLength(1);
      // Everything drawn is hidden from a screen reader: the shapes say nothing.
      expect(html.indexOf("aria-hidden")).toBeLessThan(html.indexOf("animate-pulse"));
    }
  });

  it("lay Settings out in the two columns it has on a desktop", () => {
    expect(frame("/settings")).toContain("lg:grid-cols-2");
  });

  it("lay Groceries out in two columns from tablet width, with the second kept off a phone", () => {
    expect(frame("/groceries")).toContain("md:grid-cols-2");
    expect(frame("/groceries")).toContain("hidden space-y-4 md:block");
  });

  it("draw the four tabs and the Settings gear from the first frame, so the bars never arrive empty", () => {
    for (const pathname of tabs) {
      const html = frame(pathname);
      // Once in the tab bar and once in the desktop rail.
      for (const label of ["Today", "Meals", "Groceries", "Progress"]) expect(html.split(`</svg>${label}</span>`).length - 1).toBe(2);
      expect(html).toContain("lucide-settings");
      // None of it can be tapped or read out: it is a picture of what is coming.
      expect(html).not.toMatch(/<a |<button/);
    }
  });

  it("leave the day count's place empty on Today, which has none", () => {
    const bar = (pathname: string) => { const html = frame(pathname); return html.slice(html.indexOf("app-topbar"), html.indexOf("tab-screen-end")); };
    expect(bar("/today")).not.toContain("animate-pulse");
    expect(bar("/meals")).toContain("animate-pulse");
  });
});

describe("sharing where there is no share sheet", () => {
  const abort = Object.assign(new Error("closed"), { name: "AbortError" });
  const refused = Object.assign(new Error("no"), { name: "NotAllowedError" });
  const device = (share: (() => Promise<void>) | undefined, copies = true) => {
    const copied: string[] = [];
    return { copied, share, copy: async (text: string) => { if (copies) copied.push(text); return copies; } };
  };

  it("uses the share sheet when the device has one, and copies nothing", async () => {
    const d = device(async () => {});
    expect(await shareOrCopyText("line", "title", d)).toBe("shared");
    expect(d.copied).toEqual([]);
  });

  it("treats closing the share sheet as a choice: nothing is copied behind their back", async () => {
    const d = device(async () => { throw abort; });
    expect(await shareOrCopyText("line", "title", d)).toBe("cancelled");
    expect(d.copied).toEqual([]);
  });

  it("copies the line and its link when there is no share sheet, or the sheet refuses", async () => {
    const none = device(undefined);
    expect(await shareOrCopyText("line https://easylean.app?ref=a1", "title", none)).toBe("copied");
    expect(none.copied).toEqual(["line https://easylean.app?ref=a1"]);
    const refuses = device(async () => { throw refused; });
    expect(await shareOrCopyText("line", "title", refuses)).toBe("copied");
    expect(refuses.copied).toEqual(["line"]);
  });

  it("never claims a copy that did not happen", async () => {
    expect(await shareOrCopyText("line", "title", device(undefined, false))).toBe("failed");
    expect(await shareOrCopyText("line", "title", { copy: async () => { throw new Error("blocked"); } })).toBe("failed");
  });

  it("keeps the button's own words: the answer comes as a notice, not as a new label", () => {
    const out = html(createElement(SharePlanButton, { calorieTarget: 1610, proteinFloorG: 135 }));
    expect(out).toMatch(/<button[^>]*>.*Share My 2027 Plan<\/button>/);
    expect(out).not.toContain("Copied");
  });
});

describe("rows that open a page look alike", () => {
  it("draws Request a refund as a link to /refunds with the quiet chevron, not as a blue action", () => {
    const out = html(createElement(SubscriptionCard, { offline: true }));
    const link = /<a [^>]*href="\/refunds"[^>]*>(.*?)<\/a>/.exec(out);
    expect(link?.[1]).toContain("Request a refund");
    expect(link?.[0]).not.toContain("text-action");
    expect(link?.[1]).toMatch(/<svg[^>]*text-muted[^>]*aria-hidden="true"/);
  });
});

describe("reminder times", () => {
  it("gives the Day list and the Time fields one width, so their edges line up", () => {
    const out = html(createElement(MainPushChoices, { prefs: { ...DEFAULT_PUSH_PREFERENCES, tonightDinner: true, weekReady: true }, onChange: () => {} }));
    const widths = [...out.matchAll(/<(?:select|input)[^>]*class="([^"]*)"/g)].map((m) => m[1].split(" ").filter((c) => /^(?:max-)?w-/.test(c)).join(" "));
    expect(widths.length).toBeGreaterThanOrEqual(3);
    expect(new Set(widths)).toEqual(new Set(["w-[9.75rem]"]));
  });
});

describe("Edit your plan: the live preview while a weight is wrong", () => {
  const { profile } = midPlan();
  const saved: GoodWeights = { weight: "180", goal: "160" };
  /** The sheet, as it reads after each thing typed. */
  const type = (typed: GoodWeights[]) => {
    let good = saved;
    return typed.map((now) => {
      const error = (text: string, which: "current" | "goal") => quizWeightTooLowError(text, "imperial", 170, true, which) ?? quizWeightError(text, "imperial", true);
      const blocked = planWeightBlock({ text: now.weight, error: error(now.weight, "current") }, { text: now.goal, error: error(now.goal, "goal") }, parseNumber) !== null;
      good = lastGoodWeights(good, now, blocked);
      const kg = (text: string) => fromDisplayWeight(parseNumber(text)!, "imperial");
      return { good, targets: calcTargets({ ...profile, heightCm: 170, startWeightKg: kg(good.weight), goalWeightKg: kg(good.goal) }) };
    });
  };

  it("keeps the last good numbers for a half typed, empty or impossible weight", () => {
    for (const bad of ["", "1", "17", "5", "9999", "abc"]) {
      const [step] = type([{ weight: bad, goal: "160" }]);
      expect(step.good).toBe(saved);
      expect(step.targets).toEqual(type([saved])[0].targets);
    }
    expect(type([{ weight: "180", goal: "12" }])[0].good).toBe(saved);
  });

  it("follows a good weight, and stays on it when the next key makes it wrong", () => {
    const [good, wrong] = type([{ weight: "200", goal: "160" }, { weight: "2000", goal: "160" }]);
    expect(good.good.weight).toBe("200");
    expect(wrong.targets).toEqual(good.targets);
    expect(good.targets).not.toEqual(type([saved])[0].targets);
  });

  it("never shows a protein floor outside what the note under it says", () => {
    for (const { targets } of type(["5", "20", "150", "9999", "400"].map((weight) => ({ weight, goal: weight })))) {
      expect(targets.proteinFloorG).toBeGreaterThanOrEqual(90);
      expect(targets.proteinFloorG).toBeLessThanOrEqual(210);
      expect(targets.calorieTarget).toBeGreaterThanOrEqual(1350);
    }
  });
});

describe("the text people send out", () => {
  it("names the plan with a colon, and has no em dash", () => {
    const text = planShareText({ calorieTarget: 1610, proteinFloorG: 135, refCode: "a1" });
    expect(text).toContain("Just got my 30-day EasyLean plan: 1,610 cal · 135g protein");
    expect(text).not.toContain("—");
  });
});

describe("a reminder's explanation", () => {
  it("sits over the end of the switch's touch area, so it lets taps through to it", () => {
    const out = html(createElement(MainPushChoices, { prefs: DEFAULT_PUSH_PREFERENCES, onChange: () => {} }));
    const hints = [...out.matchAll(/<\/button><p class="([^"]*)"/g)].map((m) => m[1].split(" "));
    expect(hints).toHaveLength(4);
    for (const classes of hints) expect(classes).toContain("pointer-events-none");
  });
});

describe("Settings on a desktop while it loads", () => {
  it("draws the account card over both columns, as the real screen does", () => {
    const out = html(createElement(ScreenSkeleton, { pathname: "/settings" }));
    expect(out.indexOf("lg:col-span-2")).toBeGreaterThan(out.indexOf("lg:grid-cols-2"));
  });
});
