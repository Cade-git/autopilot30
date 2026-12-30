import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  customRecipeToMeal, emptyRecipeDraft, normalizeCustomRecipes, normalizeDraft, normalizeRecipeDraft, portionFitText,
  recommendPortionMultiplier, RECIPE_JSON_SCHEMA,
} from "@/lib/logic/customRecipes";
import { recipeWarnings } from "@/lib/logic/recipeFit";
import { importSources, minutesText, videoType, type ImportStatus } from "@/lib/recipeImport";
import { isRecipePhotoPublicEnabled, isRecipeVideoPublicEnabled } from "@/lib/recipePhoto";
import { linkInText, readCreatorHandle, readRecipeLink } from "@/lib/recipeLink";
import { extractRecipe, FIX_PROMPT } from "@/lib/server/recipeAi/extract";
import { claudeExtractor } from "@/lib/server/recipeAi/claude";
import { geminiExtractor, youtubeVideoUnreadable } from "@/lib/server/recipeAi/gemini";
import { ownsUpload } from "@/lib/server/recipeAi/storage";
import { looksLikeRecipe, tiktokCaption } from "@/lib/server/recipeAi/tiktok";
import { claudeModel, estimateCostUsd, geminiModel, recipeAiAllowed, recipeAiEnabled, recipeAiLimits, recipeProvider, videoMaxMb, videoMaxSeconds, videoNotAvailable } from "@/lib/server/recipeAiConfig";
import { recipeFromRow, recipeToRow } from "@/lib/server/recipes";

