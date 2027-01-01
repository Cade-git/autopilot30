import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { gzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { guessAisle, readIngredientLine } from "@/lib/logic/ingredientLine";
import { isoMinutes, readRecipePage, readSlot, readYield, readableText, siteNameOf } from "@/lib/logic/recipePage";
import { newCustomRecipeId, normalizeCustomRecipes, normalizeDraft, parseRecipeText, splitStep, type RecipeDraft } from "@/lib/logic/customRecipes";
import { isVideoSite, linkInText, readPageLink, readSourceUrl } from "@/lib/recipeLink";
import { isPublicAddress } from "@/lib/server/recipeWeb/address";
import * as net from "@/lib/server/recipeWeb/http";
import { openPage } from "@/lib/server/recipeWeb/page";

const from = { url: "https://www.example-kitchen.com/recipe/1", siteName: "Example Kitchen" };
const page = (data: unknown, body = "") => `<!doctype html><html><head><title>x</title><script type="application/ld+json">${typeof data === "string" ? data : JSON.stringify(data)}</script></head><body>${body}</body></html>`;

/** The shape Allrecipes and most WordPress recipe plugins use. */
const GRAPH = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Organization", name: "Example" },
    {
      "@type": ["Recipe", "NewsArticle"],
      name: "Mom&#39;s Lemon Chicken &amp; Rice",
      image: ["https://cdn.example.com/chicken.jpg"],
      recipeYield: ["6", "6 servings"],
      prepTime: "PT15M", cookTime: "PT1H10M", totalTime: "PT1H25M",
      recipeCategory: ["Dinner"],
      recipeIngredient: ["1 ½ pounds chicken breast, cut into cubes", "2 (14.5 ounce) cans diced tomatoes", "3 cloves garlic, minced", "Salt and pepper to taste", "1&nbsp;cup white rice"],
      recipeInstructions: [
        { "@type": "HowToSection", name: "Chicken", itemListElement: [{ "@type": "HowToStep", text: "Heat the oven to 375&deg;F." }, { "@type": "HowToStep", text: "<p>Brown the chicken.</p>" }] },
        { "@type": "HowToSection", name: "Rice", itemListElement: [{ "@type": "HowToStep", text: "Stir in the rice." }] },
      ],
      nutrition: { "@type": "NutritionInformation", calories: "412 kcal", proteinContent: "38 g", carbohydrateContent: "35 g", fatContent: "11 g", fiberContent: "3 g" },
    },
  ],
};

describe("ingredient lines from recipe sites", () => {
  it.each([
    ["1 1/2 cups all-purpose flour, sifted", 1.5, "cup", "all-purpose flour"],
    ["2½ tbsp. olive oil", 2.5, "tbsp", "olive oil"],
    ["⅓ cup milk", 1 / 3, "cup", "milk"],
    ["1–2 tablespoons soy sauce", 1, "tbsp", "soy sauce"],
    ["2 to 3 carrots, peeled and sliced", 2, "count", "carrots"],
    ["1 (14.5 oz) can diced tomatoes", 1, "can", "diced tomatoes"],
    ["2 14-oz cans black beans, drained", 2, "can", "black beans"],
    ["400g/14oz spaghetti", 400, "g", "spaghetti"],
    ["1.5 kg pork shoulder", 1.5, "kg", "pork shoulder"],
    ["3 garlic cloves, crushed", 3, "clove", "garlic"],
    ["1 lb boneless, skinless chicken thighs", 1, "lb", "boneless, skinless chicken thighs"],
    ["a pinch of salt", 1, "pinch", "salt"],
    ["Half an onion", 0.5, "count", "onion"],
    ["2 T butter", 2, "tbsp", "butter"],
    ["1 t vanilla", 1, "tsp", "vanilla"],
    ["8 fl oz cream", 8, "fl oz", "cream"],
    ["Salt, to taste", null, "count", "Salt"],
  ])("reads %s", (line, quantity, unit, name) => {
    const read = readIngredientLine(line)!;
    expect(read.unit).toBe(unit);
    expect(read.name).toBe(name);
    if (quantity === null) expect(read.quantity).toBeNull();
    else expect(read.quantity).toBeCloseTo(quantity, 5);
  });
  it("skips lines with no food in them, and survives odd ones", () => {
    for (const line of ["", "   ", "1/0", "***", "12"]) expect(readIngredientLine(line)).toBeNull();
    expect(readIngredientLine("x".repeat(5000))!.name.length).toBeLessThanOrEqual(60);
  });
  it("shelves by what the food is", () => {
    expect(guessAisle("chicken broth")).toBe("pantry_frozen");
    expect(guessAisle("peanut butter")).toBe("pantry_frozen");
    expect(guessAisle("black pepper")).toBe("pantry_frozen");
    expect(guessAisle("eggplant")).toBe("produce");
    expect(guessAisle("eggs")).toBe("dairy_eggs");
    expect(guessAisle("chicken breast")).toBe("meat_deli");
  });
});

