/** @vitest-environment happy-dom */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let address = "/today";
vi.mock("next/navigation", () => ({
  usePathname: () => address,
  useRouter: () => ({ replace: () => {}, push: () => {}, prefetch: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));

import { OwnerCheckRetry } from "@/components/layout/OwnerCheckRetry";
import { saveSessionListMemory } from "@/components/groceries/listMemory";
import { LIST_MEMORY_KEY, STORAGE_KEY } from "@/lib/config";
import { deviceOwner, KEPT_PREFIX } from "@/lib/deviceOwner";
import { markFoodPrefPlanPending } from "@/lib/logic/foodPrefPlan";
import { getMeal } from "@/lib/plan";
import { readSaved } from "@/lib/storage/localStorageAdapter";
import { emptyState } from "@/lib/state";
import { AppProvider, useApp, useSyncStatus } from "@/lib/store";
import { toEntries } from "@/lib/sync";
import type { AppState } from "@/lib/types";
import { person } from "./foodState";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const WEIGHT = 81.6;
type Answer = () => Promise<Response>;
const signedIn: Answer = async () => Response.json({ paid: true, user: A, email: "a@example.com", consented: true, currentConsent: true });
const signedOut: Answer = async () => Response.json({ paid: false, user: null, email: null, consented: false, currentConsent: false });
const never: Answer = () => new Promise(() => {});
const noNetwork: Answer = async () => { throw new Error("no connection"); };

type Seen = ReturnType<typeof useApp> & ReturnType<typeof useSyncStatus>;
let app: Seen;
/** Every time the app drew somebody's plan, in order. */
let drawn: string[] = [];
const see = (now: Seen, meal: string | null) => {
  app = now;
  if (meal) drawn.push(meal);
};
function Probe({ seen }: { seen: typeof see }) {
  const store = useApp();
  const now = { ...store, ...useSyncStatus() };
  const first = now.state?.plan[0];
  seen(now, first ? getMeal(first.meals[0].mealId).name : null);
  return createElement("div", null, first ? "plan-open" : "plan-hidden");
}

let root: Root | null = null;
let host: HTMLDivElement;
let asked: string[] = [];
let syncs: { changes: Record<string, unknown> }[] = [];

/** Opens the app on a phone that holds A's plan. `unsaved`: with a weigh-in the account doesn't have yet. */
async function open(access: Answer, { onLine = true, unsaved = false, mark = {} as object, plan = (async () => Response.json({})) as Answer } = {}) {
  const synced = person() as AppState;
  const date = synced.plan[0].date;
  const state = unsaved ? { ...synced, logs: { ...synced.logs, [date]: { date, stepsDone: false, weightKg: WEIGHT } } } : synced;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, sync: { user: A, rev: 4, saved: toEntries(synced), ...mark } }));
  await mount(access, onLine, plan);
  return { date };
}

async function mount(access: Answer, onLine: boolean, plan: Answer) {
  vi.stubGlobal("navigator", { ...navigator, onLine });
  vi.stubGlobal("fetch", vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const path = String(url);
    asked.push(path);
    if (!onLine) throw new Error("offline");
    if (path.includes("/api/plan")) return plan();
    if (path.includes("/api/access")) return access();
    if (path.includes("/api/sync")) {
      syncs.push(JSON.parse(String(init?.body)) as (typeof syncs)[number]);
      return Response.json({ rev: 5, entries: {} });
    }
    if (path.includes("/api/library")) return new Response(null, { status: 204 });
    return Response.json({});
  }));
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root!.render(createElement(AppProvider, null, createElement(OwnerCheckRetry), createElement(Probe, { seen: see }))));
}