const read = (file: string) => readFileSync(file, "utf8");
const ANSWER = {
  isRecipe: true, title: "Chicken rice bowl", slot: "lunch", servings: 2,
  ingredients: [
    { name: "chicken breast", quantity: 400, unit: "g", note: "diced", aisle: "meat_deli" },
    { name: "olive oil", quantity: null, unit: "tbsp", note: null, aisle: "pantry_frozen" },
  ],
  steps: ["Cook the rice.", "Sear the chicken for 6 minutes."], prepMinutes: 10, cookMinutes: 15,
  macrosPerServing: { calories: 420, protein_g: 45, carbs_g: 40, fat_g: 9, fiber_g: 3 },
  tags: ["high protein"], creatorHandle: "@cook", confidence: 0.8, missingInfo: [],
};
const NAMES = [
  "RECIPE_PHOTO_ENABLED", "RECIPE_VIDEO_ENABLED", "RECIPE_AI_KILL_SWITCH", "RECIPE_AI_ALLOWLIST", "RECIPE_PHOTO_PROVIDER", "RECIPE_VIDEO_PROVIDER",
  "ANTHROPIC_API_KEY", "GEMINI_API_KEY", "CLAUDE_RECIPE_MODEL", "GEMINI_RECIPE_MODEL", "RECIPE_PHOTO_DAILY_LIMIT_PER_USER",
  "RECIPE_VIDEO_DAILY_LIMIT_PER_USER", "RECIPE_PHOTO_GLOBAL_DAILY_LIMIT", "RECIPE_VIDEO_GLOBAL_DAILY_LIMIT", "RECIPE_VIDEO_MAX_SECONDS", "RECIPE_VIDEO_MAX_MB",
];
const env = (values: Record<string, string> = {}) => { for (const name of NAMES) vi.stubEnv(name, values[name] ?? ""); };

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("recipe import settings", () => {
  it("keeps photo on and video off with the documented defaults when nothing is set", () => {
    env();
    expect([recipeAiEnabled("photo"), recipeAiEnabled("video")]).toEqual([true, false]);
    expect(recipeAiLimits("photo")).toEqual({ perUser: 10, global: 3000 });
    expect(recipeAiLimits("video")).toEqual({ perUser: 3, global: 1000 });
    expect([videoMaxSeconds(), videoMaxMb(), claudeModel(), geminiModel()]).toEqual([180, 50, "claude-haiku-5-5", "gemini-3.5-flash-lite"]);
  });

  it('turns photo off only for exactly "false", and turns video on only for exactly "true"', () => {
    env({ RECIPE_PHOTO_ENABLED: "no", RECIPE_VIDEO_ENABLED: "false" });
    expect([recipeAiEnabled("photo"), recipeAiEnabled("video")]).toEqual([true, false]);
    env({ RECIPE_VIDEO_ENABLED: "true" });
    expect(recipeAiEnabled("video")).toBe(true);
    env({ RECIPE_VIDEO_ENABLED: "yes" });
    expect(recipeAiEnabled("video")).toBe(false);
  });

  it("keeps the browser video flag off unless it is exactly true, and leaves the photo flag alone", () => {
    vi.stubEnv("NEXT_PUBLIC_RECIPE_PHOTO_ENABLED", "");
    vi.stubEnv("NEXT_PUBLIC_RECIPE_VIDEO_ENABLED", "");
    expect([isRecipePhotoPublicEnabled(), isRecipeVideoPublicEnabled()]).toEqual([true, false]);
    vi.stubEnv("NEXT_PUBLIC_RECIPE_PHOTO_ENABLED", "false");
    vi.stubEnv("NEXT_PUBLIC_RECIPE_VIDEO_ENABLED", "true");
    expect([isRecipePhotoPublicEnabled(), isRecipeVideoPublicEnabled()]).toEqual([false, true]);
  });

  it("only names the other ways in that are on", () => {
    env({ ANTHROPIC_API_KEY: "k" });
    vi.stubEnv("RECIPE_LINK_ENABLED", "");
    const start = "Video import is not available right now. You can still ";
    expect(videoNotAvailable()).toBe(`${start}import from a website or a photo.`);
    env({ RECIPE_AI_KILL_SWITCH: "true" });
    expect(videoNotAvailable()).toBe(`${start}import from a website.`);
    vi.stubEnv("RECIPE_LINK_ENABLED", "false");
    expect(videoNotAvailable()).toBe(`${start}paste or type a recipe.`);
    const on = (link: boolean, video: boolean, photo: boolean) => importSources({ link: { enabled: link }, video: { enabled: video }, photo: { enabled: photo } } as ImportStatus);
    expect([on(true, true, true), on(true, false, true), on(true, false, false), on(false, false, true)]).toEqual(["a website, a video, or a photo", "a website or a photo", "a website", "a photo"]);
  });

  it("lets the kill switch override everything", () => {
    env({ RECIPE_AI_KILL_SWITCH: "true", RECIPE_PHOTO_ENABLED: "true", RECIPE_VIDEO_ENABLED: "true" });
    expect([recipeAiEnabled("photo"), recipeAiEnabled("video")]).toEqual([false, false]);
  });

  it("lets everyone in without an allowlist and only listed people with one", () => {
    env();
    expect(recipeAiAllowed("a@example.com")).toBe(true);
    env({ RECIPE_AI_ALLOWLIST: " A@Example.com , b@example.com," });
    expect(["a@example.com", "B@example.com", "c@example.com", null].map(recipeAiAllowed)).toEqual([true, true, false, false]);
  });

  it("keeps the caps when a limit is mistyped, and allows 0", () => {
    env({ RECIPE_VIDEO_DAILY_LIMIT_PER_USER: "lots", RECIPE_VIDEO_GLOBAL_DAILY_LIMIT: "-1", RECIPE_PHOTO_DAILY_LIMIT_PER_USER: "0", RECIPE_VIDEO_MAX_SECONDS: "0" });
    expect(recipeAiLimits("video")).toEqual({ perUser: 3, global: 1000 });
    expect(recipeAiLimits("photo").perUser).toBe(0);
    expect(videoMaxSeconds()).toBe(180);
  });

  it("falls back to the provider that has a key, but never sends video to one that can't hear it", () => {
    env({ ANTHROPIC_API_KEY: "a", GEMINI_API_KEY: "g" });
    expect([recipeProvider("photo"), recipeProvider("video")]).toEqual(["claude", "gemini"]);
    env({ GEMINI_API_KEY: "g" });
    expect([recipeProvider("photo"), recipeProvider("video")]).toEqual(["gemini", "gemini"]);
    env({ ANTHROPIC_API_KEY: "a", RECIPE_PHOTO_PROVIDER: "gemini", RECIPE_VIDEO_PROVIDER: "claude" });
    expect([recipeProvider("photo"), recipeProvider("video")]).toEqual(["claude", null]);
    env();
    expect([recipeProvider("photo"), recipeProvider("video")]).toEqual([null, null]);
  });

  it("estimates cost from the price list and never calls an unknown model free", () => {
    expect(estimateCostUsd("claude-haiku-5-5", 1_000_000, 1_000_000)).toBeCloseTo(0.6);
    expect(estimateCostUsd("gemini-3.5-flash-lite", 10_000, 1_000)).toBeCloseTo(0.0055);
    expect(estimateCostUsd("some-new-model", 1, 1)).toBeNull();
  });

  it("lists every setting in .env.example", () => {
    const example = read(".env.example");
    for (const name of [...NAMES, "NEXT_PUBLIC_RECIPE_PHOTO_ENABLED", "NEXT_PUBLIC_RECIPE_VIDEO_ENABLED", "CRON_SECRET"]) expect(example).toMatch(new RegExp(`^#.*\\n${name}=`, "m"));
  });
});