describe("recipes described on a page", () => {
  it("reads an @graph recipe with sections, entities, and nutrition", () => {
    const recipe = readRecipePage(page(GRAPH), from)!;
    expect(recipe).toMatchObject({
      isRecipe: true, title: "Mom's Lemon Chicken & Rice", slot: "dinner", servings: 6, prepMinutes: 85,
      calories: 412, proteinG: 38, carbs: 35, fat: 11, fiber: 3, sourceType: "website", siteName: "Example Kitchen", sourceUrl: from.url,
    });
    expect(recipe.steps).toEqual(["Heat the oven to 375°F.", "Brown the chicken.", "Stir in the rice."]);
    expect(recipe.ingredients.slice(0, 3)).toMatchObject([
      { name: "chicken breast", qty: 1.5, unit: "lb" }, { name: "diced tomatoes", qty: 2, unit: "can" }, { name: "garlic", qty: 3, unit: "clove" },
    ]);
    expect(JSON.stringify(recipe)).not.toContain("chicken.jpg");
  });
  it("reads a plain recipe whose steps are one block of text", () => {
    const recipe = readRecipePage(page({
      "@context": "http://schema.org/", "@type": "Recipe", name: "Overnight oats", recipeYield: 2, totalTime: "PT5M",
      recipeIngredient: ["1 cup rolled oats", "1 cup milk"], recipeInstructions: "<ol><li>1. Mix it.</li><li>2. Chill it.</li></ol>",
    }), from)!;
    expect(recipe).toMatchObject({ slot: "breakfast", servings: 2, prepMinutes: 5, steps: ["Mix it.", "Chill it."] });
    expect(recipe.calories).toBeGreaterThan(50);
    expect(recipe.missingInfo.join()).toContain("nutrition not listed");
  });
  it("picks the full recipe over short related ones, and forgives line breaks in the data", () => {
    const short = { "@type": "Recipe", name: "Other", recipeIngredient: ["1 egg"] };
    expect(readRecipePage(page([short, GRAPH]), from)!.title).toContain("Lemon Chicken");
    expect(readRecipePage(page('{"@type":"Recipe","name":"Soup","recipeIngredient":["1 onion"],"recipeInstructions":"Chop.\nBoil."}'), from)!.title).toBe("Soup");
  });
  it("falls back to microdata", () => {
    const html = `<div itemscope itemtype="https://schema.org/Recipe"><h1 itemprop="name">Bean soup</h1><meta itemprop="recipeYield" content="4">
      <time itemprop="cookTime" datetime="PT30M">30 min</time><ul><li itemprop="recipeIngredient">2 cans <b>black beans</b></li><li itemprop="recipeIngredient">1 onion, diced</li></ul>
      <div itemprop="recipeInstructions"><div><p>Chop the onion.</p><p>Simmer.</p></div></div></div>`;
    expect(readRecipePage(html, from)).toMatchObject({ title: "Bean soup", servings: 4, prepMinutes: 30, steps: ["Chop the onion.", "Simmer."], ingredients: [{ name: "black beans", qty: 2, unit: "can" }, { name: "onion", qty: 1 }] });
  });
  it("finds nothing on other pages, broken data, or hostile markup, quickly", () => {
    for (const html of ["", "<p>Hello</p>", page("{nope"), page({ "@type": "Article", name: "x" }), page({ "@type": "Recipe", name: "No food" })]) expect(readRecipePage(html, from)).toBeNull();
    const start = Date.now();
    for (const junk of ["<div itemprop=".repeat(60_000), `<div itemtype="https://schema.org/Recipe">${"<div>".repeat(150_000)}`, "<script ".repeat(100_000), "<!--".repeat(200_000), "<script>".repeat(200_000), "<title><main>".repeat(100_000), `<div itemtype="https://schema.org/Recipe" ${"itemprop=".repeat(200_000)}`, `<div itemtype="https://schema.org/Recipe">${"<i itemprop=name>".repeat(100_000)}`, page({ "@type": "Recipe", name: "(".repeat(900_000), recipeIngredient: ["1 " + "( ".repeat(400_000)] })]) {
      readRecipePage(junk, from);
      readableText(junk);
    }
    expect(Date.now() - start).toBeLessThan(15_000);
  });
  it("reads times, yields, meal types, and long steps", () => {
    expect([isoMinutes("PT1H30M"), isoMinutes("P0DT45M"), isoMinutes("PT90S"), isoMinutes("soon"), isoMinutes("PT0M")]).toEqual([90, 45, 2, null, null]);
    expect([readYield("Serves 4-6"), readYield(["", "8 bars"]), readYield({ value: 3 }), readYield("some")]).toEqual([4, 8, 3, null]);
    expect([readSlot("Main Course, Snack", "x", ""), readSlot("", "Banana pancakes", ""), readSlot("", "Stew", "easy, lunch"), readSlot("", "Stew", "")]).toEqual(["dinner", "breakfast", "lunch", "dinner"]);
    const long = splitStep("Stir well for one minute. ".repeat(20).trim());
    expect(long.length).toBeGreaterThan(1);
    expect(long.every((s) => s.length <= 240)).toBe(true);
    expect(long.join(" ")).toBe("Stir well for one minute. ".repeat(20).trim());
  });
  it("keeps every word of a long step that was typed or pasted", () => {
    const sentence = `Turn the chicken ${"and spoon the sauce over it ".repeat(10)}then cook it for 1.5 hours to 165 F.`;
    const step = `${"Keep the lid on for now. ".repeat(8)}${sentence}`;
    const typed = normalizeDraft({ steps: [step, "Serve."] }).steps;
    const pasted = parseRecipeText(`Chicken\nIngredients\n1 lb chicken breast\nSteps\n1. ${sentence}\n2. Serve.`).steps;
    for (const [steps, whole] of [[typed, step], [pasted, sentence]] as const) {
      expect(steps.every((s) => s.length <= 240)).toBe(true);
      expect(steps.join(" ")).toBe(`${whole} Serve.`);
    }
    // Saved steps are short enough already, so they stay as they are.
    expect(normalizeDraft({ steps: typed }).steps).toEqual(typed);
    // An amount is never cut at its point.
    expect(splitStep(`${"a".repeat(228)} for about 1.5 hours.`).join("|")).toContain("1.5 hours.");
  });
  it("joins steps when there are too many, so the last ones are kept", () => {
    const ending = ["Cook the chicken to 165 F.", "Serve."];
    const paragraph = (length: number) => `${"Stir the pot and let it rest ".repeat(20).slice(0, length - 2).trim()}.`;
    const lists = {
      paragraphs: [...Array(17).fill(`${paragraph(145)} ${paragraph(145)}`), ...ending],
      sentences: [...Array(17).fill([60, 75, 80, 70].map(paragraph).join(" ")), ...ending],
      lines: [...Array.from({ length: 40 }, (_, i) => `Add spice ${i + 1}`), ...ending],
    };
    for (const [name, steps] of Object.entries(lists)) {
      const kept = normalizeDraft({ steps }).steps;
      expect(kept.length, name).toBeLessThanOrEqual(30);
      expect(kept.every((s) => s.length <= 240), name).toBe(true);
      expect(kept.join(" "), name).toBe(steps.map((s) => (s.endsWith(".") ? s : `${s}.`)).join(" "));
      expect(normalizeDraft({ steps: kept }).steps, name).toEqual(kept);
    }
  });
  it("gives the AI what a person would read, without menus or scripts", () => {
    const text = readableText(`<title>Stew</title><nav>Home</nav><script>evil()</script><main><p>${"Story. ".repeat(4000)}</p><h2>Ingredients</h2><ul><li>2 carrots</li></ul></main>`);
    expect(text.length).toBeLessThanOrEqual(15_000);
    expect(text).toContain("2 carrots");
    expect(text).not.toMatch(/evil|Home/);
  });
  it("keeps the site name and link when saved, and nothing harmful", () => {
    const draft = readRecipePage(page(GRAPH), from) as RecipeDraft;
    const [saved] = normalizeCustomRecipes(JSON.parse(JSON.stringify([{ ...draft, id: newCustomRecipeId(), source: "website", portionMultiplier: 1, createdAt: "2026-12-28T00:00:00Z", updatedAt: "2026-12-28T00:00:00Z" }])));
    expect(saved).toMatchObject({ source: "website", siteName: "Example Kitchen", sourceUrl: from.url });
    const [bad] = normalizeCustomRecipes([{ ...saved, sourceUrl: "javascript:alert(1)", siteName: "<b>Hi</b>" }]);
    expect(bad.sourceUrl).toBeUndefined();
    expect(bad.siteName).not.toMatch(/[<>]/);
    expect(siteNameOf('<meta property="og:site_name" content="Budget Bytes">', "b.com")).toBe("Budget Bytes");
    expect(siteNameOf("", "budgetbytes.com")).toBe("budgetbytes.com");
  });
});

