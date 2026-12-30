import { readFileSync } from "node:fs";
import path from "node:path";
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

import { POST as agree } from "@/app/api/auth/agree/route";
import { POST as link } from "@/app/api/recipes/link/route";
import { POST as parse } from "@/app/api/recipes/parse/route";
import { POST as saveRecipe } from "@/app/api/recipes/route";
import { POST as video } from "@/app/api/recipes/video/route";
import { POST as uploadUrl } from "@/app/api/recipes/video/upload-url/route";
import { POST as signup } from "@/app/api/auth/signup/route";
import { POST as sync } from "@/app/api/sync/route";
import robots from "@/app/robots";
import { PRIVACY_VERSION, TERMS_VERSION } from "@/lib/legalVersions";
import { forgetConsent } from "@/lib/server/consent";
import { addressesOf, getPage } from "@/lib/server/recipeWeb/http";
import { FakeSupabase, SUPABASE } from "./fakeSupabase";
import { AGREED } from "./agreed";
import { CONSENT_VERSION } from "@/lib/consentVersion";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
const post = (pathName: string, body: unknown = {}) =>
  new Request(`http://site.test${pathName}`, { method: "POST", body: JSON.stringify(body), headers: { host: "site.test", "Content-Type": "application/json" } });
const PHOTO = { images: [{ base64: "QUJD", mimeType: "image/jpeg" }] };
const YOUTUBE = "https://www.youtube.com/shorts/dQw4w9WgXcQ";
const SITE = "https://www.example-kitchen.com/soup";
const DATA = `<script type="application/ld+json">${JSON.stringify({ "@type": "Recipe", name: "Tomato soup", recipeYield: "4", recipeIngredient: ["2 cans tomatoes"], recipeInstructions: "Simmer." })}</script>`;
const MANUAL = {
  id: "cr-manual001", title: "Typed soup", slot: "dinner", servings: 2, prepMinutes: 20, calories: 300, proteinG: 12, carbs: 30, fat: 8, fiber: 4,
  ingredients: [{ name: "tomato", qty: 2, unit: "can", aisle: "pantry_frozen" }], steps: ["Simmer."], portionMultiplier: 1,
  source: "manual", createdAt: "2026-12-29T00:00:00.000Z", updatedAt: "2026-12-29T00:00:00.000Z",
};

