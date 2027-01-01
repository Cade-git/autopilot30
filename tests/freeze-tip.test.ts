// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { FREEZE_TIP_GUARD_MS, FreezeTip } from "@/components/groceries/FreezeTip";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("the freezer tip takes no tap that was meant for the row it pushed away", async () => {
  vi.useFakeTimers();
  const onFroze = vi.fn(), onDismiss = vi.fn();
  const box = document.body.appendChild(document.createElement("div"));
  const root = createRoot(box);
  const raised = Date.now();
  await act(async () => root.render(createElement(FreezeTip, { tip: { key: "bacon", name: "Bacon", some: false, raised, until: raised + 9_000, row: "bacon" }, onFroze, onDismiss })));
  const tapBoth = () => act(async () => box.querySelectorAll("button").forEach((button) => button.click()));
  vi.setSystemTime(raised + FREEZE_TIP_GUARD_MS - 50);
  await tapBoth();
  expect([onFroze, onDismiss].map((f) => f.mock.calls.length)).toEqual([0, 0]);
  vi.setSystemTime(raised + FREEZE_TIP_GUARD_MS);
  await tapBoth();
  expect([onFroze, onDismiss].map((f) => f.mock.calls.length)).toEqual([1, 1]);
  await act(async () => root.unmount());
  vi.useRealTimers();
});
