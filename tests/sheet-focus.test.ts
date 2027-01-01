// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { Sheet } from "@/components/ui/Sheet";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("a sheet that closes while a field has the focus lets the page know, so the tab bar comes back", async () => {
  const box = document.body.appendChild(document.createElement("div"));
  const root = createRoot(box);
  await act(async () => root.render(createElement(Sheet, { title: "Edit", onClose: () => {} } as Parameters<typeof Sheet>[0], createElement("input", { "aria-label": "Steps" }))));
  const field = box.querySelector("input")!;
  field.focus();
  expect(document.activeElement).toBe(field);
  let left: EventTarget | null = null;
  document.addEventListener("focusout", (e) => { left = e.target; });
  await act(async () => root.render(null));
  expect(left).toBe(field);
  await act(async () => root.unmount());
});
