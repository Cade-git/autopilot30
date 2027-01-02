/** @vitest-environment happy-dom */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const shown = vi.hoisted(() => ({ toasts: [] as string[], app: null as unknown }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/groceries",
  useRouter: () => ({ replace: () => {}, push: () => {}, prefetch: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/store", () => ({ useApp: () => shown.app }));
vi.mock("@/components/layout/AppScreen", () => ({
  AppScreen: ({ children }: { children: (state: unknown) => unknown }) => children((shown.app as { state: unknown }).state),
}));
vi.mock("@/components/ui/Toast", () => ({ useToast: () => (message: string) => shown.toasts.push(message) }));

import { weekShareText } from "@/components/groceries/qty";
import { saveSessionListMemory } from "@/components/groceries/listMemory";
import Groceries from "@/components/screens/Groceries";
import { addDays } from "@/lib/dates";
import { checkKey } from "@/lib/groceries";
import { groceryItems } from "@/lib/kitchen";
import { shareOrCopy } from "@/lib/sharePlan";
import type { AppState } from "@/lib/types";
import { person, START } from "./foodState";

const milk = { name: "2% milk", qty: 1, unit: "half gallon", checked: false };
const onions = { name: "Onions", qty: 2, unit: "count", checked: true };

describe("the text that is shared", () => {
  it("starts with the week and leaves out what is checked", () => {
    const text = weekShareText(1, [{ label: "Dairy & Eggs", items: [milk] }, { label: "Produce", items: [onions] }]);
    expect(text).toBe("Week 2 grocery list\n\nDairy & Eggs\n- 2% milk: ½ gallon");
  });
  it("says so when everything is checked", () => {
    const text = weekShareText(0, [{ label: "Produce", items: [onions] }]);
    expect(text).toBe("Week 1 grocery list\n\nEverything is checked off, so there's nothing left to buy.");
    expect(text).not.toMatch(/[\u2013\u2014]/);
  });
});

describe("the list once the 30 days are over", () => {
  let root: Root;
  afterEach(async () => {
    await act(async () => root?.unmount());
    document.body.innerHTML = "";
    window.sessionStorage.clear();
  });

  async function openWeeks(today: string) {
    window.history.replaceState(null, "", "/groceries");
    shown.app = { state: person(), today, watchHousehold: async () => null };
    root = createRoot(document.body.appendChild(document.createElement("div")));
    await act(async () => root.render(createElement(Groceries)));
    const pills = [...document.querySelectorAll<HTMLButtonElement>('[aria-label="Grocery week"] button')];
    return async (week: number) => {
      await act(async () => pills[week - 1].click());
      return document.body.textContent!;
    };
  }

  it("says nothing is left to buy on every week, and offers no week to go on to", async () => {
    const week = await openWeeks(addDays(START, 30));
    for (const n of [5, 1]) {
      const words = await week(n);
      expect(words).toContain("Nothing left to buy");
      expect(words).not.toMatch(/Your list builds itself|Open Week/);
    }
  });

  it("still sends Day 30 on to Week 5", async () => {
    const week = await openWeeks(addDays(START, 29));
    expect(await week(1)).toContain("Open Week 5");
  });
});

describe("the Share button", () => {
  let root: Root;
  const share = vi.fn<(data: { title: string; text: string }) => Promise<void>>();

  async function tapShare(groceryChecks: AppState["groceryChecks"], hide = false) {
    window.history.replaceState(null, "", "/groceries");
    if (hide) saveSessionListMemory({ today: START, week: 0, scroll: {}, hide: true });
    shown.app = { state: { ...person(), groceryChecks }, today: START, watchHousehold: async () => null };
    root = createRoot(document.body.appendChild(document.createElement("div")));
    await act(async () => root.render(createElement(Groceries)));
    await act(async () => document.querySelector<HTMLButtonElement>('[aria-label="Copy / Share list"]')!.click());
  }

  beforeEach(() => {
    shown.toasts.length = 0;
    share.mockReset().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { ...navigator, share });
  });
  afterEach(async () => {
    await act(async () => root?.unmount());
    document.body.innerHTML = "";
    window.sessionStorage.clear();
    vi.unstubAllGlobals();
  });

  const rows = groceryItems(person(), 0, START);

  it("sends only what is left, with the checked rows on screen", async () => {
    const [first, ...rest] = rows;
    await tapShare({ [checkKey(0, first.key)]: true });
    const { text, title } = share.mock.calls[0][0];
    expect(title).toBe("Week 1 grocery list");
    expect(text.startsWith("Week 1 grocery list\n\n")).toBe(true);
    expect(text).not.toContain(`- ${first.name}:`);
    for (const row of rest) expect(text).toContain(`- ${row.name}:`);
    expect(shown.toasts).toEqual(["List shared."]);
  });

  it("sends one friendly line when everything is checked, hidden or not", async () => {
    await tapShare(Object.fromEntries(rows.map((row) => [checkKey(0, row.key), true])), true);
    expect(document.body.textContent).toContain("Show checked items");
    expect(share.mock.calls[0][0].text).toBe("Week 1 grocery list\n\nEverything is checked off, so there's nothing left to buy.");
  });

  it("says nothing when the share sheet is closed", async () => {
    share.mockRejectedValue(new DOMException("closed", "AbortError"));
    await tapShare({});
    expect(shown.toasts).toEqual([]);
  });

  it("still says so when neither sharing nor copying works", async () => {
    vi.stubGlobal("navigator", {});
    expect(await shareOrCopy("list")).toBe("failed");
  });
});
