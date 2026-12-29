import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

let jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    get: (k: string) => (jar.has(k) ? { value: jar.get(k)! } : undefined),
    set: (k: string, v: string, o: { maxAge: number }) => void (o.maxAge > 0 ? jar.set(k, v) : jar.delete(k)),
  }),
}));

const fromText = vi.fn();
vi.mock("@/lib/server/recipeAi/claude", () => ({
  claudeExtractor: { fromText: (...args: unknown[]) => fromText(...args), fromImage: vi.fn() },
}));

import { GET as callback } from "@/app/api/auth/callback/route";
import { GET as google } from "@/app/api/auth/google/route";
import { POST as signup } from "@/app/api/auth/signup/route";
import { POST as parseRecipe } from "@/app/api/recipes/parse/route";
import { emptyRecipeDraft, normalizeRecipeDraft } from "@/lib/logic/customRecipes";
import { FakeSupabase, SUPABASE } from "./fakeSupabase";
import { AGREED } from "./agreed";

const PASSWORD = "long enough";
const PASTE = "Greek yogurt bowl\n1 cup Greek yogurt\nTop with berries.";
const post = (path: string, body: unknown = {}) =>
  new Request(`http://site.test${path}`, {
    method: "POST",
    body: JSON.stringify(body),
    headers: { host: "site.test", "Content-Type": "application/json" },
  });
const get = (path: string) => new Request(`http://site.test${path}`);

describe("recipe parse consent gate", () => {
  let supabase: FakeSupabase;

  beforeAll(async () => {
    supabase = await FakeSupabase.start();
  });
  beforeEach(async () => {
    jar = new Map();
    fromText.mockReset();
    fromText.mockResolvedValue(normalizeRecipeDraft({ ...emptyRecipeDraft(), title: "AI bowl", isRecipe: true }, { sourceType: "photo" }));
    await supabase.clear();
    vi.stubGlobal("fetch", vi.fn((url: string, init: RequestInit) => supabase.fetch(url, init)));
    for (const [k, v] of Object.entries({
      SUPABASE_URL: SUPABASE,
      SUPABASE_SECRET_KEY: "sb_secret_x",
      SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x",
      SITE_URL: "https://real.example",
      NEXT_PUBLIC_PAYWALL_ENABLED: "false",
      RECIPE_PHOTO_ENABLED: "",
      RECIPE_AI_KILL_SWITCH: "",
      ANTHROPIC_API_KEY: "test-key",
    })) vi.stubEnv(k, v);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("asks the AI for a signed-in account that has a consent row", async () => {
    expect((await signup(post("/api/auth/signup", { ...AGREED, email: "parse-ok@example.com", password: PASSWORD }))).status).toBe(200);
    const res = await parseRecipe(post("/api/recipes/parse", { text: PASTE }));
    expect(res.status).toBe(200);
    expect(fromText).toHaveBeenCalledTimes(1);
    expect(await res.json()).toMatchObject({ source: "claude", recipe: { title: "AI bowl" } });
  });

  it("returns consent_required and skips the AI when the signed-in account has no consent row", async () => {
    await google(get("/api/auth/google"));
    const code = await supabase.google("parse-gate@example.com");
    expect((await callback(get(`/api/auth/callback?code=${code}`))).headers.get("location")).toBe("/login");
    const res = await parseRecipe(post("/api/recipes/parse", { text: PASTE }));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "consent_required" });
    expect(fromText).not.toHaveBeenCalled();
  });

  it("skips the AI and returns a local text parse when signed out", async () => {
    const res = await parseRecipe(post("/api/recipes/parse", { text: PASTE }));
    expect(res.status).toBe(200);
    expect(fromText).not.toHaveBeenCalled();
    const body = await res.json() as { source: string; recipe: { title: string } };
    expect(body.source).toBe("text");
    expect(body.recipe.title).toMatch(/Greek yogurt/i);
  });

  it("returns photo_disabled when recipe photo reading is off", async () => {
    expect((await signup(post("/api/auth/signup", { ...AGREED, email: "parse-off@example.com", password: PASSWORD }))).status).toBe(200);
    vi.stubEnv("RECIPE_PHOTO_ENABLED", "false");
    const res = await parseRecipe(post("/api/recipes/parse", { imageBase64: "abcd", mimeType: "image/jpeg" }));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "photo_disabled" });
    expect(fromText).not.toHaveBeenCalled();
  });
});
