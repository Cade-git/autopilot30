import type { RecipeDraft } from "@/lib/logic/customRecipes";
import type { RecipeProviderName } from "../recipeAiConfig";

export interface RecipeImage {
  base64: string;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
}

/** Filled in as calls are made, so tokens are logged even when the import fails half way. */
export interface AiUsage {
  provider: RecipeProviderName;
  model: string;
  inputTokens: number;
  outputTokens: number;
}

interface Input {
  /** Ends the whole import, retry included. */
  signal: AbortSignal;
  usage: AiUsage;
  caption?: string;
  credit?: { sourceUrl?: string; creatorHandle?: string; siteName?: string };
}
export interface ImageInput extends Input { images: RecipeImage[] }
export interface TextInput extends Input { text: string; sourceType: "photo" | "website" }

export interface RecipeExtractor {
  fromImage(input: ImageInput): Promise<RecipeDraft>;
  fromText(input: TextInput): Promise<RecipeDraft>;
}

/** The provider failed, timed out, or answered with something unusable. The person's import is given back. */
export class RecipeAiError extends Error {
  constructor(public code: "provider" | "timeout" | "bad_output", message: string) {
    super(message);
  }
}
