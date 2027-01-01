import { readFileSync } from "node:fs";
import { createElement, Fragment, type ComponentProps, type KeyboardEvent, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const world = vi.hoisted(() => ({ state: null as unknown }));

vi.mock("@/lib/store", () => ({
  useApp: () => ({ state: world.state, today: "2027-01-07", sessionKnown: true, toggleFavoriteMeal() {}, toggleRecipePin() {} }),
  useSyncStatus: () => ({ lastSyncedAt: null, syncPending: false }),
}));
vi.mock("next/navigation", () => ({ usePathname: () => "/settings", useRouter: () => ({ push() {}, replace() {} }) }));
vi.mock("@/lib/server/business", () => ({ business: () => null }));
vi.mock("@/components/layout/AppScreen", () => ({ AppScreen: ({ children }: { children: (state: unknown) => ReactNode }) => children(world.state) }));
// Every fold open, so what is inside can be read.
vi.mock("@/components/ui/Collapse", () => ({ Collapse: ({ children }: { children: ReactNode }) => children }));
vi.mock("@/components/food/FoodPrefEditor", () => ({ FoodPrefEditor: () => null }));
vi.mock("@/components/settings/PushNotifications", () => ({ PushNotifications: () => null }));
vi.mock("@/components/account/SubscriptionCard", () => ({ SubscriptionCard: () => null }));

import LandingPage from "@/app/page";
import SettingsPage from "@/app/settings/page";
import { ClearSearch } from "@/components/meals/ClearSearch";
import { FastFoodCard } from "@/components/meals/FastFoodCard";
import { FavoriteMealButton } from "@/components/meals/FavoriteMealButton";
import { FoodSearch, searchStatus } from "@/components/meals/FoodSearch";
import { MealDetails } from "@/components/meals/MealDetails";
import { MealSheet } from "@/components/meals/MealSheet";
import { MyRecipes } from "@/components/meals/MyRecipes";
import { NumberField } from "@/components/onboarding/NumberField";
import { OptionCard } from "@/components/onboarding/OptionCard";
import { SignedInProvider } from "@/components/site/SignedIn";
import { Segmented } from "@/components/ui/Segmented";
import { moveRadioFocus, SlidingPills } from "@/components/ui/SlidingPills";
import { ToastProvider } from "@/components/ui/Toast";
import { FAST_FOOD } from "@/lib/data/fastFood";
import { MEALS } from "@/lib/data/meals";
import { createDemoState } from "@/lib/demoSeed";
import type { CustomRecipe } from "@/lib/logic/customRecipes";

const draw = (node: ReactElement) => renderToStaticMarkup(createElement(ToastProvider, null, node));
const words = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const attr = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];

/** What a screen reader says for each button named through aria-labelledby. Fails when a name points nowhere. */
function buttonNames(html: string): string[] {
  const textOf = (id: string) => {
    const found = [...html.matchAll(/<(\w+)([^>]*)>/g)].filter((m) => attr(m[2], "id") === id);
    expect(found, id).toHaveLength(1);
    const from = found[0].index;
    return words(html.slice(from, html.indexOf(`</${found[0][1]}>`, from)));
  };
  return [...html.matchAll(/<button([^>]*)>/g)].flatMap((m) => {
    const ids = attr(m[1], "aria-labelledby");
    return ids ? [ids.split(" ").map(textOf).join(" ")] : [];
  });
}

const recipe = (id: string, title: string): CustomRecipe => ({
  id, title, slot: "dinner", servings: 2, prepMinutes: 20, calories: 500, proteinG: 40, carbsG: 40, fatG: 15,
  ingredients: [{ name: "rice", qty: 1, unit: "cup" }], steps: ["Cook."], tags: [], pinned: false, source: "manual",
  createdAt: "2027-01-01T00:00:00.000Z", updatedAt: "2027-01-01T00:00:00.000Z",
} as unknown as CustomRecipe);

beforeEach(() => { world.state = createDemoState("2027-01-07"); });

describe("page titles", () => {
  it("names each app screen after its own tab", async () => {
    const titles = await Promise.all([
      import("@/app/today/layout"), import("@/app/meals/layout"), import("@/app/meals/import/layout"),
      import("@/app/groceries/layout"), import("@/app/progress/layout"), import("@/app/settings/layout"),
    ].map(async (file) => {
      const { default: Layout, metadata } = await file;
      // Nothing is drawn around the page, so a title cannot move anything.
      expect(renderToStaticMarkup(createElement(Fragment, null, Layout({ children: "the page" })))).toBe("the page");
      return metadata.title;
    }));
    expect(titles).toEqual(["Today", "Meals", "Import recipe", "Groceries", "Progress", "Settings"].map((name) => `${name}: EasyLean`));
  });
});