describe("which links are opened", () => {
  it("accepts recipe pages and cleans them", () => {
    expect(readPageLink("www.example.com/soup?utm_source=x&id=2#top")).toEqual({ url: "https://www.example.com/soup?id=2", host: "example.com" });
    expect(readSourceUrl("http://example.com/soup")).toBe("https://example.com/soup");
    expect(linkInText("Try this (https://example.com/soup). Yum")).toBe("https://example.com/soup");
    expect(isVideoSite("https://www.youtube.com/@cook")).toBe(true);
  });
  it.each(["ftp://example.com/a", "file:///etc/passwd", "javascript:alert(1)", "http://localhost/a", "http://127.0.0.1/", "http://2130706433/", "http://0x7f.1/", "http://[::1]/", "https://user:pw@example.com/", "https://example.com:8080/", "https://www.youtube.com/watch?v=dQw4w9WgXcQ", "hello", "", 5, null])("refuses %s", (link) => {
    expect(readPageLink(link)).toBeNull();
  });
  it.each(["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.100.100.200", "0.0.0.0", "224.0.0.1", "255.255.255.255", "::1", "::", "fe80::1", "fc00::1", "fd00:ec2::254", "::ffff:127.0.0.1", "::ffff:8.8.8.8", "64:ff9b::a00:1", "2002:7f00:1::", "2001:db8::1", "nonsense"])("treats %s as not public", (address) => {
    expect(isPublicAddress(address)).toBe(false);
  });
  it("lets ordinary public addresses through", () => {
    for (const address of ["93.184.216.34", "8.8.8.8", "172.32.0.1", "2606:4700::1111"]) expect(isPublicAddress(address)).toBe(true);
  });
});