describe("recipe links", () => {
  it("accepts and rebuilds links to the listed sites", () => {
    const id = "dQw4w9WgXcQ";
    for (const url of [`https://www.youtube.com/watch?v=${id}&t=5`, `https://youtu.be/${id}?si=x`, `https://m.youtube.com/shorts/${id}`, `youtube.com/shorts/${id}`]) {
      expect(readRecipeLink(url)).toEqual({ site: "youtube", url: `https://www.youtube.com/watch?v=${id}` });
    }
    expect(readRecipeLink("https://www.tiktok.com/@cook/video/123?x=1")).toEqual({ site: "tiktok", url: "https://www.tiktok.com/@cook/video/123" });
    expect(readRecipeLink("https://vm.tiktok.com/ZM123/")?.url).toBe("https://vm.tiktok.com/ZM123/");
    expect(readRecipeLink("https://www.instagram.com/reel/abc/")?.site).toBe("instagram");
  });

  it("refuses every other address", () => {
    for (const url of [
      "http://169.254.169.254/latest", "https://localhost/watch?v=dQw4w9WgXcQ", "https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ",
      "https://evil.example/?u=youtube.com", "https://youtube.com@evil.example/watch?v=dQw4w9WgXcQ", "https://youtube.com:8443/watch?v=dQw4w9WgXcQ",
      "http://youtube.com/watch?v=dQw4w9WgXcQ", "file:///etc/passwd", "javascript:alert(1)", "https://youtube.com/@channel", "https://www.youtube.com/redirect?q=https://evil.example",
      "https://tiktok.com/", "https://constructor/", "", null, 5, "x".repeat(600),
    ]) expect(readRecipeLink(url)).toBeNull();
  });

  it("finds a link in shared text and only accepts plain handles", () => {
    expect(linkInText("Look at this! https://youtu.be/dQw4w9WgXcQ so good")).toBe("https://youtu.be/dQw4w9WgXcQ");
    expect([readCreatorHandle("cook.name"), readCreatorHandle("@cook"), readCreatorHandle("a <b>"), readCreatorHandle(null)]).toEqual(["@cook.name", "@cook", undefined, undefined]);
  });

  it("only spends an import on a caption that has amounts", () => {
    expect(looksLikeRecipe("200g pasta, 2 tbsp butter")).toBe(true);
    expect(looksLikeRecipe("best pasta ever #foodtok 100%")).toBe(false);
  });
});

