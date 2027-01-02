/** @vitest-environment happy-dom */
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const world = vi.hoisted(() => ({ app: {} as Record<string, unknown>, toasts: [] as string[] }));
vi.mock("@/lib/store", () => ({ useApp: () => world.app, useSyncStatus: () => ({ lastSyncedAt: null, syncPending: false }) }));
vi.mock("next/navigation", () => ({ usePathname: () => "/settings", useRouter: () => ({ push() {}, replace() {} }) }));
vi.mock("@/components/layout/AppScreen", () => ({ AppScreen: ({ children }: { children: (state: unknown) => ReactNode }) => children(world.app.state) }));
vi.mock("@/components/ui/Toast", async (original) => ({ ...(await original<object>()), useToast: () => (message: string) => world.toasts.push(message) }));
vi.mock("@/components/food/FoodPrefEditor", () => ({ FoodPrefEditor: () => null }));
vi.mock("@/components/settings/PushNotifications", () => ({ PushNotifications: () => null }));

import SettingsPage from "@/app/settings/page";
import { AccountActions } from "@/components/account/AccountActions";
import { SubscriptionCard } from "@/components/account/SubscriptionCard";
import { QuietHours } from "@/components/settings/PushChoices";
import { NO_CONNECTION } from "@/components/ui/Toast";
import { DEFAULT_PUSH_PREFERENCES } from "@/lib/logic/pushSchedule";
import { FREE_PLAN } from "@/lib/subscription";
import { person, START } from "./foodState";

let root: Root;
const text = () => document.body.textContent ?? "";
const button = (name: string) => [...document.querySelectorAll<HTMLButtonElement>("button")].find((el) => el.textContent?.trim().startsWith(name));
const tap = (name: string) => act(async () => button(name)!.click());
const field = (label: string) => {
  const id = [...document.querySelectorAll("label")].find((el) => el.textContent === label)!.htmlFor;
  return document.getElementById(id) as HTMLInputElement;
};
/** One change of the whole value, the way a keyboard or a paste makes it. */
const fill = (input: HTMLInputElement, value: string) => act(async () => {
  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!.call(input, value);
  input.dispatchEvent(new window.Event("input", { bubbles: true }));
});
const type = async (input: HTMLInputElement, keys: string) => {
  await fill(input, "");
  for (const key of keys) await fill(input, input.value + key);
};
const show = (node: ReactNode) => act(async () => root.render(node));
/** An answer that is still on its way, and the function that brings it. */
function later<T>() {
  let bring!: (value: T) => void;
  const answer = new Promise<T>((done) => { bring = done; });
  return { answer, bring: (value: T) => act(async () => bring(value)) };
}