describe("opening a page", () => {
  let names: Record<string, string[]>;
  let pages: Record<string, Partial<net.PageAnswer>>;
  let opened: string[];
  beforeEach(() => {
    names = { "example.com": ["93.184.216.34"] };
    pages = {};
    opened = [];
    vi.spyOn(net, "addressesOf").mockImplementation(async (host) => {
      if (!names[host]) throw new Error("ENOTFOUND");
      return names[host];
    });
    vi.spyOn(net, "getPage").mockImplementation(async (url, address) => {
      opened.push(`${url.href} ${address}`);
      return { status: 200, location: null, type: "text/html", body: "<p>hi</p>", ...pages[url.href] };
    });
  });
  afterEach(() => vi.restoreAllMocks());

  it("opens a page at the address it checked", async () => {
    expect(await openPage("https://example.com/a")).toEqual({ html: "<p>hi</p>", url: "https://example.com/a", host: "example.com" });
    expect(opened).toEqual(["https://example.com/a 93.184.216.34"]);
  });
  it("never opens a name that leads inside, even when only one of its addresses does", async () => {
    names["inside.example.com"] = ["169.254.169.254"];
    names["mixed.example.com"] = ["93.184.216.34", "10.0.0.5"];
    names["none.example.com"] = [];
    for (const host of ["inside", "mixed", "none"]) expect(await openPage(`https://${host}.example.com/`)).toEqual({ problem: "blocked" });
    expect(opened).toEqual([]);
  });
  it("checks every redirect again", async () => {
    names["evil.example.com"] = ["127.0.0.1"];
    const bad = ["http://169.254.169.254/latest/meta-data/", "http://localhost:3000/api", "https://evil.example.com/", "file:///etc/passwd", "http://[::1]/", "https://example.com:22/"];
    for (const location of bad) {
      opened = [];
      pages["https://example.com/a"] = { status: 302, location };
      expect(await openPage("https://example.com/a")).toEqual({ problem: "blocked" });
      expect(opened).toHaveLength(1);
    }
  });
  it("follows three redirects and no more", async () => {
    for (let i = 0; i < 6; i++) pages[`https://example.com/${i}`] = { status: 301, location: `/${i + 1}` };
    expect(await openPage("https://example.com/3")).toMatchObject({ url: "https://example.com/6" });
    opened = [];
    expect(await openPage("https://example.com/0")).toEqual({ problem: "failed" });
    expect(opened).toHaveLength(4);
  });
  it("says why a page can't be read", async () => {
    for (const [status, problem] of [[403, "refused"], [429, "refused"], [404, "not_found"], [500, "failed"]] as const) {
      pages["https://example.com/a"] = { status, body: "" };
      expect(await openPage("https://example.com/a")).toEqual({ problem });
    }
    expect(await openPage("https://unknown.example.org/")).toEqual({ problem: "failed" });
  });
});

