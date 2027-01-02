import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TodayShareCard } from "@/components/share/TodayShareCard";
import { targetsOn } from "@/lib/checkin";
import { FAST_FOOD } from "@/lib/data/library";
import { mealPhotoSrc } from "@/lib/data/meals";
import { createDemoState } from "@/lib/demoSeed";
import { getMeal } from "@/lib/plan";
import {
  buildTodayShareData,
  isTodayShareHidden,
  renderShareCardBlob,
  shareOrDownloadBlob,
} from "@/lib/shareCard";
import type { AppState } from "@/lib/types";

const { toBlob } = vi.hoisted(() => ({
  toBlob: vi.fn(),
}));

vi.mock("html-to-image", () => ({ toBlob }));

const TODAY = "2027-01-07";
const PERSONAL_KEYS = [
  "weight",
  "weightKg",
  "startWeightKg",
  "goalWeightKg",
  "age",
  "email",
  "heightCm",
  "sex",
  "units",
  "profile",
  "logs",
];

function collectKeys(value: unknown, into = new Set<string>()): Set<string> {
  if (Array.isArray(value)) {
    for (const item of value) collectKeys(item, into);
    return into;
  }
  if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      into.add(key);
      collectKeys(child, into);
    }
  }
  return into;
}

function readyState(): AppState {
  return createDemoState(TODAY);
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  toBlob.mockReset();
});

