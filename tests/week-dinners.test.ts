/** @vitest-environment happy-dom */
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { toBlob, store, motion } = vi.hoisted(() => ({ toBlob: vi.fn(), store: { state: null as unknown }, motion: { reduce: true } }));
vi.mock("html-to-image", () => ({ toBlob }));
vi.mock("next/navigation", () => ({ usePathname: () => "/onboarding/plan", useRouter: () => ({ push() {}, replace() {} }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@/components/ui/motion", async (original) => ({ ...(await original<typeof import("@/components/ui/motion")>()), usePrefersReducedMotion: () => motion.reduce }));
vi.mock("@/lib/store", async (original) => ({ ...(await original<typeof import("@/lib/store")>()), useApp: () => ({ commitOnboarding: async () => "ok", state: store.state }) }));

import { PlanReveal } from "@/components/onboarding/PlanReveal";
import { ShareDinnersButton } from "@/components/share/ShareDinnersButton";
import { WeekDinnersCard } from "@/components/share/WeekDinnersCard";
import { ToastProvider } from "@/components/ui/Toast";
import { FILMING_PROFILE_ID } from "@/lib/demo";
import { FAST_FOOD, MEALS, setLibrary } from "@/lib/data/library";
import { bundledLibrary } from "@/lib/server/library";
import { mealPhotoSrc } from "@/lib/data/meals";
import { getMeal } from "@/lib/plan";
import { renderShareCardBlob, todayShareRefUrl } from "@/lib/shareCard";
import type { AppState, DailyPlan } from "@/lib/types";
import { weekDinners, weekDinnersText, withPhotosLoaded, type WeekDinners } from "@/lib/weekDinners";
import { person, START } from "./foodState";

const SHARE_REF_URL_PATTERN = /^https:\/\/easylean\.app\/\?ref=[a-zA-Z0-9_-]{1,64}$/;

const PERSONAL = /kcal|calorie|protein|carb|\bfat\b|weight|goal|\d\s?(lb|kg|g|oz)\b|steps|202\d/i;
const plan = person().plan;
const dinnerId = (day: DailyPlan) => day.meals.find((m) => m.slot === "dinner")!.mealId;
const withDinner = (days: DailyPlan[], dayNumber: number, patch: object) =>
  days.map((d) => (d.dayNumber !== dayNumber ? d : { ...d, meals: d.meals.map((m) => (m.slot === "dinner" ? { ...m, ...patch } : m)) }));
const draw = (data: WeekDinners) => renderToStaticMarkup(createElement(WeekDinnersCard, { data }));
const words = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();
const count = (html: string, part: string) => html.split(part).length - 1;

describe("the week's dinners", () => {
  it("are seven days and names, and nothing else about the person", () => {
    const { dinners } = weekDinners(plan, 1);
    expect(dinners.map((d) => d.weekday)).toEqual(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]);
    expect(dinners.map((d) => d.name)).toEqual(plan.slice(0, 7).map((day) => getMeal(dinnerId(day)).name));
    for (const dinner of dinners) for (const key of Object.keys(dinner)) expect(["weekday", "name", "imageSrc", "out"]).toContain(key);
  });
  it("start with today on a later day, and stop with the plan", () => {
    expect(weekDinners(plan, 10).dinners.map((d) => d.name)).toEqual(plan.slice(9, 16).map((day) => getMeal(dinnerId(day)).name));
    expect(weekDinners(plan, 28).dinners).toHaveLength(3);
    expect(weekDinners(plan, 31).dinners).toEqual([]);
  });
  it("never say where somebody eats out", () => {
    const order = FAST_FOOD[0];
    const data = weekDinners(withDinner(plan, 2, { fastFoodOrderId: order.id }), 1);
    expect(data.dinners[1]).toEqual({ weekday: "Tuesday", name: "Eating out", out: true });
    expect(draw(data)).not.toContain(order.chain);
  });
});

describe("the picture", () => {
  it("shows the brand, the days and the dishes, and no personal number", () => {
    const data = weekDinners(plan, 1);
    const text = words(draw(data));
    expect(text).toContain("EasyLean");
    expect(text).toContain("This week's dinners");
    expect(text).toContain("easylean.app");
    expect(text).not.toMatch(/ref=/);
    for (const { weekday, name } of data.dinners) {
      expect(text).toContain(weekday);
      expect(text).toContain(name.replace(/&/g, "&amp;"));
    }
    const rest = data.dinners.reduce((left, { name }) => left.replace(name.replace(/&/g, "&amp;"), ""), text);
    expect(rest).not.toMatch(PERSONAL);
    expect(rest).not.toMatch(/\d/);
  });
  it("fills the space with any number of dinners", () => {
    const seven = draw(weekDinners(plan, 1));
    expect(count(seven, "<li ")).toBe(7);
    expect(count(seven, "grid-column:1 / -1")).toBe(1); // seven tiles in two columns: the first takes the whole row
    expect(count(draw(weekDinners(plan, 28)), "grid-column:1 / -1")).toBe(1);
    expect(count(draw(weekDinners(plan, 27)), "grid-column:1 / -1")).toBe(0);
    expect(count(draw(weekDinners(plan, 29)), "<li ")).toBe(2);
  });
  it("draws the dinner icon, not an emoji, for a dinner without a photo", () => {
    // Every library meal has a photo now, so a dinner added under an id the photo list does not know stands in.
    const base = MEALS.find((m) => m.slot === "dinner")!;
    const meal = MEALS.find((m) => m.slot === "dinner" && !mealPhotoSrc(m.id)) ?? { ...base, id: "no-photo-stand-in" };
    const library = bundledLibrary();
    if (!MEALS.some((m) => m.id === meal.id)) setLibrary({ ...library, meals: [...library.meals, meal] });
    try {
    const data = weekDinners(withDinner(plan, 1, { mealId: meal.id }), 1);
    expect(data.dinners[0]).toEqual({ weekday: "Monday", name: meal.name });
    expect(draw(data)).toContain("lucide-soup");
    expect(draw(data)).not.toMatch(/\p{Extended_Pictographic}/u);
    } finally {
      setLibrary(library);
    }
  });
  it("shades a photo enough for white words, and fades out with no visible edge", () => {
    const html = draw({ dinners: [{ weekday: "Monday", name: "Soup", imageSrc: "/meals/x.webp" }] });
    const [, top, shade] = /padding:(\d+)px [^"]*?linear-gradient\(to top, ([^"]+?)\)(?=[";])/.exec(html)!;
    const stops = [...shade.matchAll(/rgba\(0,0,0,([\d.]+)\) (?:0|calc\(100% - (\d+)px\))/g)].map((m) => ({ dark: Number(m[1]), above: m[2] === undefined ? null : Number(m[2]) }));
    // White on a white photo, at the first line of words and everywhere under it.
    const behindWords = stops.filter((s) => s.above === null || s.above >= Number(top));
    expect(behindWords).toHaveLength(2);
    for (const { dark } of behindWords) expect(1.05 / (((1 - dark + 0.055) / 1.055) ** 2.4 + 0.05)).toBeGreaterThanOrEqual(4.5);
    const fade = stops.slice(1);
    const steps = fade.slice(1).map((s, i) => (fade[i].dark - s.dark) / (fade[i].above! - s.above!));
    expect(fade.at(-1)).toEqual({ dark: 0, above: 0 });
    // It slows down before it ends, so the end cannot be seen.
    expect(steps.at(-1)!).toBeLessThan(Math.max(...steps) / 2);
    expect(Math.min(...steps)).toBeGreaterThan(0);
  });
  it("is made without a photo that fails, or that turns out to be a page", async () => {
    const data = weekDinners(plan, 1);
    const [first, second] = data.dinners.filter((d) => d.imageSrc).map((d) => d.imageSrc!);
    vi.stubGlobal("fetch", vi.fn(async (src: string) => {
      if (src === first) throw new Error("offline");
      if (src === second) return new Response("<html>", { headers: { "Content-Type": "text/html" } });
      return new Response(new Uint8Array([1, 2, 3]), { headers: { "Content-Type": "image/webp" } });
    }));
    const ready = await withPhotosLoaded(data);
    data.dinners.forEach((dinner, i) => {
      if (!dinner.imageSrc) return;
      if (dinner.imageSrc === first || dinner.imageSrc === second) expect(ready.dinners[i]).toEqual({ weekday: dinner.weekday, name: dinner.name });
      else expect(ready.dinners[i].imageSrc).toMatch(/^data:image\/webp/);
    });
    expect(draw(ready)).not.toContain("/meals/");
  });
});

describe("the finished PNG", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("keeps every photo and the logo, which are inside the page by then", async () => {
    toBlob.mockReset().mockResolvedValue(new Blob(["png"], { type: "image/png" }));
    vi.stubGlobal("fetch", vi.fn(async () => new Response(new Uint8Array([1, 2, 3]), { headers: { "Content-Type": "image/webp" } })));
    const data = weekDinners(plan, 1);
    const card = document.createElement("div");
    card.innerHTML = draw(await withPhotosLoaded(data));
    const images = [...card.querySelectorAll("img")];
    for (const image of images) Object.defineProperty(image, "complete", { value: true });
    await renderShareCardBlob(card);
    const { filter } = toBlob.mock.calls.at(-1)![1] as { filter: (node: HTMLElement) => boolean };
    expect(images).toHaveLength(data.dinners.filter((d) => d.imageSrc).length + 1);
    expect(images.length).toBeGreaterThan(1);
    for (const image of images) {
      expect(image.src).toMatch(/^data:image\/webp/);
      expect(filter(image)).toBe(true);
    }
    const elsewhere = document.createElement("img");
    elsewhere.src = "https://example.com/a.png";
    expect(filter(elsewhere)).toBe(false);
  });
});

describe("the text beside it", () => {
  it("carries the link and no number of theirs", () => {
    const link = todayShareRefUrl();
    expect(link).toMatch(SHARE_REF_URL_PATTERN);
    const text = weekDinnersText(link);
    expect(text).toBe(`This week's dinners, picked for me by EasyLean. ${link}`);
    expect(text.replace(link, "")).not.toMatch(/\d|[\u2013\u2014]/);
  });
});

describe("the button on the plan reveal", () => {
  const LABEL = "Share this week's dinners";
  const s = person();
  const reveal = (props: object) => words(renderToStaticMarkup(createElement(PlanReveal, { profile: s.profile!, targets: s.targets!, plan: s.plan, today: START, ...props })));
  const wrap = (node: ReactNode) => createElement(ToastProvider, null, node);
  let root: Root;
  const button = (label: string) => [...document.querySelectorAll("button")].find((el) => el.textContent?.trim() === label)!;
  const status = () => document.querySelector('dialog [role="status"]')?.textContent;
  const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 60))));

  async function openSheet(nav: object) {
    vi.stubGlobal("navigator", { ...navigator, userAgent: navigator.userAgent, ...nav });
    root = createRoot(document.body.appendChild(document.createElement("div")));
    await act(async () => root.render(wrap(createElement(ShareDinnersButton, { plan: s.plan, fromDay: 1 }))));
    expect(toBlob).not.toHaveBeenCalled();
    await act(async () => button(LABEL).click());
    await vi.waitFor(async () => {
      await settle();
      expect(button("Share")?.disabled).toBe(false);
    }, 5_000);
  }

  beforeEach(() => {
    store.state = s;
    motion.reduce = true;
    toBlob.mockReset().mockResolvedValue(new Blob(["png"], { type: "image/png" }));
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 404 })));
  });
  afterEach(async () => {
    await act(async () => root?.unmount());
    document.body.innerHTML = "";
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("is there before and after sign-up, and not in the demo or while filming", () => {
    expect(reveal({ preview: true })).toContain(LABEL);
    expect(reveal({})).toContain(LABEL);
    expect(reveal({ preview: true, demo: true })).not.toContain(LABEL);
    store.state = { ...s, profile: { ...s.profile!, id: FILMING_PROFILE_ID } } as AppState;
    expect(reveal({ preview: true })).not.toContain(LABEL);
  });

  it("waits for the plan: the 1.4 seconds of building show nothing of it", () => {
    motion.reduce = false;
    expect(reveal({ preview: true })).toMatch(/^Reading your stats/);
    expect(reveal({ preview: true })).not.toContain(LABEL);
  });

  it("makes the picture before the tap, and opens the phone's share sheet inside it", async () => {
    const share = vi.fn().mockRejectedValueOnce(new DOMException("closed", "AbortError")).mockResolvedValue(undefined);
    await openSheet({ share, canShare: () => true });
    expect(toBlob).toHaveBeenCalled();
    const tap = () => {
      button("Share").click();
      // In the same task as the tap, or iOS refuses.
      expect(share).toHaveBeenCalled();
    };
    await act(async () => tap());
    expect(status()).toBe(""); // closing it is not an error
    await act(async () => tap());
    const { files, text } = share.mock.calls[1][0] as { files: File[]; text: string };
    expect(files[0].name).toBe("easylean-dinners.png");
    expect(text).toMatch(/^This week's dinners, picked for me by EasyLean\. https:\/\/easylean\.app\/\?ref=/);
  });

  it("saves the picture when files can't be shared, and copies the link", async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const writeText = vi.fn().mockResolvedValue(undefined);
    await openSheet({ share: undefined, canShare: undefined, clipboard: { writeText } });
    await act(async () => button("Share").click());
    expect(click).toHaveBeenCalledOnce();
    expect(status()).toBe("Image saved.");
    await act(async () => button("Copy link").click());
    expect(writeText.mock.calls[0][0]).toMatch(SHARE_REF_URL_PATTERN);
    expect(status()).toBe("Link copied.");
  });
});