describe("the real request", () => {
  it("goes to the checked address, unpacks, stops at the limit, and gives up in time", async () => {
    const hosts: string[] = [];
    const server = createServer((req, res) => {
      hosts.push(String(req.headers.host));
      if (req.url === "/slow") return;
      if (req.url === "/pdf") return void res.writeHead(200, { "Content-Type": "application/pdf" }).end("x");
      if (req.url === "/moved") return void res.writeHead(302, { Location: "/next" }).end();
      const body = req.url === "/bomb" ? "a".repeat(3_000_000) : "<p>crème</p>";
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Content-Encoding": "gzip" }).end(gzipSync(body));
    }).listen(0, "127.0.0.1");
    await new Promise((done) => server.once("listening", done));
    const base = `http://recipes.example.com:${(server.address() as AddressInfo).port}`;
    const go = (path: string, ms = 5000) => net.getPage(new URL(base + path), "127.0.0.1", 100_000, AbortSignal.timeout(ms));
    try {
      expect((await go("/")).body).toBe("<p>crème</p>");
      expect(hosts[0]).toMatch(/^recipes\.example\.com:/);
      expect((await go("/bomb")).body.length).toBe(100_000);
      expect(await go("/pdf")).toMatchObject({ status: 200, body: "" });
      expect(await go("/moved")).toMatchObject({ status: 302, location: "/next" });
      await expect(go("/slow", 100)).rejects.toThrow();
    } finally {
      server.closeAllConnections();
      server.close();
    }
  });
});