describe("the sales page", () => {
  it("puts the top bar before the page in reading order", async () => {
    const page = await LandingPage({ searchParams: Promise.resolve({}) });
    const html = renderToStaticMarkup(createElement(SignedInProvider, { value: false } as ComponentProps<typeof SignedInProvider>, createElement(ToastProvider, null, page)));
    expect(html.indexOf("<header")).toBeGreaterThan(-1);
    expect(html.indexOf("<header")).toBeLessThan(html.indexOf("<main"));
    expect(html.indexOf("</header>")).toBeLessThan(html.indexOf("<main"));
  });
});

describe("arrow keys in a radio group", () => {
  function group(count: number) {
    const calls: string[] = [];
    const radios = Array.from({ length: count }, (_, i) => ({ focus: () => calls.push(`focus ${i}`), click: () => calls.push(`click ${i}`) }));
    const box = { closest: () => box, querySelectorAll: () => radios };
    const press = (key: string, from: number, extra = {}) => {
      calls.length = 0;
      moveRadioFocus({ key, target: radios[from], currentTarget: box, preventDefault: () => calls.push("held"), ...extra } as unknown as KeyboardEvent<HTMLElement>);
      return [...calls];
    };
    return press;
  }

  it("moves focus and never chooses", () => {
    const press = group(3);
    expect(press("ArrowRight", 0)).toEqual(["held", "focus 1"]);
    expect(press("ArrowDown", 2)).toEqual(["held", "focus 0"]);
    expect(press("ArrowLeft", 0)).toEqual(["held", "focus 2"]);
    expect(press("ArrowUp", 2)).toEqual(["held", "focus 1"]);
    expect(press("Home", 2)).toEqual(["held", "focus 0"]);
    expect(press("End", 0)).toEqual(["held", "focus 2"]);
  });

  it("leaves every other key, and the browser's own shortcuts, alone", () => {
    const press = group(3);
    for (const key of ["Enter", " ", "Tab", "a"]) expect(press(key, 1)).toEqual([]);
    expect(press("ArrowLeft", 1, { altKey: true })).toEqual([]);
    expect(press("ArrowRight", 1, { metaKey: true })).toEqual([]);
  });

  it("is wired to the pill bar, the two-way switch and the quiz cards, and not to plain groups", () => {
    const keys = (node: ReactElement) => (node.props as { onKeyDown?: unknown }).onKeyDown;
    const seen: unknown[] = [];
    // Drawn through a component, because the bars use hooks.
    const Probe = ({ make }: { make: () => ReactElement }) => { const node = make(); seen.push(keys(node)); return node; };
    const pills = (role: "radiogroup" | "group") => () => SlidingPills({ items: [{ id: "a", label: "A" }], value: "a", onChange() {}, layoutId: "t", ariaLabel: "T", role });
    for (const make of [
      pills("radiogroup"),
      () => Segmented({ label: "Units", options: [["a", "A"]], value: "a", onChange() {} }),
      () => OptionCard({ label: "Male", selected: false, onSelect() {} }),
      pills("group"),
    ]) draw(createElement(Probe, { make }));
    expect(seen).toEqual([moveRadioFocus, moveRadioFocus, moveRadioFocus, undefined]);
  });
});

describe("the meal sheet", () => {
  const meal = MEALS[0];
  it("steps from the title to the recipe's parts without skipping a heading level", () => {
    const sheet = draw(createElement(MealSheet, { meal, fitsDiet: true, eater: { dislikes: [], diet: "everything" }, onUse() {}, onClose() {} }));
    expect(sheet).toContain("<h2");
    expect(sheet.match(/<h3/g)).toHaveLength(3);
    expect(sheet).not.toContain("<h4");
    // In the plan and on Today the meal's own name is the h3.
    expect(draw(createElement(MealDetails, { meal })).match(/<h4/g)).toHaveLength(3);
  });

  it("gives the heart one way of telling its state", () => {
    const heart = (ids: string[]) => {
      world.state = { favoriteMealIds: ids, customRecipes: [] };
      return draw(createElement(FavoriteMealButton, { mealId: meal.id, name: "Chili" }));
    };
    expect(heart([])).toContain('aria-label="Add Chili to favorites"');
    expect(heart([meal.id])).toContain('aria-label="Remove Chili from favorites"');
    expect(heart([meal.id])).not.toContain("aria-pressed");
  });
});

