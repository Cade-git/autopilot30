import { readFileSync } from "node:fs";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

let jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-ip": "203.0.113.1" }),
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    set: (name: string, value: string, options?: { maxAge?: number }) => { if (options?.maxAge === 0) jar.delete(name); else jar.set(name, value); },
    delete: (name: string) => jar.delete(name),
  }),
}));

import { POST as remove } from "@/app/api/account/delete/route";
import { POST as signup } from "@/app/api/auth/signup/route";
import { GET as allowed, POST as send } from "@/app/api/insights/route";
import { INSIGHTS_NOTICE, INSIGHTS_NOTICE_VERSION } from "@/lib/insights/notice";
import { AGREED } from "./agreed";
import { FakeSupabase, SUPABASE } from "./fakeSupabase";

let supabase: FakeSupabase;
let n = 0;
const HEAD = { host: "site.test", "x-ip": "203.0.113.1" };
const post = (path: string, body: unknown, more: Record<string, string> = {}) => new Request(`http://site.test${path}`, { method: "POST", body: JSON.stringify(body), headers: { ...HEAD, ...more } });
const device = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
const choose = async (visitor: string, on: boolean, more = {}) => (await send(post("/api/insights", { action: "choose", on, visitor, version: INSIGHTS_NOTICE_VERSION }, more))).json();
const steps = async (visitor: string, list: string[], more = {}) => (await send(post("/api/insights", { action: "steps", visitor, steps: list }, more))).json();
const rows = async (sql: string) => (await supabase.pg.query<Record<string, unknown>>(sql)).rows;
const events = () => rows("select visitor, user_id, step from public.usage_events order by step");
async function account() {
  jar = new Map();
  expect((await signup(post("/x", { ...AGREED, email: `count${++n}@example.com`, password: "long enough" }))).status).toBe(200);
  return [...supabase.users.values()].at(-1)!.id;
}

beforeAll(async () => { supabase = await FakeSupabase.start(); });
beforeEach(async () => {
  await supabase.clear();
  await supabase.pg.exec("delete from public.usage_events; delete from public.usage_choices");
  jar = new Map();
  INSIGHTS_NOTICE.text = "Notice.";
  vi.stubGlobal("fetch", vi.fn((url: string, init?: RequestInit) => supabase.fetch(url, init)));
  for (const [k, v] of Object.entries({
    SUPABASE_URL: SUPABASE, SUPABASE_SECRET_KEY: "sb_secret_x", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x",
    SITE_URL: "https://real.example", CLIENT_IP_HEADER: "x-ip", NEXT_PUBLIC_PAYWALL_ENABLED: "false", NEXT_PUBLIC_INSIGHTS_ENABLED: "true",
  })) vi.stubEnv(k, v);
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); INSIGHTS_NOTICE.text = ""; });

describe("counted steps", () => {
  it("are stored only after a yes, once each, with nothing but the name and day", async () => {
    const visitor = device();
    expect(await steps(visitor, ["Landing"])).toEqual({ on: false });
    expect(await choose(visitor, true)).toEqual({ on: true });
    expect(await steps(visitor, ["Landing", "Landing", "Weight 212", 7 as never])).toEqual({ on: true });
    await steps(visitor, ["Landing", "Quiz Start"]);
    expect(await events()).toEqual([{ visitor, user_id: null, step: "Landing" }, { visitor, user_id: null, step: "Quiz Start" }]);
    expect(await rows("select allowed, notice_version, notice_text from public.usage_choices")).toEqual([{ allowed: true, notice_version: INSIGHTS_NOTICE_VERSION, notice_text: "Notice." }]);
  });
  it("go with a no", async () => {
    const visitor = device();
    await choose(visitor, true);
    await steps(visitor, ["Landing"]);
    expect(await choose(visitor, false)).toEqual({ on: false });
    expect(await events()).toEqual([]);
    expect(await steps(visitor, ["Landing"])).toEqual({ on: false });
  });
  it("belong to the account after sign-up and go when it is deleted", async () => {
    const visitor = device();
    await choose(visitor, true);
    await steps(visitor, ["Landing", "Quiz Start"]);
    const user = await account();
    await steps(visitor, []);
    expect((await events()).map((e) => e.user_id)).toEqual([user, user]);
    expect(JSON.stringify((await rows(`select public.export_my_data('${user}', '', '') as v`))[0].v)).toContain('"usage_events":[{');
    // Somebody else signing in on the same phone doesn't take them over.
    const signedIn = jar;
    await account();
    expect(await steps(visitor, ["Sign Up"])).toEqual({ on: false });
    expect((await events()).map((e) => e.user_id)).toEqual([user, user]);
    jar = signedIn;
    expect((await remove(post("/x", { confirm: "DELETE" }))).status).toBe(200);
    expect(await rows("select * from public.usage_events")).toEqual([]);
    expect(await rows("select * from public.usage_choices")).toEqual([]);
  });
  it("stop on every phone after a no on one", async () => {
    await account();
    const [one, two] = [device(), device()];
    await choose(one, true);
    await choose(two, true);
    await steps(one, ["Landing"]);
    await choose(two, false);
    expect(await events()).toEqual([]);
    expect(await steps(one, ["Quiz Start"])).toEqual({ on: false });
  });
  it("respect Global Privacy Control on the server, whatever the page says", async () => {
    const gpc = { "sec-gpc": "1" };
    const visitor = device();
    expect(await (await allowed(new Request("http://site.test/api/insights", { headers: gpc }))).json()).toEqual({ on: false });
    expect(await (await allowed(new Request("http://site.test/api/insights"))).json()).toEqual({ on: true });
    expect(await choose(visitor, true, gpc)).toEqual({ on: false });
    await choose(visitor, true);
    expect(await steps(visitor, ["Landing"], gpc)).toEqual({ on: false });
    expect(await events()).toEqual([]);
    expect(readFileSync("instrumentation.ts", "utf8")).toContain('request.headers["sec-gpc"]');
  });
  it("don't stay for people without an account longer than 90 days", async () => {
    const [old, now] = [device(), device()];
    await choose(old, true);
    await steps(old, ["Landing"]);
    await supabase.pg.exec("update public.usage_events set day = current_date - 91");
    await choose(now, true);
    await steps(now, ["Landing"]);
    expect((await events()).map((e) => e.visitor)).toEqual([now]);
  });
  it("can't be read or written from a browser, and nothing is stored while Legal's text is missing", async () => {
    await expect(supabase.pg.exec("begin; set local role authenticated; select * from public.usage_events")).rejects.toThrow(/permission denied/);
    await supabase.pg.exec("rollback");
    await supabase.pg.exec(readFileSync("supabase/migrations/123_usage_events.sql", "utf8"));
    INSIGHTS_NOTICE.text = "";
    expect(await choose(device(), true)).toEqual({ on: false });
    expect(await rows("select * from public.usage_choices")).toEqual([]);
  });
});
