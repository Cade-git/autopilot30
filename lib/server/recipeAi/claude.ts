import Anthropic from "@anthropic-ai/sdk";
import { RECIPE_JSON_SCHEMA } from "@/lib/logic/customRecipes";
import { claudeKey, claudeModel } from "../recipeAiConfig";
import { asRecipeAiError, captionPart, EXTRACTION_PROMPT, extractRecipe, FIX_PROMPT, type Ask } from "./extract";
import { RecipeAiError, type AiUsage, type RecipeExtractor } from "./types";

function asker(content: Anthropic.ContentBlockParam[], usage: AiUsage, signal: AbortSignal): Ask {
  const client = new Anthropic({ apiKey: claudeKey(), maxRetries: 1 });
  const messages: Anthropic.MessageParam[] = [{ role: "user", content }];
  return async (previous) => {
    if (previous !== null) messages.push({ role: "user", content: FIX_PROMPT });
    const response = await client.messages.create({
      model: claudeModel(),
      max_tokens: 16_000,
      system: EXTRACTION_PROMPT,
      messages,
      output_config: { effort: "low", format: { type: "json_schema", schema: RECIPE_JSON_SCHEMA as unknown as Record<string, unknown> } },
    }, { signal });
    usage.inputTokens += response.usage.input_tokens;
    usage.outputTokens += response.usage.output_tokens;
    if (response.stop_reason === "refusal") return null;
    messages.push({ role: "assistant", content: response.content });
    return response.content.map((block) => (block.type === "text" ? block.text : "")).join("");
  };
}

/** Reads images and text. Claude takes no video or audio, so there is no fromVideo. */
export const claudeExtractor: RecipeExtractor = {
  async fromImage({ images, caption, credit, usage, signal }) {
    const content: Anthropic.ContentBlockParam[] = [
      ...images.map((image): Anthropic.ImageBlockParam => ({ type: "image", source: { type: "base64", media_type: image.mimeType, data: image.base64 } })),
      ...(caption ? [{ type: "text" as const, text: captionPart(caption) }] : []),
      { type: "text", text: "Read the recipe in these images." },
    ];
    return run(content, usage, signal, { sourceType: "photo", ...credit });
  },
  async fromText({ text, sourceType, credit, usage, signal }) {
    return run([{ type: "text", text: captionPart(text) }, { type: "text", text: "Read the recipe in this text." }], usage, signal, { sourceType, ...credit });
  },
};

async function run(content: Anthropic.ContentBlockParam[], usage: AiUsage, signal: AbortSignal, from: Parameters<typeof extractRecipe>[1]) {
  try {
    return await extractRecipe(asker(content, usage, signal), from);
  } catch (error) {
    if (error instanceof Anthropic.APIError && !signal.aborted) {
      throw new RecipeAiError("provider", `Claude answered ${error.status ?? "nothing"}`);
    }
    throw asRecipeAiError(error, signal);
  }
}
