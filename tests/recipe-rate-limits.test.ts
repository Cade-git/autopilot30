import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

let jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    get: (k: string) => (jar.has(k) ? { value: jar.get(k)! } : undefined),
    set: (k: string, v: string, o: { maxAge: number }) => void (o.maxAge > 0 ? jar.set(k, v) : jar.delete(k)),
  }),
}));

import { POST as signup } from "@/app/api/auth/signup/route";
import { POST as saveRecipe } from "@/app/api/recipes/route";
import { POST as parse } from "@/app/api/recipes/parse/route";
import { POST as planMode } from "@/app/api/recipes/plan-mode/route";
import { IP_CEILING } from "@/lib/server/request";
import { AGREED } from "./agreed";
import { FakeSupabase, SUPABASE } from "./fakeSupabase";

let ip = "203.0.113.50";
let visit = "";
const headers = () => ({ host: "site.test", "Content-Type": "application/json", "x-ip": ip, "user-agent": "Test Browser 1", ...(visit ? { "x-visit": visit } : {}) });
const post = (path: string, body: unknown = {}) =>
  new Request(`http://site.test${path}`, { method: "POST", body: JSON.stringify(body), headers: headers() });

const RECIPE = {
  id: "cr-limit001", title: "Typed soup", slot: "dinner", servings: 2, prepMinutes: 20, calories: 300, proteinG: 12, carbs: 30, fat: 8, fiber: 4,
  ingredients: [{ name: "tomato", qty: 2, unit: "can", aisle: "pantry_frozen" }], steps: ["Simmer."], portionMultiplier: 1,
  source: "manual", createdAt: "2026-12-29T00:00:00.000Z", updatedAt: "2026-12-29T00:00:00.000Z",
};

describe("recipe per-minute limits", () => {
  let supabase: FakeSupabase;

  beforeAll(async () => {
    supabase = await FakeSupabase.start();
  });
  beforeEach(async () => {
    jar = new Map();
    visit = "";
    ip = `203.0.113.${50 + Math.floor(Math.random() * 150)}`;
    await supabase.clear();
    vi.stubGlobal("fetch", vi.fn((url: string, init: RequestInit) => supabase.fetch(url, init)));
    for (const [k, v] of Object.entries({
      SUPABASE_URL: SUPABASE, SUPABASE_SECRET_KEY: "sb_secret_x", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x",
      SITE_URL: "https://real.example", CLIENT_IP_HEADER: "x-ip", NEXT_PUBLIC_PAYWALL_ENABLED: "false",
    })) vi.stubEnv(k, v);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  async function join(email: string) {
    expect((await signup(post("/api/auth/signup", { ...AGREED, email, password: "long enough" }))).status).toBe(200);
  }

  it("counts signed-in recipe saves per person, and lets a second person on the same address through", async () => {
    await join("one-recipes@example.com");
    for (let i = 0; i < 40; i++) expect((await saveRecipe(post("/api/recipes", { ...RECIPE, id: `cr-limit${String(i).padStart(3, "0")}` }))).status).toBe(200);
    expect((await saveRecipe(post("/api/recipes", RECIPE))).status).toBe(429);
    jar = new Map();
    await join("two-recipes@example.com");
    expect((await saveRecipe(post("/api/recipes", { ...RECIPE, id: "cr-limit999" }))).status).toBe(200);
  });

  it("counts signed-in parse and plan-mode per person", async () => {
    await join("parse-limit@example.com");
    for (let i = 0; i < 20; i++) expect((await parse(post("/api/recipes/parse", { text: "Soup\n1 cup broth" }))).status).toBe(200);
    expect((await parse(post("/api/recipes/parse", { text: "Soup\n1 cup broth" }))).status).toBe(429);
    jar = new Map();
    await join("mode-limit@example.com");
    for (let i = 0; i < 30; i++) expect((await planMode(post("/api/recipes/plan-mode", { mode: "mix" }))).status).toBe(200);
    expect((await planMode(post("/api/recipes/plan-mode", { mode: "mix" }))).status).toBe(429);
  });

  it("counts signed-out pasting per device, so a family or an office doesn't share one minute", async () => {
    const paste = async () => (await parse(post("/api/recipes/parse", { text: "Soup\n1 cup broth" }))).status;
    ip = "198.51.100.77";
    visit = "aaaaaaaa-1111-4111-8111-111111111111";
    for (let i = 0; i < 20; i++) expect(await paste()).toBe(200);
    expect(await paste()).toBe(429);
    visit = "bbbbbbbb-2222-4222-8222-222222222222";
    for (let i = 0; i < 20; i++) expect(await paste()).toBe(200);
    // Inventing device names still runs into the ceiling for the whole address.
    const answers: number[] = [];
    for (let i = 0; i < 400; i++) {
      visit = `cccccccc-${String(i).padStart(12, "0")}`;
      answers.push(await paste());
    }
    expect(answers[0]).toBe(200);
    expect(answers.at(-1)).toBe(429);
  });

  it("falls back to the browser and address when a device sends no name", async () => {
    for (let i = 0; i < 20; i++) expect((await parse(post("/api/recipes/parse", { text: "Soup\n1 cup broth" }))).status).toBe(200);
    expect((await parse(post("/api/recipes/parse", { text: "Soup\n1 cup broth" }))).status).toBe(429);
    ip = "198.51.100.20";
    expect((await parse(post("/api/recipes/parse", { text: "Soup\n1 cup broth" }))).status).toBe(200);
  });

  it("still keeps the per-address flood ceiling for signed-in parse", async () => {
    await join("flood-parse@example.com");
    for (let i = 0; i < 20; i++) expect((await parse(post("/api/recipes/parse", { text: "Soup\n1 cup broth" }))).status).toBe(200);
    expect((await parse(post("/api/recipes/parse", { text: "Soup\n1 cup broth" }))).status).toBe(429);
    expect(IP_CEILING).toBe(20);
  });
});
