import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    get: (k: string) => (jar.has(k) ? { value: jar.get(k)! } : undefined),
    set: (k: string, v: string, o: { maxAge: number }) => void (o.maxAge > 0 ? jar.set(k, v) : jar.delete(k)),
  }),
}));
const push = vi.hoisted(() => ({ sent: [] as { to: string; title: string; body: string }[], fail: new Map<string, number>() }));
vi.mock("web-push", () => ({
  setVapidDetails: () => {},
  sendNotification: async (sub: { endpoint: string }, payload: string) => {
    const statusCode = push.fail.get(sub.endpoint);
    if (statusCode) throw Object.assign(new Error("push failed"), { statusCode });
    push.sent.push({ to: sub.endpoint.split("/").at(-1)!, ...(JSON.parse(payload) as { title: string; body: string }) });
  },
}));

import { POST as signup } from "@/app/api/auth/signup/route";
import { GET as cron } from "@/app/api/cron/notifications/route";
import { POST as subscribe } from "@/app/api/push/subscribe/route";
import { FakeSupabase, SUPABASE } from "./fakeSupabase";

let supabase: FakeSupabase;
const post = (path: string, body: unknown) => new Request(`http://site.test${path}`, { method: "POST", body: JSON.stringify(body), headers: { host: "site.test" } });
const run = async (at: string, secret = "s3cret") => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(at) });
  const res = await cron(new Request("http://site.test/api/cron/notifications", { headers: { authorization: `Bearer ${secret}` } }));
  vi.useRealTimers();
  return { status: res.status, ...((await res.json()) as { sent?: number; pruned?: number; failed?: number }) };
};
const texts = () => push.sent.splice(0).map((p) => `${p.to}: ${p.title} | ${p.body}`);
const device = (name: string) => `https://fcm.googleapis.com/fcm/send/${name}`;

/** Somebody on day 2 of their plan on January 5, with one device. */
async function person(name: string, prefs: Record<string, unknown> = {}) {
  jar.clear();
  expect((await signup(post("/api/auth/signup", { email: `${name}@example.com`, password: "long enough" }))).status).toBe(200);
  expect((await subscribe(post("/api/push/subscribe", { endpoint: device(name), keys: { p256dh: "k", auth: "a" } }))).status).toBe(200);
  const { rows: [{ user_id }] } = await supabase.pg.query<{ user_id: string }>("select user_id from public.profiles where email = $1", [`${name}@example.com`]);
  await supabase.pg.query(`update public.profiles set plan_id = 'p', start_date = '2027-01-04', calorie_target = 1650, step_target = 8000,
    plan = '{"2": {"dinner": "r-1", "breakfast": "m01", "lunch": "m07"}}' where user_id = $1`, [user_id]);
  await supabase.pg.query("insert into public.daily_logs (user_id, log_date, day_index) values ($1, '2027-01-05', 2)", [user_id]);
  const all = { user_id, timezone: "UTC", ...prefs };
  await supabase.pg.query(`insert into public.notification_preferences (${Object.keys(all)}) values (${Object.keys(all).map((_, i) => `$${i + 1}`)})`, Object.values(all));
  return user_id;
}

