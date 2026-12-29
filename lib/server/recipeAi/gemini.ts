import { RECIPE_JSON_SCHEMA } from "@/lib/logic/customRecipes";
import { geminiKey, geminiModel } from "../recipeAiConfig";
import { asRecipeAiError, captionPart, EXTRACTION_PROMPT, extractRecipe, FIX_PROMPT, VIDEO_PROMPT, type Ask } from "./extract";
import { RecipeAiError, type AiUsage, type RecipeExtractor } from "./types";

/** Gemini over REST with generateContent, the call this app already used. */
const API = "https://generativelanguage.googleapis.com";

interface Part {
  text?: string;
  inlineData?: { mimeType: string; data: string };
  fileData?: { fileUri: string; mimeType?: string };
  mediaProcessing?: "STATIC";
  videoMetadata?: { endOffset: string };
}
interface Content { role: "user" | "model"; parts: Part[] }
interface GeminiFile { name?: string; uri?: string; state?: string; mimeType?: string }
interface Answer {
  candidates?: { content?: Content; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number };
}

const headers = () => ({ "x-goog-api-key": geminiKey() ?? "" });

/** Gemini's own words, without the key. User captions and links are never copied in. */
export function geminiErrorDetail(body: string): string {
  let message = body;
  try {
    const parsed = JSON.parse(body) as { error?: { message?: unknown } };
    if (typeof parsed.error?.message === "string") message = parsed.error.message;
  } catch {
    // Keep the raw text when Gemini did not send JSON.
  }
  const key = geminiKey();
  const cleaned = (key ? message.split(key).join("") : message).replace(/\s+/g, " ").trim();
  return cleaned.slice(0, 300);
}

/** True only when Gemini says the YouTube video itself cannot be opened. */
export function youtubeVideoUnreadable(youtube: boolean, status: number, message: string): boolean {
  if (!youtube || ![400, 403, 404].includes(status)) return false;
  return /\b(unreadable|private|unavailable|not found|permission|forbidden|could not (?:open|fetch|access|read|download)|unable to (?:open|fetch|access|read|download|process)|(?:video|link).{0,40}(?:private|unavailable|removed|deleted))\b/i.test(message);
}

async function readGeminiError(res: Response): Promise<string> {
  try {
    return geminiErrorDetail(await res.text());
  } catch {
    return "";
  }
}

function asker(parts: Part[], usage: AiUsage, signal: AbortSignal, youtube: boolean): Ask {
  const contents: Content[] = [{ role: "user", parts }];
  return async (previous) => {
    if (previous !== null) contents.push({ role: "user", parts: [{ text: FIX_PROMPT }] });
    const res = await fetch(`${API}/v1beta/models/${encodeURIComponent(geminiModel())}:generateContent`, {
      method: "POST",
      headers: { ...headers(), "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: EXTRACTION_PROMPT }] },
        contents,
        generationConfig: { responseMimeType: "application/json", responseJsonSchema: RECIPE_JSON_SCHEMA, maxOutputTokens: 16_000 },
      }),
      signal,
    });
    if (!res.ok) {
      const detail = await readGeminiError(res);
      console.error(detail ? `Gemini answered ${res.status}: ${detail}` : `Gemini answered ${res.status}`);
      if (youtubeVideoUnreadable(youtube, res.status, detail)) throw new RecipeAiError("video_unreadable", `Gemini answered ${res.status} for a video link`);
      throw new RecipeAiError("provider", `Gemini answered ${res.status}`);
    }
    const json = (await res.json()) as Answer;
    usage.inputTokens += json.usageMetadata?.promptTokenCount ?? 0;
    usage.outputTokens += (json.usageMetadata?.candidatesTokenCount ?? 0) + (json.usageMetadata?.thoughtsTokenCount ?? 0);
    const candidate = json.candidates?.[0];
    if (json.promptFeedback?.blockReason || ["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "RECITATION", "SPII"].includes(candidate?.finishReason ?? "")) return null;
    if (candidate?.content) contents.push({ role: "model", parts: candidate.content.parts ?? [] });
    return candidate?.content?.parts?.map((part) => part.text ?? "").join("") ?? "";
  };
}

const videoMime = (mime: string) => (mime === "video/quicktime" ? "video/mov" : mime);

async function uploadFile(bytes: Blob, mimeType: string, signal: AbortSignal): Promise<GeminiFile> {
  const start = await fetch(`${API}/upload/v1beta/files`, {
    method: "POST",
    headers: {
      ...headers(),
      "X-Goog-Upload-Protocol": "resumable",
      "X-Goog-Upload-Command": "start",
      "X-Goog-Upload-Header-Content-Length": String(bytes.size),
      "X-Goog-Upload-Header-Content-Type": mimeType,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ file: { display_name: "recipe-import" } }),
    signal,
  });
  const address = start.headers.get("x-goog-upload-url");
  if (!start.ok || !address) throw new RecipeAiError("provider", `Gemini refused an upload: ${start.status}`);
  const res = await fetch(address, {
    method: "POST",
    headers: { "X-Goog-Upload-Offset": "0", "X-Goog-Upload-Command": "upload, finalize" },
    body: bytes,
    signal,
  });
  if (!res.ok) throw new RecipeAiError("provider", `Gemini upload failed: ${res.status}`);
  const file = ((await res.json()) as { file?: GeminiFile }).file;
  if (!file?.name || !file.uri) throw new RecipeAiError("provider", "Gemini gave no file back");
  return file;
}

