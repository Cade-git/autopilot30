import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

let jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    get: (k: string) => (jar.has(k) ? { value: jar.get(k)! } : undefined),
    set: (k: string, v: string, o: { maxAge: number }) => void (o.maxAge > 0 ? jar.set(k, v) : jar.delete(k)),
  }),
}));

vi.mock("@/lib/server/recipeWeb/http", () => ({ addressesOf: vi.fn(), getPage: vi.fn() }));

import { GET as callback } from "@/app/api/auth/callback/route";
import { GET as google } from "@/app/api/auth/google/route";
import { POST as signup } from "@/app/api/auth/signup/route";
import { GET as cleanup } from "@/app/api/cron/recipe-imports-cleanup/route";
import { GET as status } from "@/app/api/recipes/ai-status/route";
import { POST as link } from "@/app/api/recipes/link/route";
import { GET as listRecipes, POST as saveRecipe } from "@/app/api/recipes/route";
import { POST as planMode } from "@/app/api/recipes/plan-mode/route";
import { POST as makePlan } from "@/app/api/plan/route";
import { POST as parse } from "@/app/api/recipes/parse/route";
import { POST as video } from "@/app/api/recipes/video/route";
import { POST as uploadUrl } from "@/app/api/recipes/video/upload-url/route";
import { addressesOf, getPage } from "@/lib/server/recipeWeb/http";
import { VIDEO_NOT_AVAILABLE } from "@/lib/server/recipeAiConfig";
import { FakeSupabase, SUPABASE } from "./fakeSupabase";
import { AGREED } from "./agreed";

const YOUTUBE = "https://www.youtube.com/shorts/dQw4w9WgXcQ";
const ANSWER = {
  isRecipe: true, title: "Garlic pasta", slot: "dinner", servings: 2,
  ingredients: [{ name: "pasta", quantity: 200, unit: "g", note: null, aisle: "pantry_frozen" }],
  steps: ["Boil the pasta."], prepMinutes: 5, cookMinutes: 10,
  macrosPerServing: { calories: 450, protein_g: 15, carbs_g: 80, fat_g: 8, fiber_g: 4 },
  tags: [], creatorHandle: null, confidence: 0.9, missingInfo: [],
};
const post = (path: string, body: unknown = {}, headers: Record<string, string> = {}) =>
  new Request(`http://site.test${path}`, { method: "POST", body: JSON.stringify(body), headers: { host: "site.test", "Content-Type": "application/json", ...headers } });
const get = (path: string, headers: Record<string, string> = {}) => new Request(`http://site.test${path}`, { headers });
const PHOTO = { images: [{ base64: "QUJD", mimeType: "image/jpeg" }] };

