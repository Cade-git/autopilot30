import { afterEach, describe, expect, it, vi } from "vitest";
import { targetsOn } from "@/lib/checkin";
import { mealPhotoSrc } from "@/lib/data/meals";
import { createDemoState } from "@/lib/demoSeed";
import { getMeal } from "@/lib/plan";
import {
  SHARE_REF_URL_PATTERN,
  buildTodayShareData,
  isTodayShareHidden,
  shareCardImage,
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
    expect(data.refUrl).toMatch(SHARE_REF_URL_PATTERN);
    expect(data.meals).toHaveLength(day.meals.length);
    expect(data.meals.map((meal) => meal.slot)).toEqual(day.meals.map((meal) => meal.slot));
    expect(data.meals.map((meal) => meal.name)).toEqual(day.meals.map((meal) => getMeal(meal.mealId).name));
    for (const meal of data.meals) {
      const planned = day.meals.find((row) => row.slot === meal.slot)!;
      expect(meal.imageSrc).toBe(mealPhotoSrc(planned.mealId) ?? undefined);
      if (meal.imageSrc) expect(meal.imageSrc.startsWith("/meals/")).toBe(true);
    }
  });

  it("omits weight and other personal keys from the share payload", () => {
    const state = readyState();
    const data = buildTodayShareData(state, TODAY);
    const keys = collectKeys(data);
    for (const key of PERSONAL_KEYS) expect(keys.has(key)).toBe(false);
    const json = JSON.stringify(data);
    expect(json).not.toMatch(/weight/i);
    expect(json).not.toMatch(/\bage\b/i);
    expect(json).not.toContain(String(state.profile!.age));
    expect(json).not.toContain(String(Math.round(state.profile!.startWeightKg)));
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

describe("shareCardImage", () => {
  const node = {} as HTMLElement;
  const blob = new Blob(["png"], { type: "image/png" });

  function stubDom(nav: Record<string, unknown>) {
    const click = vi.fn();
    const link = { href: "", download: "", rel: "", click, remove: vi.fn() };
    vi.stubGlobal("window", { location: { href: "https://easylean.app/today", origin: "https://easylean.app" } });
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
    toBlob.mockResolvedValue(blob);
    const { click, link } = stubDom({ share: vi.fn() });
    const createObjectURL = vi.fn(() => "blob:share-card");
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", { createObjectURL, revokeObjectURL });

    await expect(shareCardImage(node, { text: "Today", url: "https://easylean.app/?ref=abc" })).resolves.toBe("downloaded");
    expect(toBlob).toHaveBeenCalledTimes(2);
    expect(toBlob.mock.calls[0]?.[1]).toMatchObject({ pixelRatio: 1, cacheBust: true });
    expect(click).toHaveBeenCalledTimes(1);
    expect(link.download).toBe("easylean-today.png");
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:share-card");
  });

  it("returns cancelled when the user dismisses the share sheet", async () => {
    toBlob.mockResolvedValue(blob);
    const share = vi.fn(async () => {
      throw new DOMException("Share canceled", "AbortError");
    });
    stubDom({
      canShare: () => true,
      share,
    });

    await expect(shareCardImage(node)).resolves.toBe("cancelled");
    expect(share).toHaveBeenCalledTimes(1);
  });
});
