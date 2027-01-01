/**
 * Every switch and limit for reading recipes with AI. Server only: the browser is told the result by
 * GET /api/recipes/ai-status and is never trusted to decide.
 */
/** What an AI import counts as. Pasted text and web pages count as photos. */
export type RecipeAiKind = "photo";
export type RecipeProviderName = "claude";

const text = (name: string) => process.env[name]?.trim() || null;

/** On unless the value is exactly "false". */
const onByDefault = (name: string) => text(name) !== "false";

/** Whole numbers from 0 up. Anything else falls back, so a typo cannot remove a cap. */
function wholeNumber(name: string, fallback: number): number {
  const raw = text(name);
  return raw !== null && /^\d{1,9}$/.test(raw) ? Number(raw) : fallback;
}

export const claudeKey = () => text("ANTHROPIC_API_KEY");
export const claudeModel = () => text("CLAUDE_RECIPE_MODEL") ?? "claude-haiku-5-5";
export const modelFor = (_provider: RecipeProviderName) => claudeModel();

export const recipeAiKilled = () => text("RECIPE_AI_KILL_SWITCH") === "true";

/** The switches alone. Says nothing about one person, their caps, or whether a provider key exists. */
export function recipeAiEnabled(_kind: RecipeAiKind): boolean {
  return !recipeAiKilled() && onByDefault("RECIPE_PHOTO_ENABLED");
}

/** Recipes from web pages. The kill switch leaves this on, because reading a page's own recipe data uses no AI. */
export const recipeLinkEnabled = () => onByDefault("RECIPE_LINK_ENABLED");

/** An empty list lets everyone in. */
export function recipeAiAllowed(email: string | null | undefined): boolean {
  const list = (text("RECIPE_AI_ALLOWLIST") ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  return !list.length || (!!email && list.includes(email.trim().toLowerCase()));
}

export function recipeAiLimits(_kind: RecipeAiKind): { perUser: number; global: number } {
  return { perUser: wholeNumber("RECIPE_PHOTO_DAILY_LIMIT_PER_USER", 10), global: wholeNumber("RECIPE_PHOTO_GLOBAL_DAILY_LIMIT", 3000) };
}

/**
 * Photo, pasted text, and website text use Claude when ANTHROPIC_API_KEY is set, otherwise none.
 * RECIPE_PHOTO_PROVIDER and GEMINI_API_KEY are ignored.
 */
export function recipeProvider(_kind: RecipeAiKind): RecipeProviderName | null {
  return claudeKey() ? "claude" : null;
}

export const PHOTO_TIMEOUT_MS = 25_000;

/** US dollars per million tokens, from the providers' price pages on 2026-12-28. Thinking is billed as output. */
const PRICES: Record<string, { input: number; output: number }> = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5 }, // prompts up to 100,000 tokens; four photos stay far below that
  "claude-sonnet-5-6": { input: 2, output: 10 },
  "claude-opus-5-6": { input: 4, output: 20 },
};

/** Null for a model without a listed price, so an unknown cost is never logged as free. */
export function estimateCostUsd(model: string, inputTokens: number, outputTokens: number): number | null {
  const price = PRICES[model];
  return price ? (inputTokens * price.input + outputTokens * price.output) / 1_000_000 : null;
}
