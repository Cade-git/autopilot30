import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { askedView, askForView, hrefForView, MEALS_VIEWS, viewFromSearch } from "@/components/meals/mealsView";
import { PlanBuilding } from "@/components/onboarding/PlanBuilding";
import { FeatureShareCheckbox } from "@/components/review/FeatureShareCheckbox";
import { tooltipLines } from "@/components/progress/WeightChartPlot";
import { motion, MotionProvider, useReducedMotion } from "@/components/ui/motion";
import { dateTicks, smoothPath, valueTicks, type Point } from "@/lib/logic/chartScale";

/** Every number of a path of cubic curves: its start, then two handles and an end for each piece. */
const numbers = (path: string) => (path.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
function* curve(path: string) {
  const n = numbers(path);
  let [x, y] = n;
  for (let i = 2; i + 5 < n.length; i += 6) {
    const [x1, y1, x2, y2, x3, y3] = n.slice(i, i + 6);
    for (let t = 0; t <= 1.0001; t += 0.05) {
      const at = (a: number, b: number, c: number, d: number) => (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d;
      yield { x: at(x, x1, x2, x3), y: at(y, y1, y2, y3), from: { x, y }, to: { x: x3, y: y3 } };
    }
    [x, y] = [x3, y3];
  }
}

describe("the weight chart's scale", () => {
  it("has a few whole numbers inside any range", () => {
    for (let low = 40; low < 400; low += 7.3) {
      for (const span of [1, 1.5, 2, 3.7, 8, 21, 55, 130, 260]) {
        const ticks = valueTicks([low, low + span]);
        expect(ticks.length, `${low} + ${span}`).toBeGreaterThan(0);
        expect(ticks.length).toBeLessThanOrEqual(5);
        for (const v of ticks) {
          expect(Number.isInteger(v)).toBe(true);
          expect(v).toBeGreaterThanOrEqual(low);
          expect(v).toBeLessThanOrEqual(low + span);
        }
        const steps = new Set(ticks.slice(1).map((v, i) => v - ticks[i]));
        expect(steps.size).toBeLessThanOrEqual(1);
      }
    }
    expect(valueTicks([180, 180])).toEqual([180]);
  });

  it("has dates that never touch, always with today", () => {
    for (let count = 1; count <= 60; count++) {
      for (const width of [180, 250, 300, 360, 700, 1000]) {
        const ticks = dateTicks(count, width);
        expect(ticks.at(-1), `${count} days on ${width}`).toBe(count - 1);
        expect(ticks.every((i) => i >= 0 && i < count)).toBe(true);
        const gaps = ticks.slice(1).map((i, n) => ((i - ticks[n]) / (count - 1)) * width);
        expect(Math.min(Infinity, ...gaps), `${count} days on ${width}`).toBeGreaterThan(60);
      }
    }
    expect(dateTicks(0, 300)).toEqual([]);
    // A phone's chart: enough dates to read any part of it by.
    for (const count of [8, 14, 30, 60, 200]) expect(dateTicks(count, 262).length, `${count} days`).toBeGreaterThanOrEqual(4);
  });

  it("draws a line through every day that never shows a weight nobody had", () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let run = 0; run < 200; run++) {
      const points: Point[] = [];
      let x = 0;
      for (let i = 0; i < 2 + Math.floor(random() * 30); i++) points.push({ x: (x += 1 + random() * 40), y: random() * 200 });
      const path = smoothPath(points);
      const n = numbers(path);
      expect(n.every(Number.isFinite)).toBe(true);
      points.slice(1).forEach((p, i) => {
        expect(n[2 + i * 6 + 4]).toBeCloseTo(p.x, 1);
        expect(n[2 + i * 6 + 5]).toBeCloseTo(p.y, 1);
      });
      for (const p of curve(path)) {
        expect(p.y).toBeGreaterThanOrEqual(Math.min(p.from.y, p.to.y) - 0.05);
        expect(p.y).toBeLessThanOrEqual(Math.max(p.from.y, p.to.y) + 0.05);
      }
    }
    expect(smoothPath([])).toBe("");
    expect(smoothPath([{ x: 5, y: 9 }])).toBe("M5,9h0");
  });

  it("says each number with its unit", () => {
    expect(tooltipLines({ weight: 180, avg: 181.25 }, "lb")).toEqual(["Weigh-in 180.0 lb", "7-day average 181.3 lb"]);
    expect(tooltipLines({ weight: null, avg: 80 }, "kg")).toEqual(["7-day average 80.0 kg"]);
  });
});

