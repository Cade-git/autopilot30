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
import { GET as getPreferences, POST as savePreferences } from "@/app/api/push/preferences/route";
import { GET as getRecipes } from "@/app/api/recipes/route";
import { POST as review } from "@/app/api/reviews/route";
import { forgetShared } from "@/lib/savedPages";
import { logFailure } from "@/lib/server/request";
import { AGREED } from "./agreed";
import { FakeSupabase, SUPABASE } from "./fakeSupabase";

let supabase: FakeSupabase;
/** Tables that answer with an error, the way Postgres does. */
const broken = new Set<string>();
const SECRET = "what the person typed";

beforeAll(async () => {
  supabase = await FakeSupabase.start();
});
beforeEach(async () => {
  jar = new Map();
  broken.clear();
  await supabase.clear();
  vi.stubGlobal("fetch", vi.fn((url: string | URL | Request, init: RequestInit) => {
    const table = /\/rest\/v1\/([a-z_]+)/.exec(String(url instanceof Request ? url.url : url))?.[1];
    if (table && broken.has(table)) return Promise.resolve(new Response(JSON.stringify({ code: "57014", message: `statement timeout near ${SECRET}` }), { status: 500, headers: { "Content-Type": "application/json" } }));
    return supabase.fetch(url as string, init);
  }));
  for (const [k, v] of Object.entries({
    SUPABASE_URL: SUPABASE, SUPABASE_SECRET_KEY: "sb_secret_x", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x",
    SITE_URL: "https://real.example", NEXT_PUBLIC_PAYWALL_ENABLED: "false",
  })) vi.stubEnv(k, v);
  const joined = await signup(new Request("http://site.test/api/auth/signup", {
    method: "POST", body: JSON.stringify({ ...AGREED, email: "quiet@example.com", password: "long enough" }), headers: { host: "site.test" },
  }));
  expect(joined.status).toBe(200);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const post = (path: string, body: unknown) => new Request(`http://site.test${path}`, { method: "POST", body: JSON.stringify(body), headers: { host: "site.test" } });

describe("when the database can't answer", () => {
  it("says so about reminder settings, so the phone keeps the person's own", async () => {
    expect((await getPreferences()).status).toBe(200);
    broken.add("notification_preferences");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await getPreferences();
    expect(res.status).toBe(503);
    expect(await res.json()).not.toHaveProperty("preferences");
    expect(log).toHaveBeenCalled();
  });

  it("says so about recipes, not that there are none", async () => {
    expect(await (await getRecipes()).json()).toMatchObject({ recipes: [] });
    broken.add("custom_recipes");
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await getRecipes();
    expect(res.status).toBe(503);
    expect(await res.json()).not.toHaveProperty("recipes");
  });

  it("writes every failed save in the log, and nothing anybody typed", async () => {
    broken.add("notification_preferences").add("app_reviews");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await savePreferences(post("/api/push/preferences", {}))).status).toBe(503);
    expect((await review(post("/api/reviews", { rating: 5, comment: SECRET }))).status).toBe(503);
    const lines = log.mock.calls.map((c) => c.join(" "));
    expect(lines).toEqual(["Could not save reminder settings: 57014", "Could not save a review: 57014"]);
  });
});

describe("the log", () => {
  it("prefers a code, and copes with anything thrown", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    logFailure("A", { code: "23505", message: SECRET });
    logFailure("B", new Error("no connection"));
    logFailure("C", null);
    logFailure("D", "text");
    expect(log.mock.calls.map((c) => c[0])).toEqual(["A: 23505", "B: Error", "C: unknown", "D: unknown"]);
    expect(log.mock.calls.flat().join(" ")).not.toContain(SECRET);
    expect(log.mock.calls.flat().join(" ")).not.toContain("no connection");
  });
});

describe("something shared into the app and never imported", () => {
  it("leaves with the person who signs out", async () => {
    const gone: string[] = [];
    vi.stubGlobal("window", { caches: { delete: async (name: string) => void gone.push(name) } });
    await forgetShared();
    expect(gone).toEqual(["easylean-shared"]);
    vi.stubGlobal("window", {});
    await expect(forgetShared()).resolves.toBeUndefined();
  });
});
