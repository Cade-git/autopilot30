/** @vitest-environment happy-dom */
import { act, createElement, type ComponentType } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const app = vi.hoisted(() => ({
  state: null as unknown, today: "2027-01-05", checked: true, accountUser: "user-1" as string | null, consented: true as boolean | null, updateSettings: vi.fn(),
}));
const push = vi.hoisted(() => ({ iosHint: true }));
const nav = vi.hoisted(() => ({ pathname: "/today" }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.pathname, useRouter: () => ({}), useSearchParams: () => new URLSearchParams() }));
vi.mock("@/lib/store", () => ({ useApp: () => app, useSyncStatus: () => ({}) }));
vi.mock("@/components/settings/PushNotifications", () => ({
  usePush: () => ({ localOnly: false, chosen: false, prefs: { enabled: false, weekReady: false, weekReadyDay: 0 }, iosHint: push.iosHint, busy: false, subscribed: false, enablePush: async () => false }),
}));

import { HomeScreenGuide } from "@/components/pwa/HomeScreenGuide";
import { InstallProvider, useInstall } from "@/components/pwa/InstallProvider";
import { NextStepCard } from "@/components/today/NextStepCard";
import { INSTALL_ADDED_KEY, INSTALL_CARD_KEY, INSTALL_DISMISS_KEY, installCardFits, installCardOver, installPlace, type InstallPlace } from "@/lib/pwa";
import { emptyState } from "@/lib/state";
import { fromEntries, toEntries } from "@/lib/sync";
import type { AppState } from "@/lib/types";
import { PROMPT_SLOT_KEY } from "@/lib/ui/promptCoordinator";
import { person } from "./foodState";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ";
const IPAD = "Mozilla/5.0 (iPad; CPU OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) ";
const ANDROID = "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) ";
const SAFARI = IPHONE + "Version/26.0 Mobile/15E148 Safari/604.1";
const INSTAGRAM = IPHONE + "Mobile/15E148 Instagram 360.0.0.30.109";
const CHROME_ANDROID = ANDROID + "Chrome/143.0.0.0 Mobile Safari/537.36";