/** The person switches back to the app. */
const comeBack = async () => {
  await act(async () => void document.dispatchEvent(new Event("visibilitychange")));
  await flush(1_500);
};
const flush = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const button = (label: string) => [...host.querySelectorAll("button")].find((el) => el.textContent === label);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "requestAnimationFrame", "cancelAnimationFrame"] });
  window.localStorage.clear();
  window.sessionStorage.clear();
  drawn = [];
  syncs = [];
  asked = [];
  address = "/today";
});
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("opening the app on a phone that holds somebody's plan", () => {
  it("never draws a plan whose sign-in was ended from another device, not for one frame", async () => {
    await open(signedOut, { unsaved: true });
    await flush(6_000);
    expect(app.sessionKnown).toBe(true);
    expect(drawn).toEqual([]);
    expect(host.textContent).not.toContain("Open my saved plan");
  });

  it("leaves that copy as it is, and opens it again when they sign back in on the same page", async () => {
    let who: Answer = signedOut;
    const { date } = await open(() => who(), { unsaved: true });
    await flush(1_000);
    expect(app.state).toEqual(emptyState());
    expect(deviceOwner()).toBe(A);
    expect(readSaved(window.localStorage.getItem(STORAGE_KEY)!)?.state.logs[date]?.weightKg).toBe(WEIGHT);
    expect(syncs).toEqual([]);
    who = signedIn;
    await comeBack();
    expect(drawn.length).toBeGreaterThan(0);
    expect(app.state?.logs[date]?.weightKg).toBe(WEIGHT);
    expect(syncs.flatMap((sync) => Object.keys(sync.changes))).toContain(`log:${date}:weightKg`);
  });

  it("gives the next person who signs in nothing of it, and keeps what was not saved for its owner", async () => {
    let who: Answer = signedOut;
    await open(() => who(), { unsaved: true });
    await flush(1_000);
    who = async () => Response.json({ paid: true, user: B, email: "b@example.com", consented: true, currentConsent: true });
    await comeBack();
    expect(drawn).toEqual([]);
    expect(app.state?.profile).toBeNull();
    expect(syncs.every((sync) => !Object.keys(sync.changes).some((key) => key.startsWith("log:") || key === "plan"))).toBe(true);
    expect(window.localStorage.getItem(KEPT_PREFIX + A)).toContain(String(WEIGHT));
  });

  it("builds a quiz taken by somebody else on nothing of that person, and does not file it under their account", async () => {
    await open(signedOut, { unsaved: true });
    await flush(1_000);
    const { id: _id, startDate: _start, createdAt: _created, ...answers } = person({ style: "vegetarian" }).profile!;
    let failure: string | null = null;
    await act(async () => { failure = await app.completeQuiz(answers, false); });
    expect(failure).toBeNull();
    expect(app.state?.profile?.dietPreference).toBe("vegetarian");
    expect(app.state?.logs).toEqual({});
    expect(deviceOwner()).toBeNull();
    expect(window.localStorage.getItem(KEPT_PREFIX + A)).toContain(String(WEIGHT));
  });

  it("drops a plan that was asked for before the phone went to another account", async () => {
    let who: Answer = signedIn;
    let plan = (_: Response) => {};
    await open(() => who(), { plan: () => new Promise((done) => { plan = done; }) });
    await flush(1_500);
    let failure: string | null = null;
    const asked = app.updatePlanSettings({ goalWeightKg: 70 }).then((result) => { failure = result; });
    await flush(10);
    who = async () => Response.json({ paid: true, user: B, email: "b@example.com", consented: true, currentConsent: true });
    await comeBack();
    expect(app.state?.profile).toBeNull();
    const made = person() as AppState;
    plan(Response.json({ targets: made.targets, plan: made.plan }));
    await act(async () => asked);
    expect(failure).toBe("offline");
    expect(app.state?.profile).toBeNull();
  });

  it("does not take up a food change of the last person while it is not known who is here", async () => {
    window.localStorage.setItem("easylean:who", "1");
    await open(never, { plan: async () => Response.json({}) });
    markFoodPrefPlanPending({ likes: [], dislikes: ["beef"] }, A);
    await comeBack();
    expect(drawn).toEqual([]);
    expect(asked.filter((path) => path.includes("/api/plan"))).toEqual([]);
  });

  it("waits for the last of two checks: the first one failing draws nothing", async () => {
    const answers: ((r: Answer) => void)[] = [];
    await open(() => new Promise((done, fail) => answers.push((r) => void r().then(done, fail))));
    await comeBack();
    expect(answers).toHaveLength(2);
    await act(async () => answers[0](noNetwork));
    await flush(10);
    expect(drawn).toEqual([]);
    await act(async () => answers[1](signedOut));
    await flush(10);
    expect(drawn).toEqual([]);
    expect(app.sessionKnown).toBe(true);
  });

  it("draws it as soon as the server says it is still them", async () => {
    await open(signedIn);
    await flush(20);
    expect(drawn.length).toBeGreaterThan(0);
    expect(app.holdingOwner).toBe(false);
  });

  it("draws it at once without a connection", async () => {
    await open(never, { onLine: false });
    expect(host.textContent).toContain("plan-open");
  });

  it("draws it when the server can't be reached, or is down", async () => {
    await open(noNetwork);
    await flush(20);
    expect(host.textContent).toContain("plan-open");
    await act(async () => root?.unmount());
    drawn = [];
    await open(async () => new Response("no", { status: 503 }));
    await flush(20);
    expect(host.textContent).toContain("plan-open");
  });

  it("waits on a slow connection, and after four seconds lets the person open it", async () => {
    await open(never);
    await flush(3_900);
    expect(drawn).toEqual([]);
    expect(button("Open my saved plan")).toBeUndefined();
    await flush(200);
    expect(drawn).toEqual([]);
    const open4 = button("Open my saved plan")!;
    expect(open4.className).toContain("min-h-[44px]");
    await act(async () => open4.click());
    expect(host.textContent).toContain("plan-open");
    expect(host.textContent).not.toContain("slow");
  });

  it("offers that only where the plan opens, not on the sign-in page", async () => {
    address = "/signin";
    await open(never);
    await flush(5_000);
    expect(button("Open my saved plan")).toBeUndefined();
  });

  it("opens it when the connection drops while waiting", async () => {
    await open(never);
    await flush(500);
    expect(drawn).toEqual([]);
    await act(async () => void window.dispatchEvent(new Event("offline")));
    expect(host.textContent).toContain("plan-open");
  });
});

