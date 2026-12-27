import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    get: (k: string) => (jar.has(k) ? { value: jar.get(k)! } : undefined),
    set: (k: string, v: string, o: { maxAge: number }) => void (o.maxAge > 0 ? jar.set(k, v) : jar.delete(k)),
  }),
}));

import { POST as signup } from "@/app/api/auth/signup/route";
import { POST as makePlan } from "@/app/api/plan/route";
import { POST as sync } from "@/app/api/sync/route";
import { GET as access } from "@/app/api/access/route";
import { SESSION_COOKIE } from "@/lib/server/supabase";
import { FakeSupabase, SUPABASE } from "./fakeSupabase";

const post = (path: string, body: unknown) =>
  new Request(`http://site.test${path}`, { method: "POST", body: JSON.stringify(body), headers: { host: "site.test" } });
const tokenOf = () => {
  const text = [...jar].filter(([k]) => k === SESSION_COOKIE || /\.\d+$/.test(k)).sort().map(([, v]) => v).join("").replace("base64-", "");
  return (JSON.parse(Buffer.from(text, "base64url").toString()) as { access_token: string }).access_token;
};
async function join(email: string) {
  jar.clear();
  expect((await signup(post("/api/auth/signup", { email, password: "long enough" }))).status).toBe(200);
  const { user } = (await (await access(new Request("http://site.test/api/access"))).json()) as { user: string };
  return { user, token: tokenOf() };
}

let supabase: FakeSupabase;
beforeAll(async () => { supabase = await FakeSupabase.start(); });
beforeEach(async () => {
  jar.clear();
  await supabase.clear();
  vi.stubGlobal("fetch", vi.fn((url: string, init: RequestInit) => supabase.fetch(url, init)));
  for (const [k, v] of Object.entries({ SUPABASE_URL: SUPABASE, SUPABASE_SECRET_KEY: "sb_secret_x", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x", NEXT_PUBLIC_PAYWALL_ENABLED: "false" })) vi.stubEnv(k, v);
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

const save = async (user: string, changes: object) => {
  const res = await sync(post("/api/sync", { user, since: 0, changes }));
  return { status: res.status, body: (await res.json()) as { entries: Record<string, unknown>; personalLater?: boolean } };
};

describe("personal answers in the database", () => {
  it("saves answers and tastes, and gives them to every device", async () => {
    const { user } = await join("a@example.com");
    const changes = { "personal:allergies": ["dairy"], "taste:m01": { s: -1, on: "2027-01-04" }, "log:2027-01-04:water": 3 };
    expect((await save(user, changes)).status).toBe(200);
    expect((await save(user, {})).body.entries).toMatchObject(changes);
    await save(user, { "personal:allergies": null });
    expect((await save(user, {})).body.entries["personal:allergies"]).toBeNull();
    expect((await save(user, { "personal:allergies": ["cats"] })).status).toBe(400);
  });

  it("shows and lets people change only their own rows", async () => {
    const a = await join("a@example.com");
    await save(a.user, { "personal:allergies": ["dairy"] });
    const b = await join("b@example.com");
    expect((await save(b.user, {})).body.entries).not.toHaveProperty("personal:allergies");
    expect(await supabase.as(b.token, "select * from public.personalization")).toEqual([]);
    expect(await supabase.as(b.token, "update public.personalization set value = '[]' returning key")).toEqual([]);
    expect(await supabase.as(b.token, "delete from public.personalization returning key")).toEqual([]);
    await expect(supabase.as(b.token, "insert into public.personalization (user_id, key, value) values ($1, 'personal:budget', '\"tight\"')", [a.user])).rejects.toThrow(/row-level security/);
    await expect(supabase.as(null, "select * from public.personalization")).rejects.toThrow(/permission denied/);
    await expect(supabase.as(null, "select public.sync_my_personal('{}')")).rejects.toThrow(/permission denied/);
    expect(await supabase.as(a.token, "select key, value from public.personalization")).toEqual([{ key: "personal:allergies", value: ["dairy"] }]);
    await supabase.pg.query("delete from auth.sessions where user_id = $1", [a.user]);
    expect(await supabase.as(a.token, "select * from public.personalization")).toEqual([]);
    await supabase.pg.query("delete from auth.users where id = $1", [a.user]);
    expect((await supabase.pg.query("select 1 from public.personalization where user_id = $1", [a.user])).rows).toEqual([]);
  });

  it("keeps syncing everything else until the migration is applied", async () => {
    const { user } = await join("a@example.com");
    vi.spyOn(console, "error").mockImplementation(() => {});
    supabase.before = (_method, path) => { if (path.endsWith("/sync_my_personal")) throw new TypeError("missing"); };
    const { status, body } = await save(user, { "personal:allergies": ["dairy"], "log:2027-01-04:water": 3 });
    expect(status).toBe(200);
    expect(body.personalLater).toBe(true);
    expect(body.entries).toMatchObject({ "log:2027-01-04:water": 3 });
    expect(body.entries).not.toHaveProperty("personal:allergies");
    vi.restoreAllMocks();
  });
});

describe("the plan server", () => {
  const answers = { sex: "female", age: 35, heightCm: 165, startWeightKg: 80, goalWeightKg: 70, activityLevel: "light", dietPreference: "standard", mealsPerDay: 3, startDate: "2027-01-01" };
  it("respects allergies, refuses damaged ones, and says when nothing is safe", async () => {
    await join("a@example.com");
    const plan = (fit?: unknown) => makePlan(post("/api/plan", { ...answers, ...(fit === undefined ? {} : { fit }) }));
    expect((await plan()).status).toBe(200);
    const base = { cookTime: 15, budget: "normal", snack: false, weights: {}, customAllergens: [] };
    const res = await plan({ ...base, allergies: ["dairy", "eggs"] });
    expect(res.status).toBe(200);
    const { MEALS } = await import("@/lib/data/meals");
    const made = (await res.json()) as { plan: { meals: { mealId: string }[] }[] };
    for (const m of made.plan.flatMap((d) => d.meals)) expect(MEALS.find((x) => x.id === m.mealId)!.allergenTags!.filter((a) => a === "dairy" || a === "eggs")).toEqual([]);
    expect((await plan({ ...base, allergies: ["cats"] })).status).toBe(400);
    const everything = [...new Set(MEALS.flatMap((m) => m.ingredients.map((i) => i.name)))];
    const terms = everything.sort((a, b) => MEALS.filter((m) => m.ingredients.some((i) => i.name === b)).length - MEALS.filter((m) => m.ingredients.some((i) => i.name === a)).length).slice(0, 20);
    const none = await plan({ ...base, allergies: ["peanuts", "tree_nuts", "dairy", "eggs", "wheat", "soy", "fish", "shellfish", "sesame"], customAllergens: terms });
    expect(none.status).toBe(409);
    expect(await none.json()).toMatchObject({ error: "no_meals" });
  });
});
