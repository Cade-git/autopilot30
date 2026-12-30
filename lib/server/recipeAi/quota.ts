import { NextResponse } from "next/server";
import type { RecipeDraft } from "@/lib/logic/customRecipes";
import { estimateCostUsd, modelFor, recipeAiEnabled, recipeAiLimits, type RecipeAiKind, type RecipeProviderName } from "../recipeAiConfig";
import { db } from "../supabase";
import { claudeExtractor } from "./claude";
import { geminiExtractor } from "./gemini";
import { RecipeAiError, type AiUsage, type RecipeExtractor } from "./types";

type Place =
  | { allowed: true; id: string; remaining: number }
  | { allowed: false; reason: "user" | "global" | "tries"; remaining: number };

/** A refusal the import screen can show as it is. `error` keeps the shape every other route uses. */
export const refuse = (status: number, error: string, message: string) =>
  NextResponse.json({ error, message }, { status, headers: { "Cache-Control": "no-store" } });

const KIND_LABEL: Record<RecipeAiKind, string> = { photo: "Photo", video: "Video" };

export function capMessage(kind: RecipeAiKind, reason: "user" | "global" | "tries", limit: number): string {
  if (reason === "user") return `You've used today's ${limit} ${kind} import${limit === 1 ? "" : "s"}. They reset at midnight.`;
  if (reason === "global") return `${KIND_LABEL[kind]} import is busy today. Try again tomorrow.`;
  return `${KIND_LABEL[kind]} import isn't working for you today. Try again tomorrow, or paste the recipe.`;
}

export async function takePlace(userId: string, kind: RecipeAiKind): Promise<Place> {
  const { perUser, global } = recipeAiLimits(kind);
  return db<Place>("consume_recipe_ai_quota", { p_user: userId, p_kind: kind, p_user_limit: perUser, p_global_limit: global });
}

/** How many imports are left today, for the import screen. */
export async function placesLeft(userId: string): Promise<Record<RecipeAiKind, number>> {
  const used = await db<{ photo: number; video: number; photo_all: number; video_all: number }>("recipe_ai_usage_today", { p_user: userId });
  const left = (kind: RecipeAiKind) => {
    const { perUser, global } = recipeAiLimits(kind);
    return used[`${kind}_all`] >= global ? 0 : Math.max(0, perUser - used[kind]);
  };
  return { photo: left("photo"), video: left("video") };
}

export type ExtractResult =
  | { recipe: RecipeDraft; remaining: number }
  | { blocked: "user" | "global" | "tries" }
  | { failed: RecipeAiError; remaining: number };

/**
 * Takes a place, runs the import, and writes down what it cost. "Not a recipe" uses the place up; a failure on our
 * side or the provider's gives it back. Logs never hold the photo, video, caption, or link.
 */
export async function extractWithinQuota(
  userId: string,
  kind: RecipeAiKind,
  provider: RecipeProviderName,
  timeoutMs: number,
  work: (extractor: RecipeExtractor, common: { signal: AbortSignal; usage: AiUsage }) => Promise<RecipeDraft>,
): Promise<ExtractResult> {
  const place = await takePlace(userId, kind);
  if (!place.allowed) return { blocked: place.reason };
  const usage: AiUsage = { provider, model: modelFor(provider), inputTokens: 0, outputTokens: 0 };
  const started = Date.now();
  const finish = async (status: "ok" | "error") => {
    try {
      await db("finish_recipe_ai_usage", {
        p_id: place.id, p_status: status, p_provider: usage.provider, p_model: usage.model,
        p_input_tokens: usage.inputTokens, p_output_tokens: usage.outputTokens,
        p_cost: estimateCostUsd(usage.model, usage.inputTokens, usage.outputTokens), p_duration_ms: Date.now() - started,
      });
    } catch (error) {
      console.error(error instanceof Error ? error.message : "Could not log a recipe import");
    }
  };
  try {
    const recipe = await work(provider === "claude" ? claudeExtractor : geminiExtractor, { signal: AbortSignal.timeout(timeoutMs), usage });
    await finish("ok");
    return { recipe, remaining: place.remaining };
  } catch (error) {
    await finish("error");
    const failed = error instanceof RecipeAiError ? error : new RecipeAiError("provider", "The import failed");
    console.error(`Recipe ${kind} import failed (${failed.code}): ${failed.message}`);
    return { failed, remaining: place.remaining + 1 };
  }
}

/** The answer for an import that did not lead to a recipe. */
export function refuseExtract(kind: RecipeAiKind, result: Exclude<ExtractResult, { recipe: RecipeDraft }>, what: "photo" | "video" | "page" = kind): Response {
  if ("blocked" in result) {
    return refuse(429, result.blocked === "global" ? "busy_today" : "daily_limit", capMessage(kind, result.blocked, recipeAiLimits(kind).perUser));
  }
  if (result.failed.code === "video_unreadable") {
    return refuse(422, "video_unreadable", "We couldn't open that video. Check that it's public, or upload the video instead. This one didn't count.");
  }
  return refuse(502, "try_again", `We couldn't read that ${what} just now. Try again in a minute. This one didn't count.`);
}

export const notARecipeMessage = () => recipeAiEnabled("video")
  ? "We couldn't find a recipe in that. Try another link, video, or photo."
  : "We couldn't find a recipe in that. Try another link or photo.";
