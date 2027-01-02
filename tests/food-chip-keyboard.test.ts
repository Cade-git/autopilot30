/** @vitest-environment happy-dom */
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { FoodPrefEditor } from "@/components/food/FoodPrefEditor";
import { ToastProvider } from "@/components/ui/Toast";

afterEach(() => vi.unstubAllGlobals());

it("a tap on a food lets go of the search box above it, in Foods to avoid and in Likes", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root.render(createElement(ToastProvider, null, createElement(FoodPrefEditor, { likes: [], dislikes: [], onChange: () => {} }))));
  for (const title of ["Foods to avoid", "Likes"]) {
    const section = document.querySelector(`section[aria-label="${title}"]`)!;
    const search = section.querySelector("input")!;
    search.focus();
    expect(document.activeElement).toBe(search);
    await act(async () => section.querySelector<HTMLButtonElement>(".food-chip-list button")!.click());
    expect(document.activeElement).not.toBe(search);
  }
  await act(async () => root.unmount());
});