describe("buildTodayShareData", () => {
  it("returns today's meals, protein floor, and step goal with a public ref URL", () => {
    const state = readyState();
    const data = buildTodayShareData(state, TODAY);
    const day = state.plan.find((d) => d.date === TODAY)!;
    const targets = targetsOn({ targets: state.targets!, adjustments: state.adjustments }, TODAY);

    expect(data.dayNumber).toBe(day.dayNumber);
    expect(data.proteinG).toBe(targets.proteinFloorG);
    expect(data.steps).toBe(targets.stepTarget);
    expect(data.refUrl).toMatch(/^https:\/\/easylean\.app\/\?ref=[a-zA-Z0-9_-]{1,64}$/);
    expect(data.meals).toHaveLength(day.meals.length);
    expect(data.meals.map((meal) => meal.slot)).toEqual(day.meals.map((meal) => meal.slot));
    expect(data.meals.map((meal) => meal.name)).toEqual(day.meals.map((meal) => getMeal(meal.mealId).name));
    for (const meal of data.meals) {
      const planned = day.meals.find((row) => row.slot === meal.slot)!;
      expect(meal.imageSrc).toBe(mealPhotoSrc(planned.mealId, "full") ?? undefined);
      if (meal.imageSrc) {
        expect(meal.imageSrc.startsWith("/meals/")).toBe(true);
        expect(meal.imageSrc.includes("/thumbs/")).toBe(false);
      }
    }
  });

  it("draws the icon of the meal, not an emoji, for a meal that has no photo", () => {
    const state = readyState();
    const recipe = {
      id: "cr-nophoto1",
      title: "Home skillet",
      slot: "dinner" as const,
      servings: 1,
      prepMinutes: 20,
      calories: 480,
      proteinG: 36,
      carbs: 40,
      fat: 15,
      fiber: 6,
      ingredients: [{ name: "rice", qty: 1, unit: "cup", aisle: "pantry_frozen" as const }],
      steps: ["Cook it."],
      source: "manual" as const,
      portionMultiplier: 1 as const,
      createdAt: "2026-12-01T00:00:00Z",
      updatedAt: "2026-12-01T00:00:00Z",
    };
    const plan = state.plan.map((d) => (d.date === TODAY ? { ...d, meals: d.meals.map((m) => (m.slot === "dinner" ? { ...m, mealId: recipe.id } : m)) } : d));
    const data = buildTodayShareData({ ...state, plan, customRecipes: [recipe] }, TODAY);
    expect(data.meals.find((meal) => meal.slot === "dinner")).toEqual({ slot: "dinner", name: recipe.title });
    const html = renderToStaticMarkup(createElement(TodayShareCard, { data }));
    expect(html).toContain("lucide-soup");
    expect(html).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it("draws a fork and knife for a meal eaten out, like the picture of the week's dinners", () => {
    const state = readyState();
    const order = FAST_FOOD[0];
    const plan = state.plan.map((d) => (d.date === TODAY ? { ...d, meals: d.meals.map((m) => (m.slot === "dinner" ? { ...m, fastFoodOrderId: order.id } : m)) } : d));
    const data = buildTodayShareData({ ...state, plan }, TODAY);
    expect(data.meals.find((meal) => meal.slot === "dinner")).toEqual({ slot: "dinner", name: `${order.chain}: ${order.order}`, out: true });
    const html = renderToStaticMarkup(createElement(TodayShareCard, { data }));
    expect(html).toContain("lucide-utensils");
    expect(html).not.toContain("lucide-soup");
  });

  it("omits weight and other personal keys from the share payload", () => {
    const state = readyState();
    const data = buildTodayShareData(state, TODAY);
    const keys = collectKeys(data);
    for (const key of PERSONAL_KEYS) expect(keys.has(key)).toBe(false);
    const json = JSON.stringify(data);
    expect(json).not.toMatch(/weight/i);
    expect(json).not.toMatch(/\bage\b/i);
    expect(json).not.toMatch(/email/i);
    expect(Object.keys(data).sort()).toEqual(["dayNumber", "meals", "proteinG", "refUrl", "steps"]);
  });
});

describe("isTodayShareHidden", () => {
  const visible = {
    pathname: "/today",
    demo: false,
    filming: false,
    onboarding: false,
    workoutActive: false,
  };

  it("hides on onboarding, mid-workout, demo, and film surfaces", () => {
    expect(isTodayShareHidden(visible)).toBe(false);
    expect(isTodayShareHidden({ ...visible, onboarding: true, pathname: "/onboarding" })).toBe(true);
    expect(isTodayShareHidden({ ...visible, workoutActive: true })).toBe(true);
    expect(isTodayShareHidden({ ...visible, demo: true })).toBe(true);
    expect(isTodayShareHidden({ ...visible, pathname: "/demo" })).toBe(true);
    expect(isTodayShareHidden({ ...visible, filming: true })).toBe(true);
    expect(isTodayShareHidden({ ...visible, pathname: "/film" })).toBe(true);
  });
});

describe("sharing the picture", () => {
  const node = { querySelectorAll: () => [] } as unknown as HTMLElement;
  const blob = new Blob(["png"], { type: "image/png" });

  function stubDom(nav: Record<string, unknown>) {
    const click = vi.fn();
    const link = { href: "", download: "", rel: "", click, remove: vi.fn() };
    vi.stubGlobal("window", {
      location: { href: "https://easylean.app/today", origin: "https://easylean.app" },
      setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms),
    });
    vi.stubGlobal("document", {
      createElement: () => link,
      body: { appendChild: vi.fn() },
    });
    vi.stubGlobal("navigator", nav);
    vi.stubGlobal("HTMLElement", class {});
    vi.stubGlobal("HTMLImageElement", class {});
    return { click, link };
  }

  it("renders twice and downloads when canShare is missing", async () => {
    vi.useFakeTimers();
    toBlob.mockResolvedValue(blob);
    const { click, link } = stubDom({ share: vi.fn() });
    const createObjectURL = vi.fn(() => "blob:share-card");
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", { createObjectURL, revokeObjectURL });

    const picture = (await renderShareCardBlob(node))!;
    await expect(shareOrDownloadBlob(picture, { text: "Today" })).resolves.toBe("downloaded");
    expect(toBlob).toHaveBeenCalledTimes(2);
    expect(toBlob.mock.calls[0]?.[1]).toMatchObject({ pixelRatio: 1, cacheBust: true });
    expect(click).toHaveBeenCalledTimes(1);
    expect(link.download).toBe("easylean-today.png");
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1000);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:share-card");
    vi.useRealTimers();
  });

  it("returns cancelled when the user dismisses the share sheet", async () => {
    const share = vi.fn(async () => {
      throw new DOMException("Share canceled", "AbortError");
    });
    stubDom({
      canShare: () => true,
      share,
    });

    await expect(shareOrDownloadBlob(blob)).resolves.toBe("cancelled");
    expect(share).toHaveBeenCalledTimes(1);
  });

  it("shares the cached blob without rendering again and omits url from the payload", async () => {
    const share = vi.fn(async () => undefined);
    stubDom({
      canShare: () => true,
      share,
    });

    await expect(shareOrDownloadBlob(blob, { text: "I didn't count a single calorie. https://easylean.app/?ref=abc" })).resolves.toBe(
      "shared",
    );
    expect(toBlob).not.toHaveBeenCalled();
    expect(share).toHaveBeenCalledTimes(1);
    const payload = (share.mock.calls as unknown as ShareData[][])[0]?.[0];
    expect(payload?.files).toHaveLength(1);
    expect(payload?.text).toContain("https://easylean.app/?ref=abc");
    expect(payload).not.toHaveProperty("url");
    expect(Object.keys(payload ?? {}).sort()).toEqual(["files", "text"]);
  });

  it("falls back to download when share throws NotAllowedError", async () => {
    vi.useFakeTimers();
    const { click } = stubDom({
      canShare: () => true,
      share: vi.fn(async () => {
        throw new DOMException("Must be handling a user gesture", "NotAllowedError");
      }),
    });
    const createObjectURL = vi.fn(() => "blob:share-card");
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", { createObjectURL, revokeObjectURL });

    await expect(shareOrDownloadBlob(blob, { text: "Today" })).resolves.toBe("downloaded");
    expect(toBlob).not.toHaveBeenCalled();
    expect(click).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it("pre-renders a blob from the card node", async () => {
    toBlob.mockResolvedValue(blob);
    stubDom({});
    await expect(renderShareCardBlob(node)).resolves.toBe(blob);
    expect(toBlob).toHaveBeenCalledTimes(2);
  });
});

describe("the picture library", () => {
  afterEach(() => vi.doUnmock("html-to-image"));

  it("is only fetched when a picture is made, and says so when it can't be", async () => {
    vi.resetModules();
    const asked = vi.fn();
    vi.doMock("html-to-image", () => {
      asked();
      throw new Error("no connection");
    });
    vi.stubGlobal("window", {});
    const shareCard = await import("@/lib/shareCard");
    expect(asked).not.toHaveBeenCalled();
    await expect(shareCard.renderShareCardBlob({} as HTMLElement)).rejects.toBeInstanceOf(shareCard.PictureLibraryError);
    expect(asked).toHaveBeenCalled();
  });
});
