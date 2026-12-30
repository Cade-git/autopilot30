/**
 * Every switch and limit for recipe photo and video import. Server only: the browser is told the result by
 * GET /api/recipes/ai-status and is never trusted to decide.
 */
export type RecipeAiKind = "photo" | "video";
export type RecipeProviderName = "claude" | "gemini";

const text = (name: string) => process.env[name]?.trim() || null;

/** On unless the value is exactly "false". */
const onByDefault = (name: string) => text(name) !== "false";

/** Off unless the value is exactly "true". Unset counts as off. */
const onWhenTrue = (name: string) => text(name) === "true";

/** Whole numbers from 0 up. Anything else falls back, so a typo cannot remove a cap. */
function wholeNumber(name: string, fallback: number): number {
  const raw = text(name);
  return raw !== null && /^\d{1,9}$/.test(raw) ? Number(raw) : fallback;
}

export const claudeKey = () => text("ANTHROPIC_API_KEY");
export const geminiKey = () => text("GEMINI_API_KEY");
export const claudeModel = () => text("CLAUDE_RECIPE_MODEL") ?? "claude-haiku-5-5";
export const geminiModel = () => text("GEMINI_RECIPE_MODEL") ?? "gemini-3.5-flash-lite";
export const modelFor = (provider: RecipeProviderName) => (provider === "claude" ? claudeModel() : geminiModel());

export const recipeAiKilled = () => text("RECIPE_AI_KILL_SWITCH") === "true";

/** The switches alone. Says nothing about one person, their caps, or whether a provider key exists. */
export function recipeAiEnabled(kind: RecipeAiKind): boolean {
  if (recipeAiKilled()) return false;
  return kind === "photo" ? onByDefault("RECIPE_PHOTO_ENABLED") : onWhenTrue("RECIPE_VIDEO_ENABLED");
}

/** Recipes from web pages. The kill switch leaves this on, because reading a page's own recipe data uses no AI. */
export const recipeLinkEnabled = () => onByDefault("RECIPE_LINK_ENABLED");

/** Shown when a video route is asked to run while video import is off. It names only what is on right now. */
export function videoNotAvailable(): string {
  const open = [recipeLinkEnabled() && "a website", recipeAiEnabled("photo") && !!recipeProvider("photo") && "a photo"].filter(Boolean);
  return `Video import is not available right now. You can still ${open.length ? `import from ${open.join(" or ")}` : "paste or type a recipe"}.`;
}

/** An empty list lets everyone in. */
export function recipeAiAllowed(email: string | null | undefined): boolean {
  const list = (text("RECIPE_AI_ALLOWLIST") ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  return !list.length || (!!email && list.includes(email.trim().toLowerCase()));
}

export function recipeAiLimits(kind: RecipeAiKind): { perUser: number; global: number } {
  return kind === "photo"
    ? { perUser: wholeNumber("RECIPE_PHOTO_DAILY_LIMIT_PER_USER", 10), global: wholeNumber("RECIPE_PHOTO_GLOBAL_DAILY_LIMIT", 3000) }
    : { perUser: wholeNumber("RECIPE_VIDEO_DAILY_LIMIT_PER_USER", 3), global: wholeNumber("RECIPE_VIDEO_GLOBAL_DAILY_LIMIT", 1000) };
}

/** Never zero: that would switch the video length and size checks off or refuse every video. */
export const videoMaxSeconds = () => wholeNumber("RECIPE_VIDEO_MAX_SECONDS", 180) || 180;
export const videoMaxMb = () => wholeNumber("RECIPE_VIDEO_MAX_MB", 50) || 50;

/** The chosen provider, or the other one when its key is missing. Only Gemini can watch and listen to a video. */
export function recipeProvider(kind: RecipeAiKind): RecipeProviderName | null {
  if (kind === "video") return geminiKey() ? "gemini" : null;
  const chosen: RecipeProviderName = text("RECIPE_PHOTO_PROVIDER") === "gemini" ? "gemini" : "claude";
  const other: RecipeProviderName = chosen === "claude" ? "gemini" : "claude";
  const has = (name: RecipeProviderName) => !!(name === "claude" ? claudeKey() : geminiKey());
  return has(chosen) ? chosen : has(other) ? other : null;
}

export const PHOTO_TIMEOUT_MS = 25_000;
export const VIDEO_TIMEOUT_MS = 90_000;

/** US dollars per million tokens, from the providers' price pages on 2026-12-28. Thinking is billed as output. */
const PRICES: Record<string, { input: number; output: number }> = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5 }, // prompts up to 100,000 tokens; four photos stay far below that
  "claude-sonnet-5-6": { input: 2, output: 10 },
  "claude-opus-5-6": { input: 4, output: 20 },
  "gemini-3.5-flash-lite": { input: 0.3, output: 2.5 },
};

/** Null for a model without a listed price, so an unknown cost is never logged as free. */
export function estimateCostUsd(model: string, inputTokens: number, outputTokens: number): number | null {
  const price = PRICES[model];
  return price ? (inputTokens * price.input + outputTokens * price.output) / 1_000_000 : null;
}
