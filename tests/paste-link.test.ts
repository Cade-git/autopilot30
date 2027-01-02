/** @vitest-environment happy-dom */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RecipeImportPanel } from "@/components/meals/RecipeImport";

const NOTHING = "No recipe link found. Copy one, or touch and hold the box to paste.";
const status = {
  link: { enabled: true },
  photo: { enabled: true, remainingToday: 5, dailyLimit: 5 },
} as Parameters<typeof RecipeImportPanel>[0]["status"];

let root: Root;
let readText: ReturnType<typeof vi.fn>;
const box = () => document.querySelector<HTMLInputElement>('input[type="url"]')!;
const notes = () => [...document.querySelectorAll("[role=status]")].map((el) => el.textContent);
const tap = (name: string) => act(async () => [...document.querySelectorAll("button")].find((el) => el.textContent?.includes(name))!.click());

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  readText = vi.fn(async () => "no link here");
  vi.stubGlobal("navigator", { clipboard: { readText } });
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root.render(createElement(RecipeImportPanel, { status, savedCount: 0, onDraft: () => {}, onChecked: () => {} })));
  await tap("Paste a link");
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

describe("Paste link with nothing to paste", () => {
  it("says so after a tap, and not when the screen only looked by itself", async () => {
    expect(readText).toHaveBeenCalledTimes(1);
    expect(notes()).toEqual([]);
    await tap("Paste link");
    expect(notes()).toEqual([NOTHING]);
    expect(document.activeElement).toBe(box());
    expect(box().getAttribute("aria-invalid")).toBeNull();
  });

  it("says the same when the phone does not let the app look", async () => {
    readText.mockRejectedValue(new Error("NotAllowedError"));
    await tap("Paste link");
    expect(notes()).toEqual([NOTHING]);
  });

  it("goes away on typing, on a link that is there, and on the way out", async () => {
    await tap("Paste link");
    await act(async () => {
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!.call(box(), "h");
      box().dispatchEvent(new window.Event("input", { bubbles: true }));
    });
    expect(notes()).toEqual([]);

    await tap("Paste link");
    expect(notes()).toEqual([NOTHING]);
    readText.mockResolvedValue("https://example.com/soup");
    await tap("Paste link");
    expect(box().value).toBe("https://example.com/soup");
    expect(notes()).toEqual(["Import this recipe?"]);

    readText.mockResolvedValue("");
    await tap("Paste link");
    await tap("All options");
    await tap("Paste a link");
    expect(notes()).toEqual([]);
  });

  /** The phone asks before it lets the app look, so the answer can come much later than the tap. */
  const askFirst = () => { let no = () => {}; readText.mockImplementation(() => new Promise((_, reject) => { no = () => reject(new Error("NotAllowedError")); })); return () => act(async () => no()); };
  const type = (text: string) => act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!.call(box(), text);
    box().dispatchEvent(new window.Event("input", { bubbles: true }));
  });

  it("says nothing when the answer comes after they typed a link or left the step", async () => {
    let refuse = askFirst();
    await tap("Paste link");
    await type("https://example.com/soup");
    await refuse();
    expect(notes()).toEqual([]);

    refuse = askFirst();
    await tap("Paste link");
    await tap("All options");
    await refuse();
    await tap("Paste a link");
    expect(notes()).toEqual([]);
  });

  it("goes away once the link in the box is tried", async () => {
    await type("soup");
    await tap("Paste link");
    expect(notes()).toEqual([NOTHING]);
    await tap("Get the recipe");
    expect(notes()).toEqual([]);
    expect(document.querySelector("[role=alert]")?.textContent).toBe("Paste the full address of a recipe page.");
  });
});