describe("signing out", () => {
  it("leaves nothing of the person on the phone, also after the screens have saved as the page closes", async () => {
    const today = "2027-01-01";
    await open(signedIn);
    await flush(1_500);
    window.addEventListener("pagehide", () => saveSessionListMemory({ today, week: 1, scroll: { 1: 300 } }), { once: true });
    window.localStorage.setItem("easylean:saved-tabs", "{}");
    window.localStorage.setItem("easylean:utm_source", "friend");
    await act(async () => void (await app.signOut(false)));
    expect(window.localStorage.getItem("easylean:saved-tabs")).toBeNull();
    saveSessionListMemory({ today, week: 2, scroll: {} });
    window.dispatchEvent(new Event("pagehide"));
    expect(window.sessionStorage.getItem(LIST_MEMORY_KEY)).toBeNull();
    expect({ ...window.localStorage }).toEqual(expect.objectContaining({ "easylean:utm_source": "friend" }));
    expect(JSON.stringify({ ...window.localStorage })).not.toContain(A);
  });
});

describe("when the last sync was", () => {
  it("is still known after the app was closed, and never invented", async () => {
    await open(signedIn, { mark: { lastSyncedAt: "2026-12-31T08:00:00.000Z" }, onLine: false });
    expect(app.lastSyncedAt).toBe("2026-12-31T08:00:00.000Z");
    expect(app.syncPending).toBe(false);
    await act(async () => root?.unmount());
    await open(signedIn, { onLine: false });
    expect(app.lastSyncedAt).toBeNull();
    await act(async () => root?.unmount());
    // Damaged: the time goes, but never the note of whose copy this is.
    await open(signedIn, { mark: { lastSyncedAt: 5 }, onLine: false });
    expect(app.lastSyncedAt).toBeNull();
    expect(deviceOwner()).toBe(A);
  });

  it("is written down by a sync that finished, and an entry that can never be sent does not hold that up", async () => {
    const { date } = await open(signedIn, { unsaved: true, mark: { saved: { ...toEntries(person() as AppState), "bogus:key": { unsure: true } } } });
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    await flush(3_000);
    expect(syncs.flatMap((s) => Object.keys(s.changes))).toContain(`log:${date}:weightKg`);
    expect(syncs.flatMap((s) => Object.keys(s.changes))).not.toContain("bogus:key");
    expect(app.syncPending).toBe(false);
    const saved = readSaved(window.localStorage.getItem(STORAGE_KEY)!)!;
    expect(saved.sync?.lastSyncedAt).toBe(app.lastSyncedAt);
    expect(app.lastSyncedAt).toBeTruthy();
    expect("bogus:key" in saved.sync!.saved).toBe(false);
    expect(saved.state.logs[date]?.weightKg).toBe(WEIGHT);
    quiet.mockRestore();
  });
});
