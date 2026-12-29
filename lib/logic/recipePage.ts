import type { MealSlot } from "../types";
import { emptyRecipeDraft, estimateRecipeMacros, normalizeRecipeDraft, type RecipeDraft } from "./customRecipes";
import { guessAisle, readIngredientLine, splitIngredientList } from "./ingredientLine";
import { readSiteName } from "../recipeLink";

/** Reads the recipe a web page describes for search engines (schema.org/Recipe). No AI, no cost, no pictures. */

type Node = Record<string, unknown>;
const isNode = (v: unknown): v is Node => typeof v === "object" && v !== null && !Array.isArray(v);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "-", mdash: "-", hellip: "...", rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"',
  deg: "°", frac12: "½", frac14: "¼", frac34: "¾", frasl: "/", times: "x", eacute: "é", egrave: "è", ntilde: "ñ", ccedil: "ç", uuml: "ü", ouml: "ö", auml: "ä",
};
function decode(raw: string): string {
  return raw.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z][a-z0-9]{1,30}));/gi, (all, dec?: string, hex?: string, name?: string) => {
    if (name) return [name, name.toLowerCase()].filter((n) => Object.hasOwn(ENTITIES, n)).map((n) => ENTITIES[n])[0] ?? all;
    const code = dec ? Number(dec) : parseInt(hex!, 16);
    return code > 31 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff) ? String.fromCodePoint(code) : " ";
  });
}

/** Plain text on one line. Decoded twice, because many sites encode text that was already encoded. */
export function plain(v: unknown): string {
  if (typeof v === "number") return String(v);
  if (typeof v !== "string") return "";
  return decode(decode(v.slice(0, 20_000)).replace(/<[^<>]{0,2000}>/g, " ")).replace(/\s+/g, " ").trim();
}

const LINE_BREAKS = /<\/?(?:p|li|br|div|ol|ul|h[1-6]|tr|section|article)\b[^<>]{0,1000}>/gi;
const linesOf = (html: string) => decode(html.slice(0, 40_000)).replace(LINE_BREAKS, "\n").split(/[\r\n]+/).map(plain).filter(Boolean);