describe("recipe import re-consent", () => {
  let supabase: FakeSupabase;
  let userId: string;

  beforeAll(async () => {
    supabase = await FakeSupabase.start();
  });
  beforeEach(async () => {
    jar = new Map();
    await supabase.clear();
    vi.stubGlobal("fetch", vi.fn((url: string, init: RequestInit) => {
      const href = String(url);
      if (href.startsWith(SUPABASE) && href.includes("/storage/v1/")) {
        const path = decodeURIComponent(new URL(href).pathname);
        const name = path.split("/recipe-imports/")[1] ?? "file";
        if (path.includes("/upload/sign/")) return Promise.resolve(Response.json({ url: `/object/upload/sign/recipe-imports/${name}?token=t` }));
        return Promise.resolve(Response.json({}));
      }
      if (href.startsWith(SUPABASE)) return supabase.fetch(url, init);
      if (href.startsWith("https://api.anthropic.com/")) {
        return Promise.resolve(Response.json({
          id: "m", type: "message", role: "assistant", model: "x", stop_reason: "end_turn",
          content: [{ type: "text", text: JSON.stringify({
            isRecipe: true, title: "Garlic pasta", slot: "dinner", servings: 2,
            ingredients: [{ name: "pasta", quantity: 200, unit: "g", note: null, aisle: "pantry_frozen" }],
            steps: ["Boil the pasta."], prepMinutes: 5, cookMinutes: 10,
            macrosPerServing: { calories: 450, protein_g: 15, carbs_g: 80, fat_g: 8, fiber_g: 4 },
            tags: [], creatorHandle: null, confidence: 0.9, missingInfo: [],
          }) }],
          usage: { input_tokens: 10, output_tokens: 10 },
        }));
      }
      if (href.startsWith("https://generativelanguage.googleapis.com/")) {
        return Promise.resolve(Response.json({
          candidates: [{ content: { role: "model", parts: [{ text: JSON.stringify({
            isRecipe: true, title: "Garlic pasta", slot: "dinner", servings: 2,
            ingredients: [{ name: "pasta", quantity: 200, unit: "g", note: null, aisle: "pantry_frozen" }],
            steps: ["Boil the pasta."], prepMinutes: 5, cookMinutes: 10,
            macrosPerServing: { calories: 450, protein_g: 15, carbs_g: 80, fat_g: 8, fiber_g: 4 },
            tags: [], creatorHandle: null, confidence: 0.9, missingInfo: [],
          }) }] } }],
          usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 10 },
        }));
      }
      throw new Error(`Unexpected request to ${href}`);
    }));
    for (const [k, v] of Object.entries({
      SUPABASE_URL: SUPABASE, SUPABASE_SECRET_KEY: "sb_secret_x", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x", SITE_URL: "https://real.example",
      NEXT_PUBLIC_PAYWALL_ENABLED: "false", ANTHROPIC_API_KEY: "claude-key", GEMINI_API_KEY: "gemini-key", CLIENT_IP_HEADER: "x-ip",
      RECIPE_VIDEO_ENABLED: "true",
    })) vi.stubEnv(k, v);
    vi.mocked(addressesOf).mockReset().mockResolvedValue(["93.184.216.34"]);
    vi.mocked(getPage).mockReset().mockResolvedValue({ status: 200, location: null, type: "text/html", body: DATA });
    expect((await signup(post("/api/auth/signup", { ...AGREED, email: "reconsent@example.com", password: "long enough" }))).status).toBe(200);
    userId = [...supabase.users.values()].find((u) => u.email === "reconsent@example.com")!.id;
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  const rows = () =>
    supabase.pg.query<{ terms_version: string; privacy_version: string; method: string; user_agent: string | null; ip_hash: string | null }>(
      "select terms_version, privacy_version, method, user_agent, ip_hash from public.consent_events order by id",
    );

  async function ageConsent() {
    await supabase.pg.query("update public.consent_events set terms_version = $1, privacy_version = $2 where user_id = $3", ["2026-12-28.3", "2026-12-28.3", userId]);
    forgetConsent(userId);
  }

  it("returns 403 on each import route when the consent row is an older version", async () => {
    await ageConsent();
    for (const res of [
      await link(post("/api/recipes/link", { url: SITE })),
      await parse(post("/api/recipes/parse", PHOTO)),
      await parse(post("/api/recipes/parse", { text: "Soup\n1 cup broth" })),
      await uploadUrl(post("/api/recipes/video/upload-url", { mimeType: "video/mp4", size: 1000 })),
      await video(post("/api/recipes/video", { url: YOUTUBE })),
    ]) {
      expect([res.status, await res.json()]).toEqual([403, { error: "consent_required" }]);
    }
    expect(getPage).not.toHaveBeenCalled();
  });

  it("lets a current-version consent row through the import routes", async () => {
    expect((await (await rows()).rows)[0]).toMatchObject({ terms_version: TERMS_VERSION, privacy_version: PRIVACY_VERSION });
    expect((await link(post("/api/recipes/link", { url: SITE }))).status).toBe(200);
    expect((await parse(post("/api/recipes/parse", PHOTO))).status).toBe(200);
    expect((await parse(post("/api/recipes/parse", { text: "Soup\n1 cup broth" }))).status).toBe(200);
    expect((await uploadUrl(post("/api/recipes/video/upload-url", { mimeType: "video/mp4", size: 1000 }))).status).toBe(200);
    expect((await video(post("/api/recipes/video", { url: YOUTUBE }))).status).toBe(200);
  });

  it("inserts a new consent row when agree is called with older versions, and stays idempotent for the current versions", async () => {
    await ageConsent();
    expect((await agree(post("/api/auth/agree", { agreed: true }))).status).toBe(400);
    expect((await agree(post("/api/auth/agree", AGREED))).status).toBe(200);
    expect((await rows()).rows.map(({ terms_version, privacy_version, method }) => ({ terms_version, privacy_version, method }))).toEqual([
      { terms_version: "2026-12-28.3", privacy_version: "2026-12-28.3", method: "email" },
      { terms_version: TERMS_VERSION, privacy_version: PRIVACY_VERSION, method: "email" },
    ]);
    expect((await agree(post("/api/auth/agree", AGREED))).status).toBe(200);
    expect((await rows()).rows).toHaveLength(2);
    expect((await parse(post("/api/recipes/parse", { text: "Soup\n1 cup broth" }))).status).toBe(200);
  });

  it("lets a person with an older consent row keep using the app and type a recipe manually", async () => {
    await ageConsent();
    expect((await sync(post("/api/sync", { user: userId, since: 0, changes: {} }))).status).toBe(200);
    const saved = await saveRecipe(post("/api/recipes", MANUAL));
    expect(saved.status).toBe(200);
    expect(await saved.json()).toMatchObject({ ok: true, recipe: { id: "cr-manual001", title: "Typed soup", source: "manual" } });
  });

  it("shows the Legal re-consent prompt with an unchecked box, and keeps the pasted-text notice", () => {
    const prompt = read("components/meals/ImportConsentPrompt.tsx");
    expect(prompt).toContain("Updated Terms and Privacy Policy");
    expect(prompt).toContain("Recipe import can send photos, pasted text, and website text to Anthropic, or to Google if Anthropic is not set up or Gemini is selected instead. Videos, including their sound, YouTube links, and TikTok captions go only to Google. We currently use Google's unpaid Gemini API service, so Google may use the content we send to improve its products, and human reviewers may read it.");
    expect(prompt).toContain("Recipe import can send photos, pasted text, and website text to Anthropic, or to Google if Anthropic is not set up or Gemini is selected instead. We currently use Google's unpaid Gemini API service, so Google may use the content we send to improve its products, and human reviewers may read it.");
    expect(prompt).toContain("I agree to the updated");
    expect(prompt).toContain("including the recipe import processing described above.");
    expect(prompt).toContain("Agree and continue");
    expect(prompt).toContain("Not now");
    expect(prompt).toContain("useState(false)");
    expect(prompt).not.toContain("defaultChecked");
    expect(prompt).toContain("agreed: true, consentVersion: CONSENT_VERSION");
    expect(read("components/meals/MyRecipes.tsx")).toContain("Bring it from a website, a video, or a photo, or type it in.");
    expect(read("components/meals/MyRecipes.tsx")).toContain("Bring it from a website or a photo, or type it in.");
    expect(read("components/meals/MyRecipes.tsx")).toContain("If you&apos;re signed in, we send the recipe text you paste to Anthropic (Claude)");
    expect(read("components/meals/RecipePlanControl.tsx")).toContain("<AllergenNote />");
  });

  it("lets the import re-consent prompt succeed against the agree route and writes the consent proof row", async () => {
    await ageConsent();
    expect((await parse(post("/api/recipes/parse", { text: "Soup\n1 cup broth" }))).status).toBe(403);
    const agreed = await agree(new Request("http://site.test/api/auth/agree", {
      method: "POST",
      body: JSON.stringify({ agreed: true, consentVersion: CONSENT_VERSION }),
      headers: { host: "site.test", "Content-Type": "application/json", "user-agent": "Import Browser 1", "x-ip": "203.0.113.40" },
    }));
    expect(agreed.status).toBe(200);
    const stored = (await rows()).rows;
    expect(stored).toHaveLength(2);
    expect(stored[1]).toMatchObject({
      terms_version: TERMS_VERSION,
      privacy_version: PRIVACY_VERSION,
      method: "email",
      user_agent: "Import Browser 1",
    });
    expect(stored[1].ip_hash).toMatch(/^[0-9a-f]{64}$/);
    expect((await parse(post("/api/recipes/parse", { text: "Soup\n1 cup broth" }))).status).toBe(200);
  });
});

describe("robots.txt", () => {
  it("allows public marketing and legal pages, blocks app routes, and lists the sitemap", () => {
    const made = robots();
    const rules = Array.isArray(made.rules) ? made.rules[0] : made.rules;
    expect(rules.allow).toEqual(expect.arrayContaining(["/", "/privacy", "/terms", "/refunds", "/consumer-health-data"]));
    expect(rules.disallow).toEqual(expect.arrayContaining(["/api/", "/today", "/settings", "/meals", "/progress", "/groceries", "/onboarding", "/agree", "/demo", "/film"]));
    expect(made.sitemap).toContain("/sitemap.xml");
  });
});
