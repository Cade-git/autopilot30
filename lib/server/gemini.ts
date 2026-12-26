import { RECIPE_JSON_SCHEMA, normalizeDraft, type ParsedRecipeDraft } from "@/lib/logic/customRecipes";

const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent";

export function geminiKey(): string | null {
  return process.env.GEMINI_API_KEY?.trim() || null;
}

interface GeminiPart {
  text?: string;
  inlineData?: { mimeType: string; data: string };
}

/** Calls Gemini 3.5 Flash-Lite. Returns null on missing key, 429, or any error. */
export async function parseRecipeWithGemini(input: { text?: string; imageBase64?: string; mimeType?: string }): Promise<ParsedRecipeDraft | null> {
  const key = geminiKey();
  if (!key) return null;
  const parts: GeminiPart[] = [
    {
      text: "Extract one home-cooked recipe as JSON. Estimate per-serving macros if they are missing. Use meal slot breakfast, lunch, dinner, or snack. Ingredients need name, qty, unit, and aisle (meat_deli, dairy_eggs, produce, pantry_frozen).",
    },
  ];
  if (input.text?.trim()) parts.push({ text: input.text.trim().slice(0, 12_000) });
  if (input.imageBase64) {
    parts.push({ inlineData: { mimeType: input.mimeType || "image/jpeg", data: input.imageBase64 } });
  }
  try {
    const res = await fetch(`${GEMINI_URL}?key=${encodeURIComponent(key)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          responseMimeType: "application/json",
          responseJsonSchema: RECIPE_JSON_SCHEMA,
        },
      }),
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const raw = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    if (!raw) return null;
    return normalizeDraft(JSON.parse(raw));
  } catch {
    return null;
  }
}
