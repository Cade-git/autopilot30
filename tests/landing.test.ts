import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Close } from "@/components/site/Close";
import { FINE_PRINT } from "@/components/site/FinePrint";
import { Hero } from "@/components/site/Hero";
import { PlanProvider } from "@/components/site/PlanChoice";
import { Problem } from "@/components/site/Problem";
import { GALLERY, SAMPLE_DAY } from "@/components/site/sampleDay";
import { CloseCtas, PriceCtas } from "@/components/site/Ctas";
import { SignedInProvider } from "@/components/site/SignedIn";
import { SiteNav } from "@/components/site/SiteNav";
import { Solution } from "@/components/site/Solution";
import { LEGACY_MEALS } from "@/lib/data/legacyMeals";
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
    expect(html).toContain("Tracking food burns people out. EasyLean plans 30 days of meals for your goal, and you just follow along. No food diary to fill in.");
    expect(html).toContain("No gym required.");
  });

  it("uses Legal's wording for the study and the targets, and none of the old lines", () => {
    const html = page();
    expect(html).toContain("In two six-month studies with 124 adults, among those who finished, fewer than half were still tracking their food after week\u00a010.");
    expect(html).toContain("Your check-ins and weigh-ins shape your next targets, and the app tells you what changed and why.");
    expect(html + read("app/page.tsx")).not.toMatch(/best meals|no scanning|every 30 days|before the new month/i);
  });

  it("keeps the old demo sections deleted, also after a merge", () => {
    const files = readdirSync(path.join(root, "components/site"));
    for (const gone of ["StallDemo.tsx", "InteractivePhone.tsx", "DriveThru.tsx"]) expect(files).not.toContain(gone);
  });

  it("says the 18+ line once in the footer, next to the longer disclaimer", () => {
    const footer = page().split("<footer")[1];
    expect(footer.split("18 and older").length - 1).toBe(1);
    expect(footer).toContain("Not for anyone who is already underweight for their height.");
    expect(footer).not.toContain("below a healthy weight");
  });

  it("opens the problem section with the headline and gives the study link a full tap target", () => {
    const html = page();
    expect(html).toMatch(/<h2[^>]*>Calorie counting works. Until you quit.<\/h2>/);
    expect(html).toContain("It&#x27;s not the food that wears you out. It&#x27;s the homework.");
    expect(html).toMatch(/31155473[^>]*class="[^"]*min-h-11/);
  });

  it("shows meals from today's library, each with a photo that exists", () => {
    for (const meal of [...SAMPLE_DAY, ...GALLERY]) {
      expect(LEGACY_MEALS[meal.id], meal.name).toBeUndefined();
      expect(existsSync(path.join(root, "public", meal.photo)), meal.photo).toBe(true);
    }
    for (const file of readdirSync(path.join(root, "components/site"))) {
      const source = read(`components/site/${file}`);
      // The whole library must stay on the server.
      if (source.startsWith('"use client"')) expect(source, file).not.toMatch(/sampleDay|librarySeed/);
    }
  });

  it("calls the plain salmon in the photo what it is", () => {
    const salmon = GALLERY.find((meal) => meal.photo === "/meals/m15.webp")!;
    expect(salmon).toMatchObject({ id: "el138", name: "Pan-Seared Salmon", alt: "Pan-seared salmon fillet with white rice and green beans" });
    expect(page()).not.toContain("Blackened");
  });

  it("keeps the headline still while its font loads", () => {
    // A width in ch follows whichever font is showing, so the headline would wrap differently before and after.
    expect(read("components/site/Hero.tsx").match(/<h1[^>]*>/)![0]).not.toMatch(/max-w-\[[\d.]+ch\]/);
    expect(read("components/site/site.css").match(/size-adjust/g)!.length).toBe(12);
    // Text that inherits its font gets the DM Sans stand-ins only when the page sets the family itself.
    expect(read("components/site/site.css")).toContain("font-family: var(--font-dm)");
    expect(read("components/site/site.css")).not.toMatch(/background-size/);
  });

  it("keeps the footer's legal links and wellness disclaimer", () => {
    const footer = page().split("<footer")[1];
    for (const link of ["/privacy", "/terms", "/refunds", "/consumer-health-data", "mailto:support@easylean.app"]) expect(footer).toContain(`href="${link}"`);
    expect(footer).toContain("results are not guaranteed");
  });

  it("shows somebody signed in one way back to their plan, in the bar and in the hero", () => {
    const top = (signedIn: boolean) =>
      renderToStaticMarkup(createElement(SignedInProvider, { value: signedIn } as ComponentProps<typeof SignedInProvider>, createElement(ToastProvider, null, createElement(PlanProvider, null, createElement(SiteNav), createElement(Hero)))));
    expect(top(true).match(/<a[^>]*href="\/today"[^>]*>Open my plan<\/a>/g)).toHaveLength(2);
    expect(top(true)).not.toMatch(/Log in|Get Started|No credit card/);
    expect(top(false)).toContain("Log in");
    expect(top(false)).not.toContain("Open my plan");
  });

  it("does the same under the price and at the end of the page", () => {
    const low = (signedIn: boolean) =>
      renderToStaticMarkup(createElement(SignedInProvider, { value: signedIn } as ComponentProps<typeof SignedInProvider>, createElement(ToastProvider, null, createElement(PlanProvider, null, createElement(PriceCtas), createElement(CloseCtas)))));
    expect(low(true).match(/<a[^>]*href="\/today"[^>]*>Open my plan<\/a>/g)).toHaveLength(2);
    expect(low(true)).not.toMatch(/Get Started|free account|No credit card|Already have an account/i);
    expect(low(false).match(/Get Started/g)).toHaveLength(2);
    expect(low(false)).toContain("Already have an account?");
    expect(low(false)).not.toContain("Open my plan");
  });

  it("says what the quiz offers, and nothing about allergies", () => {
    const close = read("components/site/Close.tsx");
    const answer = close.match(/"Can it work around how I eat\?", "([^"]+)"/)![1];
    expect(answer).toContain("vegetarian");
    expect(answer).not.toMatch(/allerg|gluten|celiac|safe/i);
  });

  it("makes no invented, urgent or guaranteed claims", () => {
    const copy = page().replace(/<[^>]+>/g, " ");
    expect(copy).not.toMatch(/testimonial|\d+(\.\d)? stars|trusted by|join \d|\d[\d,]* (users|members|people)|limited time|hurry|only \d+ left|before and after|guaranteed to|lose \d+|clinically|doctor.recommended/i);
    const source = readdirSync(path.join(root, "components/site")).map((f) => read(`components/site/${f}`)).join("\n");
    expect(source).not.toContain('href="/demo');
  });
});