describe("before the animations have arrived", () => {
  const draw = (child: ReactNode) => renderToStaticMarkup(createElement(MotionProvider, null, child));

  it("says nothing should move, so what fades in is drawn in place and visible", () => {
    let still: boolean | null = null;
    function Card() {
      const reduced = useReducedMotion();
      still = reduced;
      return createElement(motion.div, { initial: reduced ? false : { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 } }, "Dinner");
    }
    const html = draw(createElement(Card));
    expect(still).toBe(true);
    expect(html).toContain("Dinner");
    expect(html).not.toMatch(/opacity:\s*0/);
  });

  it("never hides what somebody has to read or did, while the engine is not here", () => {
    const hidden = /opacity:\s*0(?![.\d])/;
    expect(draw(createElement(PlanBuilding, { onDone: () => {} }))).not.toMatch(hidden);
    const box = (checked: boolean) => draw(createElement(FeatureShareCheckbox, { id: "x", checked, onChange: () => {} }));
    expect(box(true)).toMatch(/stroke-dashoffset:\s*0;opacity:\s*1/);
    expect(box(false)).toMatch(hidden);
    // Every entrance that starts out of sight asks first whether anything can bring it into sight.
    const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(dir, f.name)) : /\.tsx$/.test(f.name) ? [join(dir, f.name)] : []));
    const unasked = ["app", "components"].flatMap(files).filter((f) => /initial=\{(?:\{[^}]*opacity: 0\b|(?!false)[a-z]+\})/.test(readFileSync(f, "utf8")));
    expect(unasked).toEqual([]);
  });

  it("keeps the engine out of every page's first download", () => {
    const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(dir, f.name)) : /\.tsx?$/.test(f.name) ? [join(dir, f.name)] : []));
    const users = ["app", "components", "lib"].flatMap(files).filter((f) => /from "motion\/react/.test(readFileSync(f, "utf8"))).map((f) => f.replaceAll("\\", "/"));
    expect(users.sort()).toEqual(["components/ui/motion.tsx", "components/ui/motionEngine.ts"]);
    expect(readFileSync("components/ui/motion.tsx", "utf8")).not.toMatch(/import (?!type)[^;]*motionEngine"/);
  });
});

describe("a link on Today to one view of Meals", () => {
  it("names a view the address can reopen", () => {
    for (const { id } of MEALS_VIEWS) {
      askForView(id);
      expect(askedView()).toBe(id);
      expect(viewFromSearch(new URL(hrefForView(id), "https://x.test").search)).toBe(id);
    }
    askForView(null);
    expect(askedView()).toBeNull();
  });

  it("survives a page load, and is forgotten when the tap led nowhere", async () => {
    const kept = new Map<string, string>();
    vi.stubGlobal("sessionStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
    vi.useFakeTimers();
    try {
      askForView("out");
      vi.resetModules();
      const afterLoad = await import("@/components/meals/mealsView");
      expect(afterLoad.askedView()).toBe("out");
      vi.advanceTimersByTime(31_000);
      expect(afterLoad.askedView()).toBeNull();
      expect(askedView()).toBeNull();
      askForView(null);
      expect(kept.size).toBe(0);
      kept.set("easylean:meals-view", '{"view":"elsewhere","at":' + Date.now() + "}");
      expect(askedView()).toBeNull();
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });
});