describe("which browser this is", () => {
  it.each<[string, string, InstallPlace]>([
    ["Safari on iOS 17", IPHONE.replace("18_7", "17_5") + "Version/17.5 Mobile/15E148 Safari/604.1", "iphone_safari"],
    ["Safari on iOS 26, which still names 18", SAFARI, "iphone_safari"],
    ["Chrome", IPHONE + "CriOS/143.0.7499.38 Mobile/15E148 Safari/604.1", "ios_chrome"],
    ["Firefox", IPHONE + "FxiOS/145.0 Mobile/15E148 Safari/605.1.15", "ios_browser"],
    ["Edge", IPHONE + "Version/18.0 EdgiOS/142.0 Mobile/15E148 Safari/604.1", "ios_browser"],
    ["DuckDuckGo", IPHONE + "Version/18.0 Mobile/15E148 DuckDuckGo/7 Safari/605.1.15", "ios_browser"],
    ["Instagram", INSTAGRAM, "ios_in_app"],
    ["TikTok", IPHONE + "Mobile/15E148 musical_ly_42.0 BytedanceWebview/d8a21c6", "ios_in_app"],
    ["Facebook", IPHONE + "Mobile/15E148 [FBAN/FBIOS;FBAV/490.0]", "ios_in_app"],
    ["an app that also names Safari", IPHONE + "Version/18.0 Mobile/15E148 Safari/604.1 [FBAN/FBIOS]", "ios_in_app"],
    ["an app without a name", IPHONE + "Mobile/15E148", "ios_in_app"],
    ["Instagram on an iPad", IPAD + "Mobile/15E148 Instagram 360.0", "ios_in_app"],
    ["Safari on an old iPad", IPAD + "Version/18.0 Mobile/15E148 Safari/604.1", "ipad_safari"],
    ["Chrome on an iPad", IPAD + "CriOS/143.0 Mobile/15E148 Safari/604.1", "ios_chrome"],
    ["Chrome on Android", CHROME_ANDROID, "android"],
    ["Samsung Internet", ANDROID + "SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36", "samsung"],
    ["Instagram on Android", ANDROID + "Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36 Instagram 360.0", "android_in_app"],
    ["any Android web view", ANDROID.replace("Pixel 9", "Pixel 9; wv") + "Version/4.0 Chrome/143.0 Mobile Safari/537.36", "android_in_app"],
    ["Windows", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36", "desktop"],
  ])("%s", (_, userAgent, place) => expect(installPlace(userAgent)).toBe(place));

  it("tells an iPad from a Mac by its touch screen", () => {
    expect(installPlace(MAC + "Version/26.0 Safari/605.1.15", "MacIntel", 5)).toBe("ipad_safari");
    expect(installPlace(MAC + "Version/26.0 Safari/605.1.15", "MacIntel", 0)).toBe("desktop");
  });

  it("offers the card on an iPhone, and on Android only with the browser's own question ready", () => {
    expect(installCardFits("iphone_safari", false)).toBe(true);
    expect(installCardFits("ios_in_app", false)).toBe(true);
    expect(installCardFits("android", false)).toBe(false);
    expect(installCardFits("samsung", true)).toBe(true);
    expect(installCardFits("desktop", true)).toBe(false);
  });
});

describe("when the card is over", () => {
  const box = (key?: string, value = "") => ({ getItem: (k: string) => (k === key ? value : null) });
  it("knows the old answer and the new one", () => {
    expect(installCardOver(box(), "2027-01-05")).toBe(false);
    expect(installCardOver(box(INSTALL_DISMISS_KEY, "1"), "2027-01-05")).toBe(true);
    expect(installCardOver(box(INSTALL_CARD_KEY, "closed"), "2027-01-05")).toBe(true);
  });
  it("gives an unanswered card its day and no more", () => {
    expect(installCardOver(box(INSTALL_CARD_KEY, "2027-01-05"), "2027-01-05")).toBe(false);
    expect(installCardOver(box(INSTALL_CARD_KEY, "2027-01-05"), "2027-01-06")).toBe(true);
  });
  it("works without storage", () => {
    expect(installCardOver(null, "2027-01-05")).toBe(false);
    expect(installCardOver({ getItem: () => { throw new Error("blocked"); } }, "2027-01-05")).toBe(false);
  });
});

let root: Root, host: HTMLDivElement;
/** The display-mode query, which a test can switch on. */
let standalone = false;
let displayChanged: (() => void)[] = [];

async function wait(ms = 0) {
  await act(async () => { await new Promise((done) => setTimeout(done, ms)); });
}
async function show(what: ReturnType<typeof createElement>) {
  await act(async () => root.render(what));
  await wait();
}
const button = (name: string) =>
  [...document.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === name);
async function tap(name: string) {
  const found = button(name);
  if (!found) throw new Error(`No button "${name}" in: ${document.body.textContent}`);
  await act(async () => found.click());
  await wait();
}
const words = () => document.body.textContent ?? "";
const sheet = () => document.querySelector("dialog");
async function opened() {
  await vi.waitFor(async () => { await wait(); expect(sheet()).not.toBeNull(); }, 10_000);
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  localStorage.clear();
  sessionStorage.clear();
  const state = person();
  Object.assign(app, { state, today: state.plan[3].date, accountUser: "user-1", consented: true });
  app.updateSettings.mockReset();
  nav.pathname = "/today";
  push.iosHint = true;
  standalone = false;
  displayChanged = [];
  vi.stubGlobal("matchMedia", (query: string) => ({
    get matches() { return query.includes("standalone") && standalone; },
    addEventListener: (_: string, changed: () => void) => void displayChanged.push(changed), removeEventListener: () => {},
  }));
  window.matchMedia = globalThis.matchMedia;
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const onPhone = (userAgent: string) => vi.spyOn(navigator, "userAgent", "get").mockReturnValue(userAgent);
/** What Progress and Settings do: a button only in a browser tab. */
function Manual() {
  const { installed, openGuide } = useInstall();
  return installed === false ? createElement("button", { onClick: () => openGuide() }, "Add to Home Screen") : null;
}
const page = () => createElement(InstallProvider, null, createElement(NextStepCard, { firstDayDone: true, onSeeWeek: undefined }), createElement(Manual));
/** Another page: the way in, and no card. */
const settings = () => createElement(InstallProvider, null, createElement(Manual));
const androidQuestion = (outcome: "accepted" | "dismissed") =>
  Object.assign(new Event("beforeinstallprompt"), { prompt: vi.fn(async () => {}), userChoice: Promise.resolve({ outcome }) });

describe("the card on Today", () => {
  it("offers the steps in Safari, and one tap closes it for good", async () => {
    onPhone(SAFARI);
    await show(page());
    expect(words()).toContain("Keep EasyLean close");
    expect(words()).toContain("Add it to your Home Screen and open your plan in one tap.");
    await tap("Dismiss Home Screen suggestion");
    expect(words()).not.toContain("Keep EasyLean close");
    expect(localStorage.getItem(INSTALL_CARD_KEY)).toBe("closed");
    expect(app.updateSettings).toHaveBeenCalledWith({ installBannerDismissed: true });
    expect(button("Add to Home Screen")).toBeTruthy(); // by choice, always
  });

  it.each<[string, () => void]>([
    ["the old banner on this phone", () => localStorage.setItem(INSTALL_DISMISS_KEY, "1")],
    ["an earlier card, which kept it in the saved settings", () => { app.state = { ...person(), settings: { ...person().settings, installBannerDismissed: true } }; }],
    ["the card", () => localStorage.setItem(INSTALL_CARD_KEY, "closed")],
  ])("never asks somebody who closed %s, and still opens from Settings", async (_, closed) => {
    closed();
    onPhone(SAFARI);
    await show(page());
    expect(words()).not.toContain("Keep EasyLean close");
    await tap("Add to Home Screen");
    await opened();
    expect(sheet()!.textContent).toContain("Open Share");
  });

  it("keeps the no on this device: the account never has it, so a second phone asks once itself", async () => {
    onPhone(SAFARI);
    const answered = person();
    answered.settings.installBannerDismissed = true;
    const account = toEntries(answered);
    app.state = fromEntries(account, answered); // this phone, after a sync
    await show(page());
    expect(words()).not.toContain("Keep EasyLean close");
    app.state = fromEntries(account, emptyState());
    expect((app.state as AppState).settings.installBannerDismissed).toBe(false);
    await show(page());
    expect(words()).toContain("Keep EasyLean close");
  });

  it("waits for a first day, an account and an answer to the consent question", async () => {
    onPhone(SAFARI);
    const first = person();
    for (const not of [{ today: first.plan[0].date, state: first }, { accountUser: null }, { consented: false }]) {
      const before = { ...app };
      Object.assign(app, not);
      await show(page());
      expect(words(), JSON.stringify(Object.keys(not))).not.toContain("Keep EasyLean close");
      Object.assign(app, before);
    }
    await show(page());
    expect(words()).toContain("Keep EasyLean close");
  });

  it("counts closing the steps as the answer, and going to another page as none", async () => {
    onPhone(SAFARI);
    await show(page());
    await tap("Show me how to add EasyLean to your Home Screen");
    await opened();
    nav.pathname = "/meals";
    await show(page());
    expect(sheet()).toBeNull();
    expect(localStorage.getItem(INSTALL_CARD_KEY)).not.toBe("closed");
    nav.pathname = "/today";
    await show(page());
    await tap("Show me how to add EasyLean to your Home Screen");
    await opened();
    await tap("Not now");
    expect(sheet()).toBeNull();
    expect(words()).not.toContain("Keep EasyLean close");
    expect(localStorage.getItem(INSTALL_CARD_KEY)).toBe("closed");
  });

  it("is over after Done, wherever the guide was opened", async () => {
    onPhone(SAFARI);
    nav.pathname = "/settings";
    await show(settings());
    await tap("Add to Home Screen");
    await opened();
    for (const next of ["Next", "Next", "Done"]) await tap(next);
    expect(sheet()).toBeNull();
    expect(localStorage.getItem(INSTALL_CARD_KEY)).toBe("closed");
    nav.pathname = "/today";
    sessionStorage.clear();
    localStorage.removeItem(PROMPT_SLOT_KEY); // another day
    await show(page());
    expect(words()).not.toContain("Keep EasyLean close");
  });

  it("does not follow a guide that was opened by hand and closed early, until another day", async () => {
    onPhone(SAFARI);
    nav.pathname = "/settings";
    await show(settings());
    await tap("Add to Home Screen");
    await opened();
    await tap("Not now");
    expect(localStorage.getItem(INSTALL_CARD_KEY)).toBeNull();
    nav.pathname = "/today";
    await show(page());
    expect(words()).not.toContain("Keep EasyLean close");

    await act(async () => root.unmount());
    root = createRoot(host);
    sessionStorage.clear();
    app.today = person().plan[4].date;
    await show(page());
    expect(words()).toContain("Keep EasyLean close");
  });

  it("sends an in-app browser to Safari first", async () => {
    onPhone(INSTAGRAM);
    await show(page());
    expect(words()).toContain("Open EasyLean in Safari to add it to your Home Screen.");
  });
});

describe("once it is on the Home Screen", () => {
  it("shows nothing in the installed app", async () => {
    onPhone(SAFARI);
    standalone = true;
    await show(page());
    expect(document.querySelectorAll("button")).toHaveLength(0);
  });
  it("goes away when the page turns into the app", async () => {
    onPhone(SAFARI);
    await show(page());
    await tap("Add to Home Screen");
    await opened();
    standalone = true;
    await act(async () => displayChanged.forEach((changed) => changed()));
    await wait();
    expect(document.querySelectorAll("button, dialog")).toHaveLength(0);
  });
  it("goes away after Android says it was added, also on the next visit, until it can be added again", async () => {
    onPhone(CHROME_ANDROID);
    await show(page());
    await act(async () => void window.dispatchEvent(androidQuestion("accepted")));
    await wait();
    expect(words()).toContain("Keep EasyLean close");
    await act(async () => void window.dispatchEvent(new Event("appinstalled")));
    expect(document.querySelectorAll("button")).toHaveLength(0);
    expect(localStorage.getItem(INSTALL_ADDED_KEY)).toBe("1");

    await act(async () => root.unmount());
    root = createRoot(host);
    await show(page());
    expect(document.querySelectorAll("button")).toHaveLength(0);
    // Chrome only sends this when the app is not installed.
    await act(async () => void window.dispatchEvent(androidQuestion("accepted")));
    await wait();
    expect(button("Add to Home Screen")).toBeTruthy();
    expect(words()).not.toContain("Keep EasyLean close");
  });
});

describe("Android's own question", () => {
  it("shows no card without it", async () => {
    onPhone(CHROME_ANDROID);
    await show(page());
    expect(words()).not.toContain("Keep EasyLean close");
  });
  it("is asked once, and a no is the answer", async () => {
    onPhone(CHROME_ANDROID);
    await show(page());
    const question = androidQuestion("dismissed");
    await act(async () => void window.dispatchEvent(question));
    await wait();
    const install = button("Install EasyLean")!;
    await act(async () => { install.click(); install.click(); });
    await wait();
    expect(question.prompt).toHaveBeenCalledTimes(1);
    expect(sheet()).toBeNull();
    expect(words()).not.toContain("Keep EasyLean close");
    expect(localStorage.getItem(INSTALL_CARD_KEY)).toBe("closed");
  });
});

describe("Android's question comes after the page, with reminders due too", () => {
  const REMINDERS = "Want to know what's for dinner before you're hungry?";
  const start = async () => {
    vi.useFakeTimers();
    await act(async () => root.render(page()));
    await later(0);
  };
  const later = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
  beforeEach(() => {
    onPhone(CHROME_ANDROID);
    push.iosHint = false;
    app.state = { ...person(), reviewSubmittedAt: "2027-01-05T08:00:00.000Z" }; // or the review question would go first
    vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "key");
    vi.stubGlobal("Notification", { permission: "default" });
    vi.stubGlobal("PushManager", class {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("waits for it, so the Home Screen card still goes first on its first day", async () => {
    await start();
    await later(1000);
    expect(words()).not.toContain(REMINDERS);
    await act(async () => void window.dispatchEvent(androidQuestion("accepted")));
    await later(0);
    expect(words()).toContain("Keep EasyLean close");
    expect(words()).not.toContain(REMINDERS);
  });
  it("stops waiting when it does not come", async () => {
    await start();
    await later(2900);
    expect(words()).not.toContain(REMINDERS);
    await later(200);
    expect(words()).toContain(REMINDERS);
  });
  it("does not hold up the others once the card is over", async () => {
    localStorage.setItem(INSTALL_CARD_KEY, "closed");
    await start();
    expect(words()).toContain(REMINDERS);
  });
  it("does not wait in a browser that never asks, like Firefox", async () => {
    let owner: object = window;
    while (!Object.hasOwn(owner, "onbeforeinstallprompt")) owner = Object.getPrototypeOf(owner);
    const property = Object.getOwnPropertyDescriptor(owner, "onbeforeinstallprompt")!;
    Reflect.deleteProperty(owner, "onbeforeinstallprompt");
    try {
      expect("onbeforeinstallprompt" in window).toBe(false);
      await start();
      expect(words()).toContain(REMINDERS);
    } finally {
      Object.defineProperty(owner, "onbeforeinstallprompt", property);
    }
  });
});

describe("the guide", () => {
  const Guide = HomeScreenGuide as ComponentType<{ place: InstallPlace; onClose: () => void }>;
  const open = async (place: InstallPlace) => {
    const onClose = vi.fn();
    await show(createElement(Guide, { place, onClose }));
    return onClose;
  };

  it("walks Safari through three steps and back, and moves the focus along", async () => {
    const onClose = await open("iphone_safari");
    expect(words()).toContain("Your day's plan is one tap away.");
    expect(words()).toContain("in Safari's toolbar. If you don't see it, tap");
    expect(words()).toContain("Toolbar hidden? Scroll up slightly to show it.");
    await tap("Next");
    expect(document.activeElement?.textContent).toBe("Step 2 of 3. Choose Add to Home Screen");
    expect(words()).toContain("Look under View More.");
    await tap("Previous step");
    expect(document.activeElement?.textContent).toBe("Step 1 of 3. Open Share");
    await tap("Next");
    await tap("Next");
    expect(words()).toContain("If you see Open as Web App, leave it on.");
    expect(onClose).not.toHaveBeenCalled();
    await tap("Done");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes with Not now, the X, the backdrop and Escape", async () => {
    for (const close of [
      () => button("Not now")!.click(),
      () => button("Close")!.click(),
      () => sheet()!.click(),
      () => void sheet()!.dispatchEvent(new Event("cancel", { cancelable: true })),
    ]) {
      const onClose = await open("iphone_safari");
      await act(async () => close());
      expect(onClose).toHaveBeenCalledTimes(1);
    }
  });

  it("names the right place for Share in each browser", async () => {
    await open("ios_chrome");
    expect(words()).toContain("at the end of the address bar");
    expect(words()).not.toContain("Safari's toolbar");
    await tap("Next");
    expect(words()).toContain("or open easylean.app in Safari.");
  });

  it("has steps for Samsung, other Android browsers and computers", async () => {
    await open("samsung");
    expect(words()).toContain("three lines");
    await open("android");
    expect(words()).toContain("Choose Install app or Add to Home screen.");
    await open("desktop");
    expect(words()).toContain("Add to Dock");
  });

  it("copies only the clean address in an in-app browser, and stays open", async () => {
    window.history.replaceState(null, "", "/today?token=secret");
    const writeText = vi.fn(async () => {});
    vi.spyOn(navigator, "clipboard", "get").mockReturnValue({ writeText } as unknown as Clipboard);
    const onClose = await open("ios_in_app");
    expect(words()).toContain("Finish adding EasyLean from Safari.");
    expect(words()).toContain("Open in external browser");
    expect(words()).toContain("You may need to sign in again with the same email. Your plan is in your account. Then choose Add to Home Screen in Settings.");
    await tap("Copy link");
    expect(writeText).toHaveBeenCalledWith("https://easylean.app/today");
    expect(button("Link copied")).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("is done once the link is copied, and only closed before that", async () => {
    vi.spyOn(navigator, "clipboard", "get").mockReturnValue({ writeText: async () => {} } as unknown as Clipboard);
    const onClose = vi.fn(), onDone = vi.fn();
    await show(createElement(HomeScreenGuide, { place: "ios_in_app", onClose, onDone }));
    await tap("Not now");
    expect([onClose.mock.calls.length, onDone.mock.calls.length]).toEqual([1, 0]);
    await tap("Copy link");
    await tap("Close");
    expect([onClose.mock.calls.length, onDone.mock.calls.length]).toEqual([1, 1]);
  });

  it("says what to type when the app blocks the clipboard", async () => {
    vi.spyOn(navigator, "clipboard", "get").mockReturnValue({ writeText: async () => { throw new Error("blocked"); } } as unknown as Clipboard);
    document.execCommand = vi.fn(() => false);
    await open("android_in_app");
    expect(words()).toContain("Open in your browser");
    await tap("Copy link");
    expect(document.querySelector("[role=status]")!.textContent).toBe("Couldn't copy. Type easylean.app into your browser.");
    expect(document.querySelector("textarea")).toBeNull();
  });
});