describe("reading an answer", () => {
  it("turns a good answer into a draft and flags amounts nobody stated", async () => {
    const draft = await extractRecipe(async () => JSON.stringify(ANSWER), { sourceType: "link", sourceUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" });
    expect(draft).toMatchObject({
      isRecipe: true, title: "Chicken rice bowl", slot: "lunch", servings: 2, prepMinutes: 25, calories: 420, proteinG: 45, carbs: 40, fat: 9, fiber: 3,
      sourceType: "link", creatorHandle: "@cook", confidence: 0.8, tags: ["high protein"], missingInfo: ["amount of olive oil not stated"],
    });
    expect(draft.ingredients[0]).toEqual({ name: "chicken breast", qty: 400, unit: "g", aisle: "meat_deli" });
  });

  it("asks once more when the answer does not fit, then uses the fixed one", async () => {
    const ask = vi.fn().mockResolvedValueOnce('{"title":"half').mockResolvedValueOnce(JSON.stringify(ANSWER));
    expect((await extractRecipe(ask, { sourceType: "photo" })).title).toBe("Chicken rice bowl");
    expect(ask.mock.calls).toEqual([[null], ['{"title":"half']]);
  });

  it("gives up with a clean error after two bad answers", async () => {
    const ask = vi.fn().mockResolvedValue(JSON.stringify({ ...ANSWER, servings: "two" }));
    await expect(extractRecipe(ask, { sourceType: "photo" })).rejects.toMatchObject({ code: "bad_output" });
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it("treats no food, no ingredients, or a declined answer as not a recipe", async () => {
    const said = async (raw: string | null) => (await extractRecipe(async () => raw, { sourceType: "photo" })).isRecipe;
    expect(await said(JSON.stringify({ ...ANSWER, isRecipe: false, ingredients: [], steps: [] }))).toBe(false);
    expect(await said(JSON.stringify({ ...ANSWER, ingredients: [] }))).toBe(false);
    expect(await said(null)).toBe(false);
  });

  it("uses our own estimate when the model gives no calories", () => {
    const draft = normalizeRecipeDraft({ ...ANSWER, macrosPerServing: { calories: 0 } }, { sourceType: "photo" });
    expect(draft.calories).toBeGreaterThan(100);
  });

  it("asks every provider for the same strict shape", () => {
    const check = (node: Record<string, unknown>) => {
      if (node.type === "object") {
        expect(node.additionalProperties).toBe(false);
        expect([...(node.required as string[])].sort()).toEqual(Object.keys(node.properties as object).sort());
        Object.values(node.properties as Record<string, Record<string, unknown>>).forEach(check);
      }
      if (node.items) check(node.items as Record<string, unknown>);
    };
    check(RECIPE_JSON_SCHEMA as unknown as Record<string, unknown>);
  });

  it("sends photos to Claude as pictures, and the fix request after a bad answer", async () => {
    env({ ANTHROPIC_API_KEY: "test-key" });
    const sent: { model: string; messages: { role: string; content: unknown }[]; output_config: { format: { type: string } } }[] = [];
    const said = ["not json", JSON.stringify(ANSWER)];
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
      sent.push(JSON.parse(init.body as string));
      return Response.json({ id: "m", type: "message", role: "assistant", model: "x", stop_reason: "end_turn", content: [{ type: "text", text: said.shift() }], usage: { input_tokens: 1000, output_tokens: 200 } });
    }));
    const usage = { provider: "claude" as const, model: "claude-haiku-5-5", inputTokens: 0, outputTokens: 0 };
    const draft = await claudeExtractor.fromImage({ images: [{ base64: "QUJD", mimeType: "image/jpeg" }], signal: AbortSignal.timeout(5000), usage });
    expect(draft).toMatchObject({ title: "Chicken rice bowl", sourceType: "photo" });
    expect(sent[0]).toMatchObject({ model: "claude-haiku-5-5", output_config: { format: { type: "json_schema" } } });
    expect(sent[0].messages[0].content).toMatchObject([{ type: "image", source: { type: "base64", media_type: "image/jpeg", data: "QUJD" } }, { type: "text" }]);
    expect(sent[1].messages.at(-1)).toEqual({ role: "user", content: FIX_PROMPT });
    expect(usage).toMatchObject({ inputTokens: 2000, outputTokens: 400 });
    expect(claudeExtractor.fromVideo).toBeUndefined();
  });

  it("sends mimeType with mediaProcessing on a YouTube link, and keeps mimeType on an uploaded file", async () => {
    env({ GEMINI_API_KEY: "gemini-key" });
    const sent: { contents: { parts: { fileData?: { fileUri?: string; mimeType?: string }; mediaProcessing?: string; videoMetadata?: { endOffset: string } }[] }[] }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      if (String(url).includes(":generateContent")) {
        sent.push(JSON.parse(init.body as string));
        return Response.json({ candidates: [{ content: { role: "model", parts: [{ text: JSON.stringify(ANSWER) }] } }], usageMetadata: { promptTokenCount: 9, candidatesTokenCount: 3 } });
      }
      if (String(url).endsWith("/upload/v1beta/files")) return new Response(null, { headers: { "x-goog-upload-url": "https://generativelanguage.googleapis.com/put-here" } });
      if (String(url).endsWith("/put-here")) return Response.json({ file: { name: "files/abc", uri: "https://generativelanguage.googleapis.com/v1beta/files/abc", state: "ACTIVE" } });
      return Response.json({});
    }));
    const usage = { provider: "gemini" as const, model: "gemini-3.5-flash-lite", inputTokens: 0, outputTokens: 0 };
    await geminiExtractor.fromVideo!({ video: { kind: "youtube", url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" }, maxSeconds: 180, usage, signal: AbortSignal.timeout(5000) });
    const youtube = sent[0].contents[0].parts[0];
    expect(youtube.mediaProcessing).toBe("STATIC");
    expect(youtube.fileData).toEqual({ fileUri: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", mimeType: "video/*" });
    expect(youtube.videoMetadata).toEqual({ endOffset: "180s" });
    await geminiExtractor.fromVideo!({ video: { kind: "file", bytes: new Blob(["video"], { type: "video/mp4" }), mimeType: "video/mp4" }, maxSeconds: 180, usage, signal: AbortSignal.timeout(5000) });
    const uploaded = sent[1].contents[0].parts[0];
    expect(uploaded.mediaProcessing).toBe("STATIC");
    expect(uploaded.fileData?.mimeType).toBe("video/mp4");
    expect(uploaded.videoMetadata).toEqual({ endOffset: "180s" });
  });

  it("treats a YouTube 400 as unreadable only when Gemini says the video cannot be opened", () => {
    expect(youtubeVideoUnreadable(true, 400, "mime_type must be set when media_processing is specified.")).toBe(false);
    expect(youtubeVideoUnreadable(true, 400, "This video is private.")).toBe(true);
    expect(youtubeVideoUnreadable(true, 403, "The video is unavailable.")).toBe(true);
    expect(youtubeVideoUnreadable(true, 404, "Requested entity was not found.")).toBe(true);
    expect(youtubeVideoUnreadable(false, 400, "This video is private.")).toBe(false);
    expect(youtubeVideoUnreadable(true, 500, "This video is private.")).toBe(false);
  });
});

describe("TikTok oEmbed text", () => {
  it("joins the title with any description or caption TikTok returns", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ title: "Weeknight dinner", description: "200g pasta, 2 tbsp butter", caption: "200g pasta, 2 tbsp butter", author_unique_id: "cook" })));
    expect(await tiktokCaption("https://www.tiktok.com/@cook/video/1")).toEqual({
      caption: "Weeknight dinner\n\n200g pasta, 2 tbsp butter",
      creator: "cook",
    });
  });
});

describe("drafts and saved recipes", () => {
  it("still reads the older flat draft", () => {
    expect(normalizeDraft({ title: "Bowl", slot: "lunch", servings: 1, prepMinutes: 12, calories: 300, proteinG: 30, carbs: 20, fat: 8, fiber: 4, ingredients: [{ name: "Rice", qty: 1, unit: "cup" }], steps: ["Mix"] }))
      .toMatchObject({ prepMinutes: 12, calories: 300, proteinG: 30, carbs: 20, fat: 8, fiber: 4, ingredients: [{ name: "Rice", qty: 1, unit: "cup" }] });
    expect(normalizeDraft({})).toEqual(emptyRecipeDraft());
  });

  const saved = {
    id: "cr-12345678-abc", ...normalizeDraft({ ...ANSWER, servings: 4 }), source: "link", portionMultiplier: 1, createdAt: "2026-12-28T00:00:00.000Z", updatedAt: "2026-12-28T00:00:00.000Z",
    sourceUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", creatorHandle: "@cook",
  };

  it("keeps the video link and creator through the database, and drops an unsafe link", () => {
    const [recipe] = normalizeCustomRecipes([saved]);
    expect(recipe).toMatchObject({ source: "link", sourceUrl: saved.sourceUrl, creatorHandle: "@cook" });
    const row = recipeToRow("00000000-0000-0000-0000-000000000000", recipe);
    expect(row).toMatchObject({ source_url: saved.sourceUrl, creator_handle: "@cook" });
    expect(recipeFromRow({ ...row, created_at: saved.createdAt })).toMatchObject({ sourceUrl: saved.sourceUrl, creatorHandle: "@cook" });
    expect(normalizeCustomRecipes([{ ...saved, sourceUrl: "javascript:alert(1)" }])[0].sourceUrl).toBeUndefined();
    // Recipes without a link must save before the new columns exist.
    expect(Object.keys(recipeToRow("u", normalizeCustomRecipes([{ ...saved, sourceUrl: undefined, creatorHandle: undefined }])[0]))).not.toContain("source_url");
  });

  it("puts one person's share on the plan and grocery list, not the whole dish", () => {
    const [recipe] = normalizeCustomRecipes([saved]);
    expect(customRecipeToMeal(recipe).ingredients[0].qty).toBe(100); // 400 g for 4
    expect(customRecipeToMeal({ ...recipe, portionMultiplier: 1.5 }).ingredients[0].qty).toBe(150);
    expect(customRecipeToMeal({ ...recipe, servings: 1 }).ingredients[0].qty).toBe(400);
  });
});

describe("fit to plan", () => {
  const recipe = (names: string[], steps = ["Mix"]) => ({ title: "Dinner", slot: "dinner" as const, steps, ingredients: names.map((name) => ({ name, qty: 1, unit: "count", aisle: "produce" as const })) });

  it("says which portion fits the meal", () => {
    const multiplier = recommendPortionMultiplier({ slot: "lunch", calories: 480, proteinG: 40 }, 2000, 130);
    expect(portionFitText(multiplier, "lunch")).toBe("1.25 servings fits your lunch");
    expect(portionFitText(1, "snack")).toBe("1 serving fits your snack");
  });

  it("warns about dislikes and offers a swap the person does eat", () => {
    expect(recipeWarnings(recipe(["Mushrooms", "Rice"]), ["mushrooms"], "everything")).toEqual([{ text: "Contains mushrooms (in your foods to avoid)", swap: "Try zucchini instead." }]);
    expect(recipeWarnings(recipe(["Mushrooms"]), ["mushrooms", "zucchini"], "everything")[0].swap).toBe("Try eggplant instead.");
    expect(recipeWarnings(recipe(["Salmon fillet"]), ["fish_seafood"], "everything")[0].text).toMatch(/^Contains salmon fillet \(.*in your foods to avoid\)$/);
    expect(recipeWarnings(recipe(["Rice"]), ["mushrooms"], "everything")).toEqual([]);
  });

  it("warns about the diet once per food", () => {
    expect(recipeWarnings(recipe(["Chicken breast", "Rice"]), ["chicken"], "vegetarian")).toEqual([{ text: "Contains chicken breast (you eat vegetarian)", swap: "Try tofu instead." }]);
    expect(recipeWarnings(recipe(["Vegan sausage", "Turkey bacon"]), ["pork"], "everything")).toEqual([]);
    expect(recipeWarnings(recipe(["Bacon"]), ["pork"], "everything")[0].text).toMatch(/^Contains bacon \(.*in your foods to avoid\)$/);
  });
});

describe("browser side", () => {
  it("knows video types from odd phones", () => {
    expect([{ name: "a.MOV", type: "" }, { name: "a.mp4", type: "video/mp4" }, { name: "a.webm", type: "video/webm;codecs=vp9" }, { name: "a.avi", type: "video/avi" }, { name: "x.mov", type: "application/pdf" }].map(videoType))
      .toEqual(["video/quicktime", "video/mp4", "video/webm", null, null]);
    expect(minutesText(180)).toBe("3:00");
  });

  it("only accepts upload names we made in the person's own folder", () => {
    const me = "11111111-1111-4111-8111-111111111111", other = "22222222-2222-4222-8222-222222222222";
    expect(ownsUpload(me, `${me}/${other}.mp4`)).toBe(true);
    for (const path of [`${other}/${me}.mp4`, `${me}/../${other}/${me}.mp4`, `${me}/x.mp4`, `${me}/${other}.exe`, `/${me}/${other}.mp4`]) expect(ownsUpload(me, path)).toBe(false);
  });

  it("offers EasyLean in the phone's share menu and never caches the import page", () => {
    const { share_target } = JSON.parse(read("public/manifest.json"));
    expect(share_target).toMatchObject({ action: "/meals/import/share", method: "POST", enctype: "multipart/form-data" });
    expect(share_target.params.files[0].accept).toEqual(["image/*"]); // a video would be dropped while video import is off
    const pattern = /if \(url\.pathname\.startsWith\("\/_next\/static\/"\).*?\/(\^.*?\$)\/\.test/.exec(read("public/sw.js"))![1];
    expect(new RegExp(pattern).test("/meals/m38.webp")).toBe(true);
    expect(new RegExp(pattern).test("/meals/import")).toBe(false);
  });

  it("shows the estimate note, the rights note, and what is sent", () => {
    expect(read("components/meals/RecipeImportReview.tsx")).toContain("{ESTIMATED_MACROS_NOTE}");
    expect(read("components/meals/RecipeImport.tsx")).toContain("Only import recipes you're allowed to use. We save the recipe, not the video.");
    expect(read("components/meals/RecipeImport.tsx")).toContain("Only import recipes you're allowed to use.");
    expect(read("components/meals/MyRecipes.tsx")).toContain("Bring it from ${importSources(status)}, or type it in.");
    expect(read("components/meals/RecipeImport.tsx")).toContain("Any recipe website");
    expect(read("lib/recipeImport.ts")).toContain("Video import is not available right now. You can still paste or type a recipe.");
    expect(read("app/privacy/privacy.md")).toContain("Google Gemini and Anthropic Claude");
  });
});