const hasType = (node: Node, type: string) =>
  list(node["@type"]).some((t) => typeof t === "string" && t.replace(/^.*[/#:]/, "").toLowerCase() === type.toLowerCase());

/** Every object in the data, wherever the site has put it (@graph, lists, mainEntity). */
function walk(v: unknown, visit: (node: Node) => void, budget = { left: 20_000 }, depth = 0): void {
  if (depth > 12 || budget.left-- <= 0) return;
  if (Array.isArray(v)) for (const item of v) walk(item, visit, budget, depth + 1);
  else if (isNode(v)) {
    visit(v);
    for (const child of Object.values(v)) if (typeof child === "object") walk(child, visit, budget, depth + 1);
  }
}

function readJson(raw: string): unknown {
  const body = raw.replace(/^\s*(?:<!--|\/\*<!\[CDATA\[\*\/|\/\/<!\[CDATA\[|<!\[CDATA\[)/, "").replace(/(?:-->|\/\*\]\]>\*\/|\/\/\]\]>|\]\]>)\s*$/, "").trim().replace(/;$/, "");
  try {
    return JSON.parse(body);
  } catch {
    try {
      // Real line breaks inside text are the usual mistake.
      return JSON.parse(body.replace(/[\u0000-\u001f]+/g, " "));
    } catch {
      return null;
    }
  }
}

/** "PT1H30M" and "P0DT45M" as minutes. */
export function isoMinutes(v: unknown): number | null {
  const m = /^P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i.exec(plain(v));
  if (!m) return null;
  const minutes = Math.round(Number(m[1] ?? 0) * 1440 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) + Number(m[4] ?? 0) / 60);
  return minutes > 0 ? minutes : null;
}

/** "4 servings", ["4", "4 bowls"], "Serves 4-6", 4. The first number is the smaller, safer one. */
export function readYield(v: unknown): number | null {
  for (const item of list(v)) {
    const n = Number(/\d+(?:\.\d+)?/.exec(plain(isNode(item) ? item.value : item))?.[0]);
    if (n > 0 && n <= 200) return n;
  }
  return null;
}

/** "12 g", "250 calories", 250, "1046 kJ". */
function amountOf(v: unknown): number | null {
  const text = plain(v).replace(/(\d),(\d{3})\b/g, "$1$2").replace(",", ".");
  const n = Number(/\d+(?:\.\d+)?/.exec(text)?.[0] ?? NaN);
  if (!Number.isFinite(n)) return null;
  return /\bkj\b|kilojoule/i.test(text) && !/cal/i.test(text) ? Math.round(n / 4.184) : n;
}

/** Splits long steps between sentences, so none is cut off at the 240 characters a step may have. */
export function splitStep(step: string): string[] {
  if (step.length <= 240) return step ? [step] : [];
  const out: string[] = [];
  let part = "";
  for (const sentence of step.match(/[^.!?]+(?:[.!?]+(?=\s|$)|[.!?]+|$)/g) ?? [step]) {
    for (const piece of sentence.length > 240 ? sentence.match(/.{1,238}(?:\s|$)|.{1,238}/g) ?? [] : [sentence]) {
      if (part && (part + piece).length > 240) {
        out.push(part.trim());
        part = "";
      }
      part += piece;
    }
  }
  if (part.trim()) out.push(part.trim());
  return out;
}

function readSteps(v: unknown, depth = 0): string[] {
  if (depth > 5) return [];
  return list(v).flatMap((item): string[] => {
    if (typeof item === "string") {
      const lines = linesOf(item);
      return lines.map((line) => line.replace(/^(?:step\s*)?\d{1,2}\s*[.):]\s+/i, ""));
    }
    if (!isNode(item)) return [];
    if (item.itemListElement !== undefined) {
      const inner = readSteps(item.itemListElement, depth + 1);
      if (inner.length) return inner;
    }
    if (isNode(item.item)) return readSteps(item.item, depth + 1);
    const text = plain(item.text) || plain(item.description) || plain(item.name);
    return text ? [text] : [];
  });
}

const SLOT_WORDS: [MealSlot, RegExp][] = [
  ["breakfast", /\b(breakfast|brunch|pancakes?|waffles?|oatmeal|overnight oats|omelet(?:te)?|granola|smoothie|frittata)\b/i],
  ["snack", /\b(snacks?|appetizers?|starters?|desserts?|cookies?|brownies?|muffins?|dips?|bars?|cakes?|drinks?|beverages?|side dish|sides?|sauces?|condiments?)\b/i],
  ["dinner", /\b(dinners?|supper|main(?: course| dish)?s?|entr[eé]es?|casserole|roast)\b/i],
  ["lunch", /\b(lunch(?:es)?|sandwich(?:es)?|wraps?|salads?)\b/i],
];
/** The site's own category decides first, then the title and keywords. Dinner when nothing fits. */
export function readSlot(category: string, title: string, keywords: string): MealSlot {
  // "Main course, snack" is a main: only the category may name several, and dinner wins there.
  if (SLOT_WORDS[2][1].test(category)) return /\blunch/i.test(category) && !/\bdinner/i.test(category) ? "lunch" : "dinner";
  for (const source of [category, title, keywords]) {
    const hit = SLOT_WORDS.find(([, words]) => words.test(source));
    if (hit) return hit[0];
  }
  return "dinner";
}

const names = (v: unknown) => list(v).map((x) => plain(isNode(x) ? x.name : x)).filter(Boolean).join(", ");

function fromNode(node: Node, from: { url: string; siteName: string }): RecipeDraft | null {
  const lines = [...new Set(list(node.recipeIngredient ?? node.ingredients).flatMap((v) => (typeof v === "string" ? linesOf(v) : [])))].slice(0, 200);
  const missingInfo: string[] = [];
  const ingredients = lines.flatMap(splitIngredientList).flatMap((line) => {
    const read = readIngredientLine(line);
    if (!read) return [];
    // An empty amount for salt or a garnish is normal, so only foods that matter are pointed out.
    if (read.quantity === null && !/\b(salt|pepper|water|cooking spray|garnish)\b/i.test(`${read.name} ${line}`)) missingInfo.push(`amount of ${read.name} not stated`);
    return [{ name: read.name, quantity: read.quantity ?? 1, unit: read.unit, aisle: guessAisle(read.name) }];
  });
  const title = plain(node.name) || plain(node.headline);
  if (!title || !ingredients.length) return null;

  const servings = readYield(node.recipeYield ?? node.yield);
  if (servings === null) missingInfo.push("number of servings not stated");
  const nutrition = isNode(node.nutrition) ? node.nutrition : {};
  const calories = amountOf(nutrition.calories);
  if (!calories) missingInfo.push("nutrition not listed on the page, so check the estimate");
  const steps = readSteps(node.recipeInstructions).flatMap(splitStep);
  const total = isoMinutes(node.totalTime);
  const prep = isoMinutes(node.prepTime);
  const cook = isoMinutes(node.cookTime);
  const estimate = estimateRecipeMacros(ingredients.map((i) => ({ ...i, qty: i.quantity, aisle: i.aisle })), servings ?? 1) ?? emptyRecipeDraft();
  const draft = normalizeRecipeDraft({
    isRecipe: true,
    title,
    slot: readSlot(names(node.recipeCategory), title, names(node.keywords)),
    servings: servings ?? 1,
    ingredients,
    steps,
    ...(prep || cook ? { prepMinutes: prep ?? 0, cookMinutes: cook ?? 0 } : { prepMinutes: total ?? undefined }),
    macrosPerServing: calories
      ? {
          calories,
          protein_g: amountOf(nutrition.proteinContent) ?? estimate.proteinG,
          carbs_g: amountOf(nutrition.carbohydrateContent) ?? estimate.carbs,
          fat_g: amountOf(nutrition.fatContent) ?? estimate.fat,
          fiber_g: amountOf(nutrition.fiberContent) ?? estimate.fiber,
        }
      : { calories: 0 },
    tags: names(node.keywords).split(",").map((t) => t.trim()).filter(Boolean),
    confidence: calories && steps.length && servings ? 0.95 : 0.7,
    missingInfo: missingInfo.slice(0, 12),
  }, { sourceType: "website", sourceUrl: from.url, siteName: from.siteName });
  return draft;
}

/** The attributes of each tag, without ever scanning far for a missing ">". */
const TAGS = /<([a-z][a-z0-9]*)\b([^<>]{0,3000})>/gi;
const attribute = (attrs: string, name: string): string | undefined => {
  const m = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, "i").exec(attrs);
  return m ? (m[1] ?? m[2] ?? m[3]) : undefined;
};