beforeAll(async () => { supabase = await FakeSupabase.start(); });
beforeEach(async () => {
  await supabase.clear();
  push.sent = [];
  push.fail.clear();
  for (const [k, v] of Object.entries({ SUPABASE_URL: SUPABASE, SUPABASE_SECRET_KEY: "sb_secret_x", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x", SITE_URL: "https://site.test", CRON_SECRET: "s3cret", NEXT_PUBLIC_VAPID_PUBLIC_KEY: "pub", VAPID_PRIVATE_KEY: "priv" })) vi.stubEnv(k, v);
  vi.stubGlobal("fetch", vi.fn((input: string | URL | Request, init?: RequestInit) => supabase.fetch(input, init)));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("reminder job", () => {
  it("is only for Vercel", async () => {
    await person("a");
    expect((await run("2027-01-05T07:40:00Z", "wrong")).status).toBe(401);
    vi.stubEnv("CRON_SECRET", "");
    expect((await run("2027-01-05T07:40:00Z", "")).status).toBe(401);
    expect(push.sent).toEqual([]);
  });

  it("writes the morning summary from the person's own day, on their own clock", async () => {
    const tokyo = await person("tokyo", { timezone: "Asia/Tokyo" });
    await person("denver", { timezone: "America/Denver" });
    await supabase.pg.query(`insert into public.custom_recipes (id, user_id, title, slot, servings, calories, protein_g, carbs, fat, ingredients, steps)
      values ('r-1', $1, 'Grandma''s soup', 'dinner', 1, 400, 30, 30, 10, '[]', '[]')`, [tokyo]);
    expect(await run("2027-01-04T22:50:00Z")).toMatchObject({ status: 200, sent: 1 }); // 7:50 on the 5th in Tokyo
    const [text] = texts();
    expect(text).toMatch(/^tokyo: Day 2: today's plan \| .+, .+, Grandma's soup\. 1,650 calories, 8,000 steps$/);
    await run("2027-01-05T14:35:00Z"); // 7:35 in Denver
    expect(texts()).toEqual([expect.stringMatching(/^denver: Day 2: today's plan \| .+your own recipe\./)]);
  });

  it("uses an approved change of the targets from its first day", async () => {
    const id = await person("a");
    await supabase.pg.query("update public.profiles set adjustments = $2 where user_id = $1", [id, JSON.stringify([
      { approved: true, startsOn: "2027-01-05", calorieTarget: 1550, stepTarget: 9500 }, { approved: true, startsOn: "2027-01-06", calorieTarget: 1450, stepTarget: 9999 }])]);
    await run("2027-01-05T07:40:00Z");
    expect(texts()[0]).toContain("1,550 calories, 9,500 steps");
  });

  it("sends each reminder once, also when two runs overlap", async () => {
    await person("a");
    await Promise.all([run("2027-01-05T08:10:00Z"), run("2027-01-05T08:10:00Z")]);
    await run("2027-01-05T09:05:00Z");
    expect(texts()).toHaveLength(1); // the summary names breakfast too
    await run("2027-01-05T13:20:00Z");
    expect(texts()).toEqual([expect.stringMatching(/^a: Lunch reminder \| Today: .+\.$/)]);
  });

  it("respects every switch and time, and skips what is done or not planned", async () => {
    const id = await person("a", { morning_summary: false, afternoon_checkin: false, dinner_time: "19:15" });
    await supabase.pg.query("update public.daily_logs set meals_eaten = '{\"lunch\": true}' where user_id = $1", [id]);
    for (const at of ["07:40", "12:40", "15:10", "18:40"]) await run(`2027-01-05T${at}:00Z`);
    expect(texts()).toEqual([]);
    await run("2027-01-05T08:05:00Z");
    await run("2027-01-05T19:20:00Z");
    expect(texts().map((t) => t.split(" | ")[0])).toEqual(["a: Breakfast reminder", "a: Dinner reminder"]);
    await run("2027-01-20T08:05:00Z"); // no such day in the plan
    await supabase.pg.exec("update public.notification_preferences set enabled = false");
    await run("2027-01-05T20:05:00Z");
    expect(texts()).toEqual([]);
  });

  it("tries again when a push service is down, and forgets devices that are gone", async () => {
    await person("a");
    push.fail.set(device("a"), 503);
    expect(await run("2027-01-05T07:40:00Z")).toMatchObject({ sent: 0, failed: 1 });
    push.fail.clear();
    expect(await run("2027-01-05T08:20:00Z")).toMatchObject({ sent: 1 });
    push.fail.set(device("a"), 410);
    expect(await run("2027-01-05T12:40:00Z")).toMatchObject({ sent: 0, pruned: 1 });
    expect((await supabase.pg.query("select * from public.push_subscriptions")).rows).toEqual([]);
  });

  it("doesn't let one person's bad data stop the others", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const bad = await person("bad", { timezone: "Mars/Base" });
    await supabase.pg.query("update public.profiles set adjustments = '{\"not\": \"a list\"}' where user_id = $1", [bad]);
    await person("good");
    expect(await run("2027-01-05T07:40:00Z")).toMatchObject({ status: 200, sent: 1, failed: 1 });
    expect(texts()[0]).toMatch(/^good/);
  });

  it("only reminds people who can open the app when the paywall is on", async () => {
    const id = await person("a");
    vi.stubEnv("NEXT_PUBLIC_PAYWALL_ENABLED", "true");
    await run("2027-01-05T07:40:00Z");
    expect(texts()).toEqual([]);
    await supabase.pg.query("update public.subscriptions set stripe_customer_id = 'cus_1', stripe_subscription_id = 'sub_1', livemode = false, status = 'active', checked_at = '2027-01-05T12:00:00Z' where user_id = $1", [id]);
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_x");
    await run("2027-01-05T12:40:00Z");
    expect(texts()).toHaveLength(1);
  });

  it("gives a shared browser's reminders to whoever signed in last", async () => {
    await person("a");
    jar.clear();
    await signup(post("/api/auth/signup", { email: "b@example.com", password: "long enough" }));
    expect((await subscribe(post("/api/push/subscribe", { endpoint: device("a"), keys: { p256dh: "k", auth: "a" } }))).status).toBe(200);
    expect((await supabase.pg.query("select p.email from public.push_subscriptions s join public.profiles p using (user_id)")).rows).toEqual([{ email: "b@example.com" }]);
    for (let i = 0; i < 12; i++) await subscribe(post("/api/push/subscribe", { endpoint: device(`b${i}`), keys: { p256dh: "k", auth: "a" } }));
    expect((await supabase.pg.query("select * from public.push_subscriptions")).rows).toHaveLength(10);
  });
});
