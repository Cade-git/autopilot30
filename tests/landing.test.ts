import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Close } from "@/components/site/Close";
import { FINE_PRINT } from "@/components/site/FinePrint";
import { Hero } from "@/components/site/Hero";
import { PlanProvider } from "@/components/site/PlanChoice";
import { Problem } from "@/components/site/Problem";
import { Solution } from "@/components/site/Solution";
import { ToastProvider } from "@/components/ui/Toast";

vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ push() {}, replace() {} }) }));

const root = path.resolve(__dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
const page = () =>
  renderToStaticMarkup(
    createElement(ToastProvider, null, createElement(PlanProvider, null, createElement(Hero), createElement(Problem), createElement(Solution), createElement(Close, { legal: true }))),
  );

describe("landing page", () => {
  it("shows Legal's exact line right under every Get Started button and again in the footer", () => {
    expect(FINE_PRINT).toBe("For adults 18 and older. General wellness guidance, not medical advice.");
    const html = page();
    const buttons = html.split(/>\s*Get Started\s*<\/a>/).slice(1);
    expect(buttons.length).toBe(3);
    for (const after of buttons) expect(after.replace(/^(<p[^>]*>)/, "").startsWith(FINE_PRINT)).toBe(true);
    expect(html.slice(html.indexOf("<footer"))).toContain(FINE_PRINT);
    // Big enough to read, never dimmed below the text colors that pass WCAG AA.
    expect(read("components/site/FinePrint.tsx")).toContain("text-[13px]");
    expect(read("components/site/FinePrint.tsx")).not.toMatch(/title=|<details|sr-only/);
  });

  it("goes hero, problem, solution, pricing, then the last Get Started", () => {
    const html = page();
    const order = ["<h1", 'id="problem"', 'id="how"', 'id="features"', 'id="price"', "Put the food diary down", "<footer"].map((mark) => html.indexOf(mark));
    expect(order.every((at) => at >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(html).toContain("Tracking food burns people out. EasyLean plans the best meals for your goal, and you just follow along. No tracking, no scanning.");
    expect(html).toContain("No gym required.");
  });

  it("keeps the footer's legal links and wellness disclaimer", () => {
    const footer = page().split("<footer")[1];
    for (const link of ["/privacy", "/terms", "/consumer-health-data"]) expect(footer).toContain(`href="${link}"`);
    expect(footer).toContain("results are not guaranteed");
  });

  it("makes no invented, urgent or guaranteed claims", () => {
    const copy = page().replace(/<[^>]+>/g, " ");
    expect(copy).not.toMatch(/testimonial|\d+(\.\d)? stars|trusted by|join \d|\d[\d,]* (users|members|people)|limited time|hurry|only \d+ left|before and after|guaranteed to|lose \d+|clinically|doctor.recommended/i);
    const source = readdirSync(path.join(root, "components/site")).map((f) => read(`components/site/${f}`)).join("\n");
    expect(source).not.toContain('href="/demo');
  });
});