describe("search fields", () => {
  it("says when nothing matched, and nothing before there is something to say", () => {
    expect(searchStatus("loading", "egg", 0)).toBe("Searching…");
    expect(searchStatus("done", "zzzz", 0)).toBe("No foods matched");
    expect(searchStatus("done", "egg", 4)).toBe("");
    expect(searchStatus("done", " e ", 0)).toBe("");
    expect(searchStatus("failed", "egg", 0)).toBe("");
  });

  it("names the food field by itself, without the clear button's words", () => {
    const html = draw(createElement(FoodSearch, { date: "2027-01-07" }));
    expect(attr(/<input[^>]*>/.exec(html)![0], "aria-label")).toBe("Search foods");
    expect(html).not.toContain("<label");
  });

  it("gives the field its place back after a key press, and never opens a phone's keyboard on a tap", () => {
    const calls: string[] = [];
    const field = { current: { focus: () => calls.push("focus") } as unknown as HTMLInputElement };
    const { props } = ClearSearch({ field, onClear: () => calls.push("clear") }) as ReactElement<{ onClick: (e: unknown) => void; onMouseDown: (e: unknown) => void }>;
    const press = (byKey: boolean) => props.onClick({ currentTarget: { matches: (selector: string) => selector === ":focus-visible" && byKey } });
    press(true);
    expect(calls.splice(0)).toEqual(["focus", "clear"]);
    press(false);
    expect(calls.splice(0)).toEqual(["clear"]);
    // A tap does not take the cursor out of the field either, so an open keyboard stays open.
    props.onMouseDown({ preventDefault: () => calls.push("held") });
    expect(calls).toEqual(["held"]);
  });
});

describe("buttons in a list", () => {
  it("tells one restaurant order's buttons from the next one's", () => {
    const [a, b] = FAST_FOOD;
    const html = draw(createElement(Fragment, null, ...[a, b].map((order) =>
      createElement(FastFoodCard, { key: order.id, order, action: "I ate this", onAction() {}, secondaryAction: "Plan it", onSecondary() {} }))));
    const names = buttonNames(html);
    expect(names).toEqual([a, b].flatMap((o) => [`I ate this ${o.chain} ${o.order}`, `Plan it ${o.chain} ${o.order}`]));
  });

  it("names each saved recipe's buttons after the recipe", () => {
    const state = { ...createDemoState("2027-01-07"), customRecipes: [recipe("custom-1", "Chili"), recipe("custom-2", "Tacos")] };
    world.state = state;
    const names = buttonNames(draw(createElement(MyRecipes, { state } as unknown as ComponentProps<typeof MyRecipes>)));
    expect(names).toEqual(["Chili", "Tacos"].flatMap((t) => [`Add to this week ${t}`, `Use for today ${t}`, `Edit ${t}`, `Delete ${t}`]));
  });

  it("names each food's Log button after the food", () => {
    // The rows come from the server after a pause in typing, so the pair of ids is read here.
    const source = read("components/meals/FoodSearch.tsx");
    expect(source).toContain("<p id={`${rowId}-name-${n}`}");
    expect(source).toContain("id={`${rowId}-log-${n}`}");
    expect(source).toContain("aria-labelledby={`${rowId}-log-${n} ${rowId}-name-${n}`}");
  });

  it("names the paste field", () => {
    // It is drawn only after a tap, which this environment cannot make.
    expect(read("components/meals/MyRecipes.tsx")).toMatch(/<textarea[^]*?aria-label="Paste the recipe title, ingredients, and steps"[^]*?\/>/);
  });
});

describe("the height boxes in the quiz", () => {
  it("point to the message they share", () => {
    const box = (errorId?: string) => /<input[^>]*>/.exec(draw(createElement(NumberField, { label: "Height", value: "9", onChange() {}, errorId })))![0];
    expect(attr(box("height-note"), "aria-invalid")).toBe("true");
    expect(attr(box("height-note"), "aria-describedby")).toBe("height-note");
    expect(attr(box(), "aria-invalid")).toBe("false");
    expect(attr(box(), "aria-describedby")).toBeUndefined();
  });

  it("are given it in the quiz and in the short setup", () => {
    // The message comes only after a box was left, so the wiring is read here.
    for (const file of ["components/onboarding/Onboarding.tsx", "components/onboarding/FinishSetup.tsx"]) {
      const source = read(file);
      expect(source.match(/errorId=\{heightError \? heightErrorId : undefined\}/g), file).toHaveLength(3);
      expect(source, file).toContain("<FieldError id={heightErrorId}");
    }
  });
});

describe("chosen options in Settings", () => {
  const ring = "shadow-[inset_0_0_0_1.5px_rgb(var(--action))]";
  it("outlines the chosen workout style and names the group", () => {
    const html = draw(createElement(SettingsPage));
    const group = /<div role="group" aria-labelledby="workout-style-name"[^>]*>([^]*?)<\/div>/.exec(html)![1];
    expect(html).toMatch(/<p id="workout-style-name"[^>]*>Default workout style<\/p>/);
    const buttons = group.match(/<button[^>]*>/g)!;
    expect(buttons.length).toBeGreaterThan(1);
    for (const button of buttons) expect(button.includes(ring)).toBe(attr(button, "aria-pressed") === "true");
    expect(buttons.filter((button) => button.includes(ring))).toHaveLength(1);
  });

  it("does the same for the eating style, inside a sheet that opens on a tap", () => {
    const source = read("app/settings/page.tsx");
    expect(source).toContain('<p id="eating-style-name"');
    expect(source).toContain('role="group" aria-labelledby="eating-style-name"');
    expect(source).toContain("diet === option.id ? chosenLook :");
  });
});