describe("recipe import routes", () => {
  let supabase: FakeSupabase;
  /** Every request that left the server, except to the database. */
  let sent: { method: string; url: string; body: string }[];
  let files: Map<string, { size: number; created_at: string }>;
  let ai: () => unknown;
  let aiStatus: number;
  let tiktok: unknown;
  let userId: string;
  const logged: string[] = [];

  const said = (part: string) => sent.filter((r) => `${r.method} ${r.url}`.includes(part));
  const usage = async () => (await supabase.pg.query<Record<string, unknown>>("select * from public.recipe_ai_usage order by created_at")).rows;

  async function outside(input: string | URL | Request, init: RequestInit = {}): Promise<Response> {
    const url = String(input instanceof Request ? input.url : input);
    if (url.startsWith(SUPABASE) && !url.includes("/storage/v1/")) return supabase.fetch(input, init);
    const method = init.method ?? "GET";
    const body = typeof init.body === "string" ? init.body : "";
    sent.push({ method, url, body });
    const text = () => { const a = ai(); return typeof a === "string" ? a : JSON.stringify(a); };
    if (url.includes("/storage/v1/")) {
      const path = decodeURIComponent(new URL(url).pathname);
      const name = path.split("/recipe-imports/")[1];
      if (path.includes("/upload/sign/")) return Response.json({ url: `/object/upload/sign/recipe-imports/${name}?token=t` });
      if (path.includes("/object/info/")) return files.has(name) ? Response.json({ id: "1", name, size: files.get(name)!.size, content_type: "video/mp4" }) : Response.json({ message: "no" }, { status: 404 });
      if (path.includes("/object/list/")) {
        const { prefix } = JSON.parse(body) as { prefix: string };
        if (!prefix) return Response.json([...new Set([...files.keys()].map((f) => f.split("/")[0]))].map((folder) => ({ name: folder, created_at: null })));
        return Response.json([...files].filter(([f]) => f.startsWith(`${prefix}/`)).map(([f, v]) => ({ name: f.split("/")[1], created_at: v.created_at })));
      }
      if (method === "DELETE") {
        for (const f of (JSON.parse(body) as { prefixes: string[] }).prefixes) files.delete(f);
        return Response.json([]);
      }
      return new Response("video bytes");
    }
    if (url.startsWith("https://api.anthropic.com/")) {
      if (aiStatus !== 200) return Response.json({ type: "error", error: { type: "api_error", message: "secret detail" } }, { status: aiStatus });
      return Response.json({ id: "m", type: "message", role: "assistant", model: "x", stop_reason: "end_turn", content: [{ type: "text", text: text() }], usage: { input_tokens: 3000, output_tokens: 500 } });
    }
    if (url.startsWith("https://generativelanguage.googleapis.com/")) {
      if (url.includes(":generateContent")) {
        if (aiStatus !== 200) return Response.json({ error: { message: aiStatus === 400 ? "mime_type must be set when media_processing is specified." : "backend failed" } }, { status: aiStatus });
        return Response.json({ candidates: [{ content: { role: "model", parts: [{ text: text() }] } }], usageMetadata: { promptTokenCount: 9000, candidatesTokenCount: 600, thoughtsTokenCount: 100 } });
      }
      if (url.endsWith("/upload/v1beta/files")) return new Response(null, { headers: { "x-goog-upload-url": "https://generativelanguage.googleapis.com/put-here" } });
      if (url.endsWith("/put-here")) return Response.json({ file: { name: "files/abc", uri: "https://generativelanguage.googleapis.com/v1beta/files/abc", state: "ACTIVE" } });
      return Response.json({});
    }
    if (url.startsWith("https://www.tiktok.com/oembed")) return Response.json(tiktok);
    throw new Error(`Unexpected request to ${url}`);
  }

  async function person(email: string) {
    jar = new Map();
    expect((await signup(post("/api/auth/signup", { ...AGREED, email, password: "long enough" }))).status).toBe(200);
    userId = [...supabase.users.values()].find((u) => u.email === email)!.id;
  }
  /** A finished upload in this person's folder. */
  function uploaded(size = 5_000_000, owner = userId) {
    const path = `${owner}/33333333-3333-4333-8333-333333333333.mp4`;
    files.set(path, { size, created_at: new Date().toISOString() });
    return path;
  }

  beforeAll(async () => {
    supabase = await FakeSupabase.start();
  });
  beforeEach(async () => {
    sent = [];
    files = new Map();
    ai = () => ANSWER;
    aiStatus = 200;
    tiktok = { type: "video", html: "<blockquote></blockquote>" };
    logged.length = 0;
    vi.spyOn(console, "error").mockImplementation((...args) => void logged.push(args.join(" ")));
    await supabase.clear();
    vi.stubGlobal("fetch", vi.fn(outside));
    for (const [k, v] of Object.entries({
      SUPABASE_URL: SUPABASE, SUPABASE_SECRET_KEY: "sb_secret_x", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x", SITE_URL: "https://real.example",
      NEXT_PUBLIC_PAYWALL_ENABLED: "false", ANTHROPIC_API_KEY: "claude-key", GEMINI_API_KEY: "gemini-key", RECIPE_AI_KILL_SWITCH: "", RECIPE_AI_ALLOWLIST: "",
      RECIPE_PHOTO_ENABLED: "", RECIPE_VIDEO_ENABLED: "true", RECIPE_PHOTO_PROVIDER: "", CRON_SECRET: "cron-secret",
      RECIPE_VIDEO_DAILY_LIMIT_PER_USER: "", RECIPE_VIDEO_GLOBAL_DAILY_LIMIT: "", RECIPE_PHOTO_DAILY_LIMIT_PER_USER: "", RECIPE_PHOTO_GLOBAL_DAILY_LIMIT: "", RECIPE_VIDEO_MAX_MB: "",
    })) vi.stubEnv(k, v);
    await person("cook@example.com");
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("refuses strangers, other sites, people without consent, and people not on the list", async () => {
    expect((await video(post("/api/recipes/video", { url: YOUTUBE }, { origin: "https://evil.example" }))).status).toBe(403);
    vi.stubEnv("RECIPE_AI_ALLOWLIST", "someone@example.com");
    for (const res of [await video(post("/v", { url: YOUTUBE })), await parse(post("/p", PHOTO)), await uploadUrl(post("/u", { mimeType: "video/mp4", size: 5 }))]) {
      expect([res.status, await res.json()]).toEqual([403, { error: "not_allowed" }]);
    }
    expect(await (await status()).json()).toMatchObject({ photo: { enabled: false }, video: { enabled: false } });
    vi.stubEnv("RECIPE_AI_ALLOWLIST", "Cook@example.com");
    expect((await video(post("/v", { url: YOUTUBE }))).status).toBe(200);

    jar = new Map();
    for (const res of [await video(post("/v", { url: YOUTUBE })), await parse(post("/p", PHOTO)), await uploadUrl(post("/u")), await status()]) expect(res.status).toBe(401);

    await google(get("/api/auth/google"));
    await callback(get(`/api/auth/callback?code=${await supabase.google("noconsent@example.com")}`));
    for (const res of [await video(post("/v", { url: YOUTUBE })), await parse(post("/p", PHOTO)), await uploadUrl(post("/u")), await status()]) {
      expect([res.status, await res.json()]).toEqual([403, { error: "consent_required" }]);
    }
  });

  describe("from a web page", () => {
    const SITE = "https://www.example-kitchen.com/soup";
    const DATA = `<script type="application/ld+json">${JSON.stringify({ "@type": "Recipe", name: "Tomato soup", recipeYield: "4", recipeIngredient: ["2 cans tomatoes"], recipeInstructions: "Simmer.", nutrition: { calories: "210 kcal", proteinContent: "8 g" } })}</script>`;
    const STORY = `<main><p>${"My grandmother made this every winter. ".repeat(12)}</p><p>Two cans of tomatoes, simmered.</p></main>`;
    const shows = (body: string, status = 200) => vi.mocked(getPage).mockResolvedValue({ status, location: null, type: "text/html", body });
    beforeEach(() => {
      vi.mocked(addressesOf).mockReset().mockResolvedValue(["93.184.216.34"]);
      vi.mocked(getPage).mockReset();
      shows(DATA);
    });

    it("reads the page's own recipe for free, even with AI switched off", async () => {
      vi.stubEnv("RECIPE_AI_KILL_SWITCH", "true");
      const res = await link(post("/l", { url: SITE }));
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({ source: "page", recipe: { title: "Tomato soup", servings: 4, calories: 210, sourceType: "website", siteName: "example-kitchen.com", sourceUrl: SITE } });
      expect(sent).toEqual([]);
      expect(await usage()).toEqual([]);
      expect((await (await status()).json()).link).toEqual({ enabled: true });
    });
    it("asks AI only when the page has no recipe data, and counts it as a photo", async () => {
      shows(STORY);
      const res = await link(post("/l", { url: SITE }));
      expect(await res.json()).toMatchObject({ source: "claude", remainingToday: 9, recipe: { title: "Garlic pasta", sourceType: "website", sourceUrl: SITE, siteName: "example-kitchen.com" } });
      expect(said("api.anthropic.com")[0].body).toContain("Two cans of tomatoes");
      expect((await usage()).map((r) => [r.kind, r.status])).toEqual([["photo", "ok"]]);
      vi.stubEnv("RECIPE_PHOTO_DAILY_LIMIT_PER_USER", "1");
      const over = await link(post("/l", { url: SITE }));
      expect([over.status, (await over.json()).error]).toEqual([429, "daily_limit"]);
      expect(said("api.anthropic.com")).toHaveLength(1);
    });
    it("explains a page it can't read, without spending anything", async () => {
      vi.stubEnv("RECIPE_AI_KILL_SWITCH", "true");
      shows(STORY);
      expect(await (await link(post("/l", { url: SITE }))).json()).toMatchObject({ error: "not_a_recipe" });
      for (const [status, error] of [[403, "site_refused"], [404, "page_missing"], [500, "page_failed"]] as const) {
        shows("", status);
        const res = await link(post("/l", { url: SITE }));
        const said = await res.json();
        expect([res.status, said.error]).toEqual([422, error]);
        expect(said.message.length).toBeGreaterThan(20);
      }
      vi.mocked(addressesOf).mockResolvedValue(["10.0.0.1"]);
      expect((await (await link(post("/l", { url: SITE }))).json()).error).toBe("bad_link");
      expect(await usage()).toEqual([]);
    });
    it("refuses videos, bad addresses, strangers, and the switch being off", async () => {
      expect((await (await link(post("/l", { url: "https://www.youtube.com/@cook" }))).json()).error).toBe("video_link");
      for (const url of ["http://169.254.169.254/latest/meta-data", "http://localhost/admin", "file:///etc/passwd", "", 7]) expect((await link(post("/l", { url }))).status).toBe(400);
      expect(getPage).not.toHaveBeenCalled();
      expect((await link(post("/l", { url: SITE }, { origin: "https://evil.example" }))).status).toBe(403);
      vi.stubEnv("RECIPE_LINK_ENABLED", "false");
      expect(await (await link(post("/l", { url: SITE }))).json()).toEqual({ error: "link_disabled" });
      jar = new Map();
      expect((await link(post("/l", { url: SITE }))).status).toBe(401);
    });
    it("slows down more than ten a minute", async () => {
      const codes: number[] = [];
      for (let i = 0; i < 11; i++) codes.push((await link(post("/l", { url: SITE }))).status);
      expect(codes).toEqual([...Array(10).fill(200), 429]);
    });
  });

  describe("planning from saved recipes", () => {
    const saved = (n: number, extra: object = {}) => ({
      id: `cr-0000000${n}`, title: `Dinner ${n}`, slot: "dinner", servings: 4, prepMinutes: 30, calories: 550, proteinG: 45, carbs: 40, fat: 20, fiber: 6,
      ingredients: [{ name: "beans", qty: 1, unit: "can", aisle: "pantry_frozen" }], steps: ["Cook."], portionMultiplier: 1,
      source: "website", sourceUrl: "https://food.example/a", siteName: "Food Example", createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z", ...extra,
    });
    const list = async () => (await (await listRecipes()).json()) as { recipes: { id: string; pinned?: boolean; siteName?: string }[]; planMode?: string | null };

    it("remembers the choice, the site's name and the pin for that person only", async () => {
      expect((await list()).planMode).toBeNull();
      expect((await planMode(post("/m", { mode: "only" }))).status).toBe(200);
      expect((await planMode(post("/m", { mode: "mix" }))).status).toBe(200);
      expect((await saveRecipe(post("/r", saved(1, { pinned: true })))).status).toBe(200);
      expect(await list()).toMatchObject({ planMode: "mix", recipes: [{ id: "cr-00000001", pinned: true, siteName: "Food Example" }] });
      await saveRecipe(post("/r", saved(1, { pinned: false })));
      expect((await list()).recipes[0].pinned ?? false).toBe(false);
      await person("other@example.com");
      expect(await list()).toEqual({ recipes: [], planMode: null });
    });
    it("refuses other sites, strangers, and unknown choices", async () => {
      expect((await planMode(post("/m", { mode: "only" }, { origin: "https://evil.example" }))).status).toBe(403);
      expect((await planMode(post("/m", { mode: "all" }))).status).toBe(400);
      jar = new Map();
      expect((await planMode(post("/m", { mode: "only" }))).status).toBe(401);
    });
    it("builds a plan around the recipes that are sent", async () => {
      const answers = { sex: "female", age: 35, heightCm: 165, startWeightKg: 80, goalWeightKg: 70, activityLevel: "light", dietPreference: "everything", mealsPerDay: 3, startDate: "2026-12-28", library: "test" };
      const dinners = async (recipePlan?: object) => {
        const res = await makePlan(post("/api/plan", { ...answers, customRecipes: [1, 2, 3, 4].map((n) => saved(n)), recipePlan }));
        expect(res.status).toBe(200);
        const { plan } = (await res.json()) as { plan: { meals: { slot: string; mealId: string }[] }[] };
        return plan.slice(0, 7).map((d) => d.meals.find((m) => m.slot === "dinner")!.mealId);
      };
      expect((await dinners({ mode: "only" })).every((id) => id.startsWith("cr-"))).toBe(true);
      expect((await dinners({ mode: "off" })).some((id) => id.startsWith("cr-"))).toBe(false);
    });
  });

  it("returns a quiet not-available answer from the video routes when video import is off", async () => {
    for (const value of ["", "false"]) {
      vi.stubEnv("RECIPE_VIDEO_ENABLED", value);
      for (const res of [await video(post("/v", { url: YOUTUBE })), await uploadUrl(post("/u", { mimeType: "video/mp4", size: 5 }))]) {
        expect(res.status).toBe(403);
        expect(await res.json()).toEqual({ error: "video_disabled", message: VIDEO_NOT_AVAILABLE });
      }
      expect(await (await status()).json()).toMatchObject({ photo: { enabled: true }, video: { enabled: false, remainingToday: 0 } });
    }
    expect(sent).toEqual([]);
  });

  it("stops both at once with the kill switch", async () => {
    vi.stubEnv("RECIPE_AI_KILL_SWITCH", "true");
    expect(await (await video(post("/v", { url: YOUTUBE }))).json()).toEqual({ error: "video_disabled", message: VIDEO_NOT_AVAILABLE });
    expect(await (await parse(post("/p", PHOTO))).json()).toEqual({ error: "photo_disabled" });
    expect(await (await status()).json()).toMatchObject({ photo: { enabled: false, remainingToday: 0 }, video: { enabled: false, remainingToday: 0 } });
    const pasted = await parse(post("/p", { text: "Soup\n1 cup broth" }));
    expect([pasted.status, (await pasted.json()).source]).toEqual([200, "text"]);
    expect(sent).toEqual([]);
  });

  it("reads photos with Claude, counts them, and logs the cost without the content", async () => {
    const res = await parse(post("/p", { images: [...PHOTO.images, ...PHOTO.images] }));
    expect(await res.json()).toMatchObject({ source: "claude", remainingToday: 9, recipe: { title: "Garlic pasta", sourceType: "photo", isRecipe: true } });
    const [row] = await usage();
    expect(row).toMatchObject({ kind: "photo", provider: "claude", model: "claude-haiku-5-5", status: "ok", input_tokens: 3000, output_tokens: 500 });
    expect(Number(row.est_cost_usd)).toBeCloseTo(0.00055);
    expect(JSON.stringify(row)).not.toContain("QUJD");
    expect(await (await status()).json()).toMatchObject({ photo: { enabled: true, remainingToday: 9, dailyLimit: 10 }, video: { enabled: true, remainingToday: 3, maxSeconds: 180, maxMb: 50 } });
    expect((await parse(post("/p", { images: Array(5).fill(PHOTO.images[0]) }))).status).toBe(400);
    expect((await parse(post("/p", { images: [{ base64: "QUJD", mimeType: "image/svg+xml" }] }))).status).toBe(400);
  });

  it("reads photos with Gemini when Claude has no key, and says so when nobody can read a video", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect((await (await parse(post("/p", PHOTO))).json()).source).toBe("gemini");
    vi.stubEnv("ANTHROPIC_API_KEY", "claude-key");
    vi.stubEnv("GEMINI_API_KEY", "");
    const res = await video(post("/v", { url: YOUTUBE }));
    expect([res.status, (await res.json()).message]).toEqual([503, "Video import is temporarily unavailable."]);
  });

  it("gives YouTube links to Gemini by address, with only the allowed length", async () => {
    const res = await video(post("/v", { url: YOUTUBE, caption: "2 cloves garlic" }));
    expect(await res.json()).toMatchObject({ source: "gemini", remainingToday: 2, recipe: { sourceType: "link", sourceUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" } });
    expect(sent).toHaveLength(1); // we never open the video ourselves
    const { parts } = JSON.parse(sent[0].body).contents[0];
    expect(parts[0]).toEqual({ fileData: { fileUri: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", mimeType: "video/*" }, mediaProcessing: "STATIC", videoMetadata: { endOffset: "180s" } });
    expect(JSON.stringify(parts)).toContain("2 cloves garlic");
    expect(JSON.stringify(parts)).toMatch(/spoken quantities/);
    expect(sent[0].url).not.toContain("gemini-key");
    expect((await usage())[0]).toMatchObject({ kind: "video", input_tokens: 9000, output_tokens: 700 });
  });

  it("treats a YouTube 400 from our request as a provider failure, and a private video as unreadable", async () => {
    aiStatus = 400;
    const bad = await video(post("/v", { url: YOUTUBE }));
    expect([bad.status, (await bad.json()).error]).toEqual([502, "try_again"]);
    expect(logged.join()).toContain("mime_type must be set when media_processing is specified.");
    expect(logged.join()).not.toContain("gemini-key");
    aiStatus = 200;
  });

  it("refuses other hosts without opening them or counting", async () => {
    for (const url of ["https://evil.example/video.mp4", "http://169.254.169.254/", "https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ"]) {
      const res = await video(post("/v", { url }));
      expect([res.status, (await res.json()).error]).toEqual([400, "bad_link"]);
    }
    expect(sent).toEqual([]);
    expect(await usage()).toEqual([]);
  });

  it("asks for an upload for Instagram, and for TikTok without a recipe in the caption", async () => {
    const insta = await video(post("/v", { url: "https://www.instagram.com/reel/abc/" }));
    expect(await insta.json()).toMatchObject({ error: "needs_upload", message: expect.stringContaining("Instagram doesn't let apps pull videos") });
    expect(sent).toEqual([]);
    const tik = await video(post("/v", { url: "https://www.tiktok.com/@cook/video/1" }));
    expect(await tik.json()).toMatchObject({ error: "needs_upload", message: "We couldn't read this TikTok. Paste the caption or save the video and upload it." });
    expect(sent.map((r) => r.url)).toEqual(["https://www.tiktok.com/oembed?url=https%3A%2F%2Fwww.tiktok.com%2F%40cook%2Fvideo%2F1"]);
    expect(await usage()).toEqual([]);
  });

  it("reads a recipe from a TikTok caption, from TikTok or pasted", async () => {
    tiktok = { title: "Garlic pasta: 200g pasta, 2 tbsp butter", author_unique_id: "cook" };
    expect(await (await video(post("/v", { url: "https://www.tiktok.com/@cook/video/1" }))).json()).toMatchObject({ recipe: { sourceType: "link", creatorHandle: "@cook", sourceUrl: "https://www.tiktok.com/@cook/video/1" } });
    expect(JSON.parse(said(":generateContent")[0].body).contents[0].parts[0].text).toContain("200g pasta");
    tiktok = { title: "Weeknight dinner", description: "Garlic pasta: 200g pasta, 2 tbsp butter", author_unique_id: "cook" };
    expect((await video(post("/v", { url: "https://www.tiktok.com/@cook/video/1" }))).status).toBe(200);
    expect(JSON.parse(said(":generateContent").at(-1)!.body).contents[0].parts[0].text).toContain("200g pasta");
    tiktok = {};
    expect((await video(post("/v", { url: "https://www.tiktok.com/@cook/video/1", caption: "200g pasta, 2 tbsp butter" }))).status).toBe(200);
  });

  it("gives a one-time upload address in the person's own folder, for allowed files only", async () => {
    const res = await uploadUrl(post("/u", { mimeType: "video/quicktime", size: 1000 }));
    const made = await res.json();
    expect(made.path).toMatch(new RegExp(`^${userId}/[0-9a-f-]{36}\\.mov$`));
    expect(made.uploadUrl).toContain(`${SUPABASE}/storage/v1/object/upload/sign/recipe-imports/`);
    expect((await uploadUrl(post("/u", { mimeType: "video/mp4", size: 51 * 1024 * 1024 }))).status).toBe(413);
    expect((await uploadUrl(post("/u", { mimeType: "text/html", size: 5 }))).status).toBe(400);
    expect(await usage()).toEqual([]);
  });

  it("deletes the video from our storage and Gemini after it is read", async () => {
    const path = uploaded();
    expect((await (await video(post("/v", { path }))).json()).recipe).toMatchObject({ title: "Garlic pasta", sourceType: "video" });
    expect(files.size).toBe(0);
    expect(said("DELETE https://generativelanguage.googleapis.com/v1beta/files/abc")).toHaveLength(1);
  });

  it("deletes the video after a failure too, gives the import back, and keeps the provider's words out of the log", async () => {
    aiStatus = 500;
    const path = uploaded();
    const res = await video(post("/v", { path, caption: "private caption" }));
    expect([res.status, (await res.json()).error]).toEqual([502, "try_again"]);
    expect(files.size).toBe(0);
    expect(said("DELETE https://generativelanguage.googleapis.com/v1beta/files/abc")).toHaveLength(1);
    expect((await usage()).map((r) => r.status)).toEqual(["error"]);
    expect((await (await status()).json()).video.remainingToday).toBe(3);
    expect(logged.join()).toContain("Gemini answered 500");
    expect(logged.join()).not.toContain("private caption");
  });

  it("deletes a video that is too large without reading it, and never touches someone else's", async () => {
    const path = uploaded(51 * 1024 * 1024);
    expect((await video(post("/v", { path }))).status).toBe(413);
    expect(files.size).toBe(0);
    const theirs = uploaded(1000, "44444444-4444-4444-8444-444444444444");
    expect((await video(post("/v", { path: theirs }))).status).toBe(400);
    expect(files.has(theirs)).toBe(true);
    expect(said("generativelanguage")).toEqual([]);
    expect(await usage()).toEqual([]);
  });

  it("asks again after a bad answer, and gives the import back after two", async () => {
    const answers: unknown[] = ["oops", ANSWER];
    ai = () => answers.shift();
    expect((await video(post("/v", { url: YOUTUBE }))).status).toBe(200);
    expect(said(":generateContent")).toHaveLength(2);
    ai = () => "oops";
    expect((await video(post("/v", { url: YOUTUBE }))).status).toBe(502);
    expect((await usage()).map((r) => r.status)).toEqual(["ok", "error"]);
  });

  it("counts a video without a recipe", async () => {
    ai = () => ({ ...ANSWER, isRecipe: false, ingredients: [], steps: [] });
    const res = await video(post("/v", { url: YOUTUBE }));
    expect([res.status, await res.json()]).toEqual([422, { error: "not_a_recipe", message: "We couldn't find a recipe in that. Try another link, video, or photo." }]);
    expect((await (await status()).json()).video.remainingToday).toBe(2);
  });

  it("stops one person at their cap and everyone at the shared one", async () => {
    for (let i = 0; i < 3; i++) expect((await video(post("/v", { url: YOUTUBE }))).status).toBe(200);
    const over = await video(post("/v", { url: YOUTUBE }));
    expect([over.status, await over.json()]).toEqual([429, { error: "daily_limit", message: "You've used today's 3 video imports. They reset at midnight." }]);
    expect((await parse(post("/p", PHOTO))).status).toBe(200); // photos have their own cap
    expect(said(":generateContent")).toHaveLength(3);

    await person("second@example.com");
    vi.stubEnv("RECIPE_VIDEO_GLOBAL_DAILY_LIMIT", "3");
    const busy = await video(post("/v", { url: YOUTUBE }));
    expect([busy.status, (await busy.json()).message]).toEqual([429, "Video import is busy today. Try again tomorrow."]);
    expect((await (await status()).json()).video).toMatchObject({ enabled: true, remainingToday: 0 });
  });

  it("limits bursts to 5 a minute per person", async () => {
    const answers = [];
    for (let i = 0; i < 6; i++) answers.push((await video(post("/v", { url: "nope" }))).status);
    expect(answers).toEqual([400, 400, 400, 400, 400, 429]);
  });

  it("falls back to our own text reader when the cap is used up", async () => {
    vi.stubEnv("RECIPE_PHOTO_DAILY_LIMIT_PER_USER", "1");
    expect((await (await parse(post("/p", { text: "Soup\n1 cup broth" }))).json()).source).toBe("claude");
    expect((await (await parse(post("/p", { text: "Soup\n1 cup broth" }))).json()).source).toBe("text");
  });

  it("closes imports when the counts can't be read", async () => {
    supabase.before = (_m, path) => { if (path.includes("recipe_ai")) throw new TypeError("down"); };
    expect((await video(post("/v", { url: YOUTUBE }))).status).toBe(503);
    expect(sent).toEqual([]);
    expect((await (await status()).json()).video.enabled).toBe(false);
  });

  it("cleans up old uploads for the scheduler only", async () => {
    const old = `${userId}/33333333-3333-4333-8333-333333333333.mp4`, fresh = `${userId}/55555555-5555-4555-8555-555555555555.mp4`;
    files.set(old, { size: 1, created_at: new Date(Date.now() - 25 * 3600_000).toISOString() });
    files.set(fresh, { size: 1, created_at: new Date().toISOString() });
    expect((await cleanup(get("/c"))).status).toBe(401);
    expect((await cleanup(get("/c", { authorization: "Bearer wrong" }))).status).toBe(401);
    vi.stubEnv("CRON_SECRET", "");
    expect((await cleanup(get("/c", { authorization: "Bearer " }))).status).toBe(401);
    expect(files.size).toBe(2);
    vi.stubEnv("CRON_SECRET", "cron-secret");
    expect(await (await cleanup(get("/c", { authorization: "Bearer cron-secret" }))).json()).toEqual({ ok: true, deleted: 1 });
    expect([...files.keys()]).toEqual([fresh]);
  });

  describe("the quota in the database", () => {
    const take = async (user = userId, kind = "video", mine = 3, all = 1000) =>
      (await supabase.pg.query<{ v: { allowed: boolean; id: string; reason: string; remaining: number } }>("select public.consume_recipe_ai_quota($1, $2, $3, $4) as v", [user, kind, mine, all])).rows[0].v;

    it("lets only one through when many ask for the last place", async () => {
      await take();
      await take();
      const answers = await Promise.all(Array.from({ length: 8 }, () => take()));
      expect(answers.filter((a) => a.allowed)).toHaveLength(1);
      const { rows } = await supabase.pg.query<{ src: string }>("select prosrc as src from pg_proc where proname = 'consume_recipe_ai_quota'");
      // The lock must come before anything is counted.
      expect(rows[0].src.indexOf("pg_advisory_xact_lock")).toBeLessThan(rows[0].src.indexOf("select count"));
      expect(rows[0].src).toContain("pg_advisory_xact_lock");
      expect((await usage()).filter((r) => r.status === "blocked")).toHaveLength(1);
    });

    it("gives a failed import back, but not forever", async () => {
      for (let i = 0; i < 3; i++) {
        const { id } = await take(userId, "video", 1);
        await supabase.pg.query("select public.finish_recipe_ai_usage($1, 'error', 'gemini', 'm', 0, 0, null, 5)", [id]);
      }
      expect(await take(userId, "video", 1)).toMatchObject({ allowed: false, reason: "tries" });
    });

    it("starts a new day at midnight in Chicago, summer and winter", async () => {
      const day = async (at: string) => (await supabase.pg.query<{ d: string }>("select public.recipe_ai_day($1)::text as d", [at])).rows[0].d;
      expect([await day("2026-07-01T04:59:59Z"), await day("2026-07-01T05:00:00Z")]).toEqual(["2026-06-30", "2026-07-01"]);
      expect([await day("2026-12-28T05:59:59Z"), await day("2026-12-28T06:00:00Z")]).toEqual(["2026-12-27", "2026-12-28"]);
      for (let i = 0; i < 3; i++) await take();
      expect((await take()).allowed).toBe(false);
      await supabase.pg.exec("update public.recipe_ai_usage set day = day - 1");
      expect(await take()).toMatchObject({ allowed: true, remaining: 2 });
    });

    it("lets people see only their own rows, and change nothing", async () => {
      await take();
      const token = (id: string) => `x.${Buffer.from(JSON.stringify({ sub: id, session_id: id, exp: 9e9, role: "authenticated" })).toString("base64url")}.x`;
      const other = "44444444-4444-4444-8444-444444444444";
      expect(await supabase.as(token(userId), "select id from public.recipe_ai_usage")).toHaveLength(1);
      expect(await supabase.as(token(other), "select id from public.recipe_ai_usage")).toHaveLength(0);
      for (const sql of [
        "delete from public.recipe_ai_usage", "update public.recipe_ai_usage set status = 'error'", `insert into public.recipe_ai_usage (user_id, kind, status) values ('${userId}', 'video', 'ok')`,
        `select public.consume_recipe_ai_quota('${userId}', 'video', 99, 99)`, `select public.recipe_ai_usage_today('${userId}')`,
        `select public.finish_recipe_ai_usage(gen_random_uuid(), 'error', '', '', 0, 0, 0, 0)`,
      ]) await expect(supabase.as(token(userId), sql)).rejects.toThrow(/permission denied/);
    });
  });
});

describe("the migration with Supabase Storage", () => {
  it("makes a private bucket where people can only add to their own folder, and can run twice", async () => {
    const supabase = await FakeSupabase.start(`
      create schema storage;
      create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
      create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text);
      alter table storage.objects enable row level security;
      grant usage on schema storage to authenticated; grant all on storage.objects to authenticated;`);
    const { readFileSync } = await import("node:fs");
    await supabase.pg.exec(readFileSync("supabase/migrations/094_recipe_ai_import.sql", "utf8"));
    expect((await supabase.pg.query("select id, public, file_size_limit::int as size from storage.buckets")).rows).toEqual([{ id: "recipe-imports", public: false, size: 52428800 }]);
    const me = "11111111-1111-4111-8111-111111111111";
    const token = `x.${Buffer.from(JSON.stringify({ sub: me })).toString("base64url")}.x`;
    const add = (path: string) => supabase.as(token, "insert into storage.objects (bucket_id, name) values ('recipe-imports', $1)", [path]);
    await add(`${me}/a.mp4`);
    await expect(add("22222222-2222-4222-8222-222222222222/a.mp4")).rejects.toThrow(/row-level security/);
    expect(await supabase.as(token, "select * from storage.objects")).toEqual([]);
  });
});