const pause = (ms: number, signal: AbortSignal) => new Promise<void>((resolve, reject) => {
  const stop = () => { clearTimeout(timer); reject(signal.reason); };
  const timer = setTimeout(() => { signal.removeEventListener("abort", stop); resolve(); }, ms);
  if (signal.aborted) stop();
  else signal.addEventListener("abort", stop, { once: true });
});

async function untilActive(file: GeminiFile, signal: AbortSignal): Promise<void> {
  let state = file.state;
  while (state !== "ACTIVE") {
    if (state === "FAILED") throw new RecipeAiError("video_unreadable", "Gemini could not process the video");
    await pause(1500, signal);
    const res = await fetch(`${API}/v1beta/${file.name}`, { headers: headers(), signal });
    if (!res.ok) throw new RecipeAiError("provider", `Gemini file check answered ${res.status}`);
    state = ((await res.json()) as GeminiFile).state;
  }
}

/** Has its own time limit: it must also run when the import itself has timed out. Google removes leftovers after 48 hours. */
async function deleteFile(name: string): Promise<void> {
  try {
    const res = await fetch(`${API}/v1beta/${name}`, { method: "DELETE", headers: headers(), signal: AbortSignal.timeout(8_000) });
    if (!res.ok) console.error(`Gemini kept a recipe file: ${res.status}`);
  } catch {
    console.error("Gemini could not be told to delete a recipe file");
  }
}

export const geminiExtractor: RecipeExtractor = {
  async fromImage({ images, caption, credit, usage, signal }) {
    const parts: Part[] = images.map((image) => ({ inlineData: { mimeType: image.mimeType, data: image.base64 } }));
    if (caption) parts.push({ text: captionPart(caption) });
    parts.push({ text: "Read the recipe in these images." });
    return run(parts, usage, signal, { sourceType: "photo", ...credit });
  },
  async fromText({ text, sourceType, credit, usage, signal }) {
    return run([{ text: captionPart(text) }, { text: "Read the recipe in this text." }], usage, signal, { sourceType, ...credit });
  },
  async fromVideo({ video, maxSeconds, caption, credit, usage, signal }) {
    // Only the first part is read, whatever the browser said about the length. This is what bounds the cost of a link.
    const clip = { mediaProcessing: "STATIC", videoMetadata: { endOffset: `${maxSeconds}s` } } as const;
    const words: Part[] = [...(caption ? [{ text: captionPart(caption) }] : []), { text: VIDEO_PROMPT }];
    if (video.kind === "youtube") {
      // Gemini rejects mediaProcessing unless fileData.mimeType is set. video/* is the type it accepts for a YouTube link.
      return run([{ fileData: { fileUri: video.url, mimeType: "video/*" }, ...clip }, ...words], usage, signal, { sourceType: "link", ...credit }, true);
    }
    const mimeType = videoMime(video.mimeType);
    let file: GeminiFile | null = null;
    try {
      file = await uploadFile(video.bytes, mimeType, signal);
      await untilActive(file, signal);
      return await run([{ fileData: { fileUri: file.uri!, mimeType }, ...clip }, ...words], usage, signal, { sourceType: "video", ...credit });
    } catch (error) {
      throw asRecipeAiError(error, signal);
    } finally {
      if (file?.name) await deleteFile(file.name);
    }
  },
};

async function run(parts: Part[], usage: AiUsage, signal: AbortSignal, from: Parameters<typeof extractRecipe>[1], youtube = false) {
  try {
    return await extractRecipe(asker(parts, usage, signal, youtube), from);
  } catch (error) {
    throw asRecipeAiError(error, signal);
  }
}
