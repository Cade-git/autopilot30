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
import { POST as events } from "@/app/api/events/route";
import { GET as exportData } from "@/app/api/export/route";
import { firstTime, loggedAnything } from "@/lib/funnel";
import { generatePlan } from "@/lib/plan";
import { REF_COOKIE } from "@/lib/referral";
import { FakeSupabase, SUPABASE } from "./fakeSupabase";

let supabase: FakeSupabase;
const req = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`http://site.test${path}`, { method: "POST", body: JSON.stringify(body), headers: { host: "site.test", ...headers } });
const send = async (event: unknown, timezone?: unknown) => (await events(req("/api/events", { event, timezone }))).status;
const rows = async <T = Record<string, unknown>,>(sql: string) => (await supabase.pg.query<T>(sql)).rows;
const counted = async () => (await rows<{ e: string }>("select event e from public.funnel_events order by id")).map((r) => r.e);
const join = async (email: string) => {
  jar.forEach((_, k) => { if (k !== REF_COOKIE) jar.delete(k); });
  expect((await signup(req("/api/auth/signup", { email, password: "long enough" }))).status).toBe(200);
};
const joinedAgo = (interval: string) => supabase.pg.query("update public.profiles set created_at = now() - $1::interval", [interval]);

beforeAll(async () => { supabase = await FakeSupabase.start(); });
beforeEach(async () => {
  jar.clear();
  await supabase.clear();
  await supabase.pg.exec("truncate public.funnel_events");
  for (const [k, v] of Object.entries({ SUPABASE_URL: SUPABASE, SUPABASE_SECRET_KEY: "sb_secret_x", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x", SITE_URL: "https://site.test" })) vi.stubEnv(k, v);
  vi.stubGlobal("fetch", vi.fn((input: string | URL | Request, init?: RequestInit) => supabase.fetch(input, init)));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("beta funnel", () => {
  it("counts the quiz and the plan before there is an account, with the link's code and nothing about the person", async () => {
    jar.set(REF_COOKIE, "maddox");
    expect(await send("quiz_complete", "America/Chicago")).toBe(204);
    expect(await send("plan_viewed")).toBe(204);
    const [row] = await rows("select * from public.funnel_events order by id");
    expect(Object.keys(row).sort()).toEqual(["day", "event", "id", "ref_code", "user_id"]);
    expect(row).toMatchObject({ event: "quiz_complete", user_id: null, ref_code: "maddox" });
  });

  it("counts each sign-up once, with who sent it", async () => {
    jar.set(REF_COOKIE, "maddox");
    await join("a@example.com");
    jar.delete(REF_COOKIE);
    await join("b@example.com");
    expect(await rows("select event, ref_code from public.funnel_events order by id")).toEqual([{ event: "signup", ref_code: "maddox" }, { event: "signup", ref_code: null }]);
    expect(await rows("select signup from public.funnel_daily")).toEqual([{ signup: 2 }]);
    expect(await rows("select ref, signup::int from public.funnel_daily_by_ref order by ref")).toEqual([{ ref: "(none)", signup: 1 }, { ref: "maddox", signup: 1 }]);
  });

  it("tells day 1, day 2 and day 7 apart, once each", async () => {
    await join("a@example.com");
    expect([await send("opened", "UTC"), await send("logged", "UTC"), await send("logged", "UTC")]).toEqual([204, 204, 204]);
    for (let days = 1; days < 9; days++) {
      await joinedAgo(`${days} days`);
      await send("opened", "UTC");
      await send("opened", "UTC");
      await send("logged", "UTC");
    }
    expect(await counted()).toEqual(["signup", "day1_active", "day2_return", "day7_return"]);
  });

  it("goes by the person's own midnight", async () => {
    await join("a@example.com");
    // Signed up so that it was still the evening before in Honolulu's timezone, but the same day in Kiritimati's.
    const [{ hours }] = await rows<{ hours: number }>("select extract(hour from now() at time zone 'Pacific/Honolulu')::int as hours");
    await joinedAgo(`${hours + 1} hours`);
    const sameDayInKiritimati = (await rows<{ same: boolean }>("select ((now() at time zone 'Pacific/Kiritimati')::date = (created_at at time zone 'Pacific/Kiritimati')::date) as same from public.profiles"))[0].same;
    await send("opened", "Pacific/Kiritimati");
    expect(await counted()).toEqual(sameDayInKiritimati ? ["signup"] : ["signup", "day2_return"]);
    await send("opened", "Pacific/Honolulu");
    expect(await counted()).toEqual(["signup", "day2_return"]);
    await supabase.pg.exec("delete from public.funnel_events where event = 'day2_return'");
    await joinedAgo("24 hours");
    for (const bad of ["Mars/Base", "'; drop table x", "", 7, undefined, "x".repeat(200)]) expect(await send("opened", bad)).toBe(204);
    expect(await counted()).toEqual(["signup", "day2_return"]); // counted in UTC instead
  });

  it("counts a share once per person and day", async () => {
    await join("a@example.com");
    await send("share_clicked");
    await send("share_clicked");
    expect(await counted()).toEqual(["signup", "share_clicked"]);
  });

  it("refuses made-up events, claims about who it was, and other websites", async () => {
    for (const bad of ["signup", "day7_return", "", null, 5, "__proto__"]) expect(await send(bad)).toBe(400);
    expect((await events(req("/api/events", { event: "opened" }, { "sec-fetch-site": "cross-site" }))).status).toBe(403);
    expect((await events(req("/api/events", { event: "opened", pad: "x".repeat(400) }))).status).toBe(413);
    await join("a@example.com");
    const [{ user_id }] = await rows<{ user_id: string }>("select user_id from public.profiles");
    jar.clear();
    await events(req("/api/events", { event: "logged", user: user_id, user_id, ref: "me2" }));
    expect(await counted()).toEqual(["signup"]);
  });

  it("is limited per visitor", async () => {
    vi.stubEnv("VERCEL", "1");
    const status = [];
    for (let i = 0; i < 31; i++) status.push((await events(req("/api/events", { event: "nope" }, { "x-real-ip": "203.0.113.77", "x-vercel-forwarded-for": "203.0.113.77", "x-forwarded-for": "203.0.113.77" }))).status);
    expect(status.slice(0, 30)).toEqual(Array(30).fill(400));
    expect(status[30]).toBe(429);
  });

  it("never breaks signing up or the page when the database can't count", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await supabase.pg.exec("alter function public.log_funnel_event(text, uuid, text, text) rename to gone");
    await join("a@example.com");
    expect(await send("opened")).toBe(204);
    await supabase.pg.exec("alter function public.gone(text, uuid, text, text) rename to log_funnel_event");
  });

  it("shows people their own steps in their export, and forgets them when the account goes", async () => {
    await join("a@example.com");
    await join("b@example.com");
    await send("logged", "UTC");
    const file = await (await exportData(new Request("http://site.test/api/export"))).json() as { milestones: { event: string }[] };
    expect(file.milestones.map((m) => m.event)).toEqual(["signup", "day1_active"]);
    await supabase.pg.exec("delete from auth.users");
    expect(await rows("select event, user_id from public.funnel_events order by id")).toEqual(["signup", "signup", "day1_active"].map((event) => ({ event, user_id: null })));
  });
});

describe("on the device", () => {
  it("reports each step once, and forgets old days", () => {
    const data: Record<string, string> = {};
    const storage = { getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => { data[k] = v; } };
    expect([firstTime(storage, "quiz_complete", "", ""), firstTime(storage, "quiz_complete", "u", "2027-01-05")]).toEqual([true, false]);
    expect([firstTime(storage, "opened", "u", "2027-01-01"), firstTime(storage, "opened", "u", "2027-01-01"), firstTime(storage, "opened", "v", "2027-01-01"), firstTime(storage, "opened", "u", "2027-01-02")]).toEqual([true, false, true, true]);
    expect(JSON.parse(data["easylean:funnel"])).toEqual(["quiz_complete", "opened|u|2027-01-02"]);
    expect(firstTime({ getItem: () => { throw new Error("blocked"); }, setItem: () => {} }, "opened", "u", "d")).toBe(false);
    data["easylean:funnel"] = "{broken";
    expect(firstTime(storage, "opened", "u", "d")).toBe(false);
  });

  it("knows a day on which something was logged", () => {
    const plan = generatePlan({ dietPreference: "standard", mealsPerDay: 3, startDate: "2027-01-01" });
    const day = "2027-01-01";
    expect(loggedAnything({ plan, logs: {} }, day)).toBe(false);
    expect(loggedAnything({ plan, logs: { [day]: { date: day, stepsDone: false, extraFoods: [], water: 0 } } }, day)).toBe(false);
    expect(loggedAnything({ plan, logs: { [day]: { date: day, stepsDone: false, water: 1 } } }, day)).toBe(true);
    const eaten = plan.map((d, i) => (i ? d : { ...d, meals: d.meals.map((m, j) => ({ ...m, eaten: j === 0 })) }));
    expect(loggedAnything({ plan: eaten, logs: {} }, day)).toBe(true);
  });
});
