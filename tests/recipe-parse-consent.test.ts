import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

let jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    get: (k: string) => (jar.has(k) ? { value: jar.get(k)! } : undefined),
    set: (k: string, v: string, o: { maxAge: number }) => void (o.maxAge > 0 ? jar.set(k, v) : jar.delete(k)),
  }),
}));

const parseRecipeWithGemini = vi.fn();
vi.mock("@/lib/server/gemini", () => ({
  parseRecipeWithGemini: (...args: unknown[]) => parseRecipeWithGemini(...args),
}));

import { GET as callback } from "@/app/api/auth/callback/route";
import { GET as google } from "@/app/api/auth/google/route";
import { POST as signup } from "@/app/api/auth/signup/route";
import { POST as parseRecipe } from "@/app/api/recipes/parse/route";
import { emptyRecipeDraft } from "@/lib/logic/customRecipes";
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
    parseRecipeWithGemini.mockReset();
    parseRecipeWithGemini.mockResolvedValue({ ...emptyRecipeDraft(), title: "Gemini bowl" });
    await supabase.clear();
    vi.stubGlobal("fetch", vi.fn((url: string, init: RequestInit) => supabase.fetch(url, init)));
    for (const [k, v] of Object.entries({
      SUPABASE_URL: SUPABASE,
      SUPABASE_SECRET_KEY: "sb_secret_x",
      SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x",
      SITE_URL: "https://real.example",
      NEXT_PUBLIC_PAYWALL_ENABLED: "false",
      RECIPE_PHOTO_ENABLED: "",
    })) vi.stubEnv(k, v);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("calls Gemini for a signed-in account that has a consent row", async () => {
    expect((await signup(post("/api/auth/signup", { ...AGREED, email: "parse-ok@example.com", password: PASSWORD }))).status).toBe(200);
    const res = await parseRecipe(post("/api/recipes/parse", { text: PASTE }));
    expect(res.status).toBe(200);
    expect(parseRecipeWithGemini).toHaveBeenCalledTimes(1);
    expect(await res.json()).toMatchObject({ source: "gemini", recipe: { title: "Gemini bowl" } });
  });

  it("returns consent_required and skips Gemini when the signed-in account has no consent row", async () => {
    await google(get("/api/auth/google"));
    const code = await supabase.google("parse-gate@example.com");
    expect((await callback(get(`/api/auth/callback?code=${code}`))).headers.get("location")).toBe("/login");
    const res = await parseRecipe(post("/api/recipes/parse", { text: PASTE }));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "consent_required" });
    expect(parseRecipeWithGemini).not.toHaveBeenCalled();
  });

  it("skips Gemini and returns a local text parse when signed out", async () => {
    const res = await parseRecipe(post("/api/recipes/parse", { text: PASTE }));
    expect(res.status).toBe(200);
    expect(parseRecipeWithGemini).not.toHaveBeenCalled();
    const body = await res.json() as { source: string; recipe: { title: string } };
    expect(body.source).toBe("text");
    expect(body.recipe.title).toMatch(/Greek yogurt/i);
  });

  it("still returns photo_disabled when recipe photo reading is off", async () => {
    const res = await parseRecipe(post("/api/recipes/parse", { imageBase64: "abc", mimeType: "image/jpeg" }));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "photo_disabled" });
    expect(parseRecipeWithGemini).not.toHaveBeenCalled();
  });
});