const MICRODATA = new Set(["name", "recipeIngredient", "ingredients", "recipeInstructions", "recipeYield", "prepTime", "cookTime", "totalTime", "recipeCategory", "calories", "proteinContent", "carbohydrateContent", "fatContent", "fiberContent"]);

/** schema.org written into the page's own tags instead of a script. */
function fromMicrodata(html: string): Node | null {
  const start = html.search(/itemtype\s{0,5}=\s{0,5}["']?https?:\/\/(?:www\.)?schema\.org\/Recipe\b/i);
  if (start < 0) return null;
  const part = html.slice(Math.max(0, html.lastIndexOf("<", start)));
  const props = new Map<string, string[]>();
  let count = 0;
  for (const tag of part.matchAll(TAGS)) {
    const names = attribute(tag[2], "itemprop")?.split(/\s+/).filter((n) => MICRODATA.has(n)) ?? [];
    if (!names.length) continue;
    if (++count > 400) break;
    const inside = tag.index + tag[0].length;
    const end = closing(part, inside, tag[1]);
    const value = attribute(tag[2], "content") ?? attribute(tag[2], "datetime") ?? (end > 0 ? part.slice(inside, end) : "");
    for (const name of names) props.set(name, [...(props.get(name) ?? []), value]);
  }
  const all = (name: string) => props.get(name) ?? [];
  const first = (name: string) => all(name)[0];
  const ingredient = all("recipeIngredient");
  return {
    name: first("name"),
    recipeIngredient: ingredient.length ? ingredient : all("ingredients"),
    recipeInstructions: all("recipeInstructions"),
    recipeYield: first("recipeYield"),
    prepTime: first("prepTime"), cookTime: first("cookTime"), totalTime: first("totalTime"),
    recipeCategory: first("recipeCategory"),
    nutrition: {
      calories: first("calories"), proteinContent: first("proteinContent"), carbohydrateContent: first("carbohydrateContent"),
      fatContent: first("fatContent"), fiberContent: first("fiberContent"),
    },
  };
}

/** Where the tag opened before `from` closes, counting tags of the same name inside it. */
function closing(html: string, from: number, tag: string): number {
  const both = new RegExp(`<(/?)${tag}\\b[^<>]*>`, "gi");
  both.lastIndex = from;
  let depth = 1;
  for (let m = both.exec(html); m && m.index - from < 60_000; m = both.exec(html)) {
    depth += m[1] ? -1 : 1;
    if (depth === 0) return m.index;
  }
  return -1;
}

function meta(html: string, property: string): string {
  for (const tag of html.slice(0, 300_000).matchAll(/<meta\b([^<>]{0,3000})>/gi)) {
    if ((attribute(tag[1], "property") ?? attribute(tag[1], "name"))?.toLowerCase() === property) return plain(attribute(tag[1], "content"));
  }
  return "";
}

/** The start, inside, and end of each such element, found in one pass so a page can't be built to make this slow. */
function elements(html: string, name: string): { from: number; attrs: string; inside: string; to: number }[] {
  // Searched as it is: changing the case first can change the length ("İ"), and every position after it.
  const starts = new RegExp(`<${name}(?=[\\s/>])`, "gi"); // "<header" is not "<head"
  const ends = new RegExp(`</${name}(?=[\\s>])`, "gi");
  const out: { from: number; attrs: string; inside: string; to: number }[] = [];
  for (let start = starts.exec(html); start; start = starts.exec(html)) {
    const from = start.index;
    const open = html.indexOf(">", from);
    if (open < 0) break;
    ends.lastIndex = open;
    const close = ends.exec(html)?.index;
    if (close === undefined) break;
    const end = html.indexOf(">", close);
    const to = end < 0 ? html.length : end + 1;
    out.push({ from, attrs: html.slice(from, open), inside: html.slice(open + 1, close), to });
    starts.lastIndex = to;
  }
  return out;
}

function without(html: string, name: string): string {
  let out = "";
  let at = 0;
  for (const { from, to } of elements(html, name)) {
    out += `${html.slice(at, from)}\n`;
    at = to;
  }
  return out + html.slice(at);
}

export function siteNameOf(html: string, host: string): string {
  const name = readSiteName(meta(html, "og:site_name"));
  return name && name.length <= 40 ? name : host;
}

/** The recipe the page describes, or null when it has none we can read this way. */
export function readRecipePage(html: string, from: { url: string; siteName: string }): RecipeDraft | null {
  const found: Node[] = [];
  for (const script of elements(html, "script")) {
    if (!/application\/ld\+json/i.test(script.attrs)) continue;
    walk(readJson(script.inside), (node) => { if (found.length < 20 && hasType(node, "Recipe")) found.push(node); });
  }
  const drafts = found.map((node) => fromNode(node, from)).filter((d): d is RecipeDraft => !!d);
  // Pages can list related recipes in short form. The full one has the most to it.
  const size = (d: RecipeDraft) => d.ingredients.length + d.steps.length;
  const best = drafts.sort((a, b) => size(b) - size(a))[0];
  if (best) return best;
  const micro = fromMicrodata(html);
  return micro && fromNode(micro, from);
}

/** What a person would read on the page, for the AI to look through when the page has no recipe data. */
export function readableText(html: string, max = 15_000): string {
  let body = html.split("<!--").map((piece, i) => (i && piece.includes("-->") ? piece.slice(piece.indexOf("-->") + 3) : piece)).join(" ");
  for (const name of ["script", "style", "noscript", "svg", "nav", "header", "footer", "form", "iframe", "aside", "template", "button", "select"]) body = without(body, name);
  const main = [...elements(body, "main"), ...elements(body, "article")].map((e) => e.inside).join("\n");
  const lines = (part: string) => decode(part.replace(LINE_BREAKS, "\n").replace(/<[^<>]{0,5000}>/g, " ")).split(/[\r\n]+/).map((l) => l.replace(/\s+/g, " ").trim()).filter((l) => l.length > 1);
  const inMain = main ? lines(main) : [];
  const text = (inMain.join("\n").length > 400 ? inMain : lines(body)).join("\n");
  const title = plain(elements(html, "title")[0]?.inside);
  if (text.length <= max) return title ? `${title}\n${text}`.slice(0, max) : text;
  // Blog stories come before the recipe, so start shortly before the ingredients when the page is too long.
  const at = Math.max(0, text.search(/\n\s*ingredients\b/i) - 1500);
  return `${title}\n${text.slice(at)}`.slice(0, max);
}
