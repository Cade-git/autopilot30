/** @vitest-environment happy-dom */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/today",
  useRouter: () => ({ replace: () => {}, push: () => {}, prefetch: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));

import { OwnerCheckRetry } from "@/components/layout/OwnerCheckRetry";
import { STORAGE_KEY } from "@/lib/config";
import { getMeal } from "@/lib/plan";
import { AppProvider, useApp } from "@/lib/store";
import { toEntries } from "@/lib/sync";
import type { AppState } from "@/lib/types";
import { person } from "./foodState";

const A = "11111111-1111-4111-8111-111111111111";
const HOLD = "easylean:who";

function savedPlan(): { state: AppState; meal: string; weight: string } {
  const state = person();
  const meal = getMeal(state.plan[0].meals[0].mealId).name;
  const weight = "81.6";
  state.logs = { ...state.logs, [state.plan[0].date]: { date: state.plan[0].date, stepsDone: false, weightKg: 81.6 } };
  return { state, meal, weight };
}

function putCopy(state: AppState) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, sync: { user: A, rev: 4, saved: toEntries(state) } }));
}

function Probe() {
  const { state } = useApp();
  const meal = state?.plan[0] ? getMeal(state.plan[0].meals[0].mealId).name : "";
  const weight = state ? Object.values(state.logs).find((log) => log.weightKg)?.weightKg : undefined;
  return createElement("div", { "data-probe": "1" }, meal, weight != null ? ` ${weight}` : "", state ? " plan-open" : " plan-hidden");
}

let root: Root | null = null;
let host: HTMLDivElement | null = null;

async function mount() {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(
      createElement(
        AppProvider,
        null,
        createElement(OwnerCheckRetry),
        createElement(Probe),
      ),
    );
  });
}

async function flush(ms = 0) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

const page = () => host?.textContent ?? "";
const hidden = (meal: string, weight: string) => {
  expect(page()).not.toContain(meal);
  expect(page()).not.toContain(weight);
  expect(page()).toContain("plan-hidden");
  expect(window.sessionStorage.getItem(HOLD)).toBe("1");
};

beforeEach(() => {
  vi.useFakeTimers();
  window.localStorage.clear();
  window.sessionStorage.clear();
  document.body.innerHTML = "";
  vi.stubGlobal("navigator", { ...navigator, onLine: true });
});

afterEach(async () => {
  await act(async () => {
    root?.unmount();
  });
  root = null;
  host = null;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("after a Google sign-in on a shared phone", () => {
  it("never draws the last person's plan while /api/access is still hanging", async () => {
    const { state, meal, weight } = savedPlan();
    putCopy(state);
    window.sessionStorage.setItem(HOLD, "1");
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    await mount();
    await flush(20_000);
    hidden(meal, weight);
    expect(page()).not.toContain("Couldn't check who is signed in. Try again.");
  });

  it("keeps the last person's plan hidden when /api/access returns 503, and offers Try again", async () => {
    const { state, meal, weight } = savedPlan();
    putCopy(state);
    window.sessionStorage.setItem(HOLD, "1");
    vi.stubGlobal("fetch", vi.fn(async (url: string | URL | Request) => {
      if (String(url).includes("/api/access")) return new Response("no", { status: 503 });
      return new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } });
    }));
    await mount();
    await flush(2_000);
    hidden(meal, weight);
    expect(page()).toContain("Couldn't check who is signed in. Try again.");
    const button = [...host!.querySelectorAll("button")].find((el) => el.textContent === "Try again");
    expect(button).toBeTruthy();
    expect(button!.className).toMatch(/min-h-\[44px\]|min-h-11/);
  });

  it("keeps the last person's plan hidden when /api/access returns nothing, and offers Try again", async () => {
    const { state, meal, weight } = savedPlan();
    putCopy(state);
    window.sessionStorage.setItem(HOLD, "1");
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new Error("offline");
    }));
    await mount();
    await flush(2_000);
    hidden(meal, weight);
    expect(page()).toContain("Couldn't check who is signed in. Try again.");
    expect([...host!.querySelectorAll("button")].some((el) => el.textContent === "Try again")).toBe(true);
  });

  it("draws the plan and clears the hold when /api/access answers for the same person", async () => {
    const { state, meal, weight } = savedPlan();
    putCopy(state);
    window.sessionStorage.setItem(HOLD, "1");
    vi.stubGlobal("fetch", vi.fn(async (url: string | URL | Request) => {
      const path = String(url);
      if (path.includes("/api/access")) {
        return Response.json({ paid: true, user: A, email: "a@example.com", consented: true, currentConsent: true });
      }
      if (path.includes("/api/sync")) return Response.json({ rev: 4, entries: {} });
      if (path.includes("/api/library")) return new Response(null, { status: 204 });
      return Response.json({});
    }));
    await mount();
    await flush(2_000);
    expect(page()).toContain(meal);
    expect(page()).toContain(weight);
    expect(page()).toContain("plan-open");
    expect(window.sessionStorage.getItem(HOLD)).toBeNull();
    expect(page()).not.toContain("Couldn't check who is signed in. Try again.");
  });
});

describe("a normal reopen with no sign-in hold", () => {
  it("still draws the local plan when the phone is offline", async () => {
    const { state, meal, weight } = savedPlan();
    putCopy(state);
    vi.stubGlobal("navigator", { ...navigator, onLine: false });
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new Error("offline");
    }));
    await mount();
    await flush(2_000);
    expect(page()).toContain(meal);
    expect(page()).toContain(weight);
    expect(page()).toContain("plan-open");
    expect(window.sessionStorage.getItem(HOLD)).toBeNull();
    expect(page()).not.toContain("Couldn't check who is signed in. Try again.");
  });
});