beforeEach(() => {
  world.toasts.length = 0;
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  world.app = { state: person(), today: START, checked: true, sessionKnown: true, accountEmail: "sam@example.com", accountUser: "user-1", setWaterPrefs: vi.fn(), updatePlanSettings: vi.fn(async () => null) };
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
  root = createRoot(document.body.appendChild(document.createElement("div")));
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

describe("Edit your plan", () => {
  const open = async () => {
    await show(createElement(SettingsPage));
    await tap("Plan & Targets");
    await tap("Step goal");
  };

  it("reads 10,000 steps as ten thousand, and says which goals are allowed", async () => {
    await open();
    expect(text()).toContain("Step goals stay between 6,000 and 12,000.");
    await fill(field("Step goal"), "10,000");
    expect(text()).toContain("10,000 steps");
    await tap("Save plan");
    expect(world.app.updatePlanSettings).toHaveBeenCalledWith(expect.objectContaining({ dailyStepTarget: 10_000 }));
    expect(world.toasts).toEqual(["Saved · Plan updated"]);
  });

  it("says a save failed inside the open sheet, and in a toast once the sheet is closed", async () => {
    const first = later<string>();
    world.app.updatePlanSettings = vi.fn(() => first.answer);
    await open();
    await tap("Save plan");
    expect(button("Saving…")?.disabled).toBe(true);
    await first.bring("offline");
    expect(document.querySelector("dialog [role=alert]")?.textContent).toBe(NO_CONNECTION);
    expect(world.toasts).toEqual([]);

    const second = later<string>();
    world.app.updatePlanSettings = vi.fn(() => second.answer);
    await tap("Save plan");
    await act(async () => document.querySelector<HTMLButtonElement>('dialog [aria-label="Close"]')!.click());
    expect(document.querySelector("dialog")).toBeNull();
    await second.bring("offline");
    expect(world.toasts).toEqual([NO_CONNECTION]);
  });
});

describe("the water target", () => {
  const open = async (waterUnit: "oz" | "cups") => {
    world.app.state = { ...person(), waterUnit };
    await show(createElement(SettingsPage));
    await tap("Water & Workouts");
  };

  it("keeps what is typed in cups, with a point or a comma, and saves whole cups", async () => {
    await open("cups");
    await type(field("Daily target"), "9,5");
    expect(field("Daily target").value).toBe("9,5");
    await type(field("Daily target"), "9.5");
    expect(field("Daily target").value).toBe("9.5");
    await tap("Save target");
    expect(world.app.setWaterPrefs).toHaveBeenLastCalledWith({ waterTargetOz: 80 });
    expect(field("Daily target").value).toBe("10");
  });

  it("can be emptied, and keeps a number that is not saved yet when the unit changes", async () => {
    await open("oz");
    await fill(field("Daily target"), "");
    expect(field("Daily target").value).toBe("");
    await fill(field("Daily target"), "96");
    world.app = { ...world.app, state: { ...(world.app.state as object), waterUnit: "cups" } };
    await tap("cups");
    await show(createElement(SettingsPage));
    expect(field("Daily target").value).toBe("12");
  });

  it("shows what was typed in the new unit when another device changes the unit", async () => {
    await open("oz");
    await type(field("Daily target"), "96");
    world.app = { ...world.app, state: { ...(world.app.state as object), waterUnit: "cups" } };
    await show(createElement(SettingsPage));
    expect(field("Daily target").value).toBe("12");
    await tap("Save target");
    expect(world.app.setWaterPrefs).toHaveBeenLastCalledWith({ waterTargetOz: 96 });
    expect(field("Daily target").value).toBe("12");
  });

  it("suggests an amount in the unit that is chosen", async () => {
    await open("cups");
    expect(text()).toMatch(/Suggested \d+ cups from your weight/);
    await act(async () => root.unmount());
    root = createRoot(document.body.appendChild(document.createElement("div")));
    await open("oz");
    expect(text()).toMatch(/Suggested \d+ oz from your weight/);
  });
});

describe("Settings without an answer from the server", () => {
  const pulsing = () => document.querySelectorAll(".animate-pulse").length;

  it("holds the account rows only while the server is being asked, then names them", async () => {
    world.app = { ...world.app, sessionKnown: false, checked: false, accountEmail: null };
    await show(createElement(SettingsPage));
    expect(pulsing()).toBe(4);
    expect(text()).not.toContain("Try later");

    world.app = { ...world.app, checked: true };
    await show(createElement(SettingsPage));
    expect(pulsing()).toBe(0);
    for (const row of ["Download my data", "Set or change password", "Delete my account"]) expect(text()).toContain(`${row}Try later`);
    expect(text()).toContain("Your account");

    world.app = { ...world.app, sessionKnown: true, accountEmail: "sam@example.com" };
    await show(createElement(SettingsPage));
    expect(text()).not.toContain("Try later");
    expect(button("Download my data")).toBeTruthy();
  });

  it("loads the subscription by itself once the phone is back online", async () => {
    await show(createElement(SubscriptionCard));
    expect(text()).toContain("We couldn't load your plan.");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ kind: "free", ended: false }), { status: 200 })));
    await act(async () => { window.dispatchEvent(new window.Event("online")); });
    await vi.waitFor(() => expect(text()).toContain(FREE_PLAN));
    expect(text()).not.toContain("We couldn't load your plan.");
  });
});

describe("quiet hours", () => {
  it("stay on while a time is cleared or half typed, and take a whole one", async () => {
    const onChange = vi.fn();
    await show(createElement(QuietHours, { prefs: { ...DEFAULT_PUSH_PREFERENCES, quietStart: "21:00", quietEnd: "07:00" }, onChange }));
    const [from, to] = document.querySelectorAll<HTMLInputElement>('input[type="time"]');
    await fill(from, "");
    await fill(to, "");
    expect(onChange).not.toHaveBeenCalled();
    await fill(from, "22:30");
    expect(onChange).toHaveBeenLastCalledWith({ quietStart: "22:30", quietEnd: "07:00" });
    await fill(to, "06:15");
    expect(onChange).toHaveBeenLastCalledWith({ quietStart: "21:00", quietEnd: "06:15" });
  });
});

describe("signing out", () => {
  it("says it is working, and offers it again when it did not go through", async () => {
    const out = later<string>();
    world.app.signOut = vi.fn(() => out.answer);
    await show(createElement(AccountActions, { showDelete: false }));
    await tap("Sign out");
    expect(text()).toBe("Signing out…");
    await out.bring("offline");
    expect(text()).toBe("Sign out");
    expect(world.toasts).toEqual([NO_CONNECTION]);
  });
});
