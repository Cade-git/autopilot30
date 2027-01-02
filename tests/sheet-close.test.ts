// @vitest-environment happy-dom
import { act, Activity, createElement, type ActivityProps, type ComponentType, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const exits = vi.hoisted(() => [] as { transition: { duration: number } }[]);
vi.mock("@/components/ui/motion", async (original) => {
  const { createElement: h } = await import("react");
  const plain = (tag: string) => ({ initial: _i, animate: _a, exit, transition: _t, ...rest }: Record<string, unknown>) => {
    exits.push(exit as (typeof exits)[number]);
    return h(tag, rest);
  };
  return { ...(await original<object>()), useReducedMotion: () => false, motion: { dialog: plain("dialog"), div: plain("div") } };
});

import { PictureShareSheet } from "@/components/share/PictureShareSheet";
import { Sheet } from "@/components/ui/Sheet";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const screen = { phone: true, still: false };
/** Every slide out that was started. `finish` is the browser reaching its end. */
let slides: { to: unknown; ms: number; cancel: ReturnType<typeof vi.fn>; finish: () => void }[] = [];
const onClose = vi.fn();
let root: Root;
let box: HTMLElement;

const sheet = () => document.querySelector("dialog")!;
const button = (name: string) => [...document.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === name)!;
const press = (name: string) => act(async () => button(name).click());
const escape = () => act(async () => void sheet().dispatchEvent(new Event("cancel", { cancelable: true })));
const pull = (head: Element, ...ys: number[]) => act(async () => {
  const send = (type: string, y: number) => head.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, pointerType: "touch", clientY: y }));
  send("pointerdown", 100);
  ys.forEach((y) => send("pointermove", y));
  send("pointerup", ys.at(-1)!);
});
const Choice = () => createElement("button", { type: "button", onClick: () => root.render(null) }, "Choose");
const aSheet = () => createElement(Sheet as ComponentType<object>, { title: "Edit", onClose } as object, createElement(Choice) as ReactNode);
const openSheet = () => act(async () => root.render(aSheet()));

beforeEach(async () => {
  Object.assign(screen, { phone: true, still: false });
  slides = [];
  exits.length = 0;
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("reduce") ? screen.still : screen.phone, addEventListener() {}, removeEventListener() {} }));
  HTMLElement.prototype.animate = function (to: unknown, options: unknown) {
    const animation = { onfinish: null as (() => void) | null, finish: () => animation.onfinish?.(), cancel: vi.fn(() => { animation.onfinish = null; }) };
    slides.push({ to, ms: (options as { duration: number }).duration, cancel: animation.cancel, finish: animation.finish });
    return animation as unknown as Animation;
  } as typeof HTMLElement.prototype.animate;
  box = document.body.appendChild(document.createElement("div"));
  root = createRoot(box);
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("closing a sheet", () => {
  it("slides it out first on a phone, in 160 ms at most, and a second tap or Escape in between does nothing", async () => {
    await openSheet();
    await press("Close");
    await press("Close");
    await escape();
    await act(async () => sheet().click());
    expect(slides).toMatchObject([{ to: { translate: "0 100%" } }]);
    expect(slides[0].ms).toBeLessThanOrEqual(160);
    expect(onClose).not.toHaveBeenCalled();
    slides[0].finish();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("slides for Escape, the shade and a pull too", async () => {
    await openSheet();
    await escape();
    expect(slides).toHaveLength(1);
    await act(async () => root.render(null));
    await openSheet();
    await act(async () => sheet().click());
    expect(slides).toHaveLength(2);
    await act(async () => root.render(null));
    await openSheet();
    await pull(document.querySelector("[data-sheet-head]")!, 200, 300);
    expect(slides).toHaveLength(3);
  });

  it("is instant on a bigger screen and with reduced motion", async () => {
    await openSheet();
    screen.phone = false;
    await press("Close");
    Object.assign(screen, { phone: true, still: true });
    await press("Close");
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(slides).toHaveLength(0);
  });

  it("is instant when a choice inside closes it, also halfway out, and then says nothing about being closed", async () => {
    await openSheet();
    await press("Close");
    await press("Choose");
    expect(document.querySelector("dialog")).toBeNull();
    expect(slides[0].cancel).toHaveBeenCalled();
    slides[0].finish();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("stays closed when its tab is put away halfway out, and stays open when nobody closed it", async () => {
    const tab = (mode: "visible" | "hidden") => act(async () => root.render(createElement(Activity, { mode } as ActivityProps, aSheet())));
    await tab("visible");
    await tab("hidden");
    expect(onClose).not.toHaveBeenCalled();
    await tab("visible");
    await press("Close");
    await tab("hidden");
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("the share sheet", () => {
  const openShare = () => act(async () => root.render(createElement(PictureShareSheet as ComponentType<object>, { title: "Share today's plan", data: null, Card: () => createElement("i", { "data-share-card": "" }), prepare: () => new Promise(() => {}), text: "", onClose } as object)));

  it("starts on its title, like the other sheets, not on Close with a ring around it", async () => {
    await openShare();
    expect(document.activeElement?.textContent).toBe("Share today's plan");
    expect(document.activeElement?.className).toContain("outline-none");
  });

  it("is gone in 160 ms at most, because the page takes no taps until then", async () => {
    await openShare();
    expect(exits.length).toBeGreaterThan(0);
    for (const exit of exits) expect(exit.transition.duration).toBeLessThanOrEqual(0.16);
  });

  it("can be pulled down by its handle, and goes back after a short pull", async () => {
    await openShare();
    const head = document.querySelector(".share-today-grabber")!;
    await pull(head, 110, 112, 112, 112);
    expect(onClose).not.toHaveBeenCalled();
    expect(document.querySelector<HTMLElement>(".share-today-sheet")!.style.translate).toBe("");
    await pull(head, 200, 300);
    expect(slides).toHaveLength(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
