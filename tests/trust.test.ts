import { readFileSync } from "node:fs";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

let jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    get: (k: string) => (jar.has(k) ? { value: jar.get(k)! } : undefined),
    set: (k: string, v: string, o: { maxAge: number }) => void (o.maxAge > 0 ? jar.set(k, v) : jar.delete(k)),
  }),
}));
const push = vi.hoisted(() => ({ send: vi.fn(async (_sub: { endpoint: string }, _body: string, _options: object) => {}) }));
vi.mock("web-push", () => ({ sendNotification: push.send, setVapidDetails: () => {} }));

import { GET as access } from "@/app/api/access/route";
import { POST as removeAccount } from "@/app/api/account/delete/route";
import { POST as exportData } from "@/app/api/account/export/route";
import { POST as agree } from "@/app/api/auth/agree/route";
import { GET as callback } from "@/app/api/auth/callback/route";
import { GET as google } from "@/app/api/auth/google/route";
import { SignInForm } from "@/components/account/SignInForm";
import { AppProvider } from "@/lib/store";
import { POST as signin } from "@/app/api/auth/signin/route";
import { POST as signup } from "@/app/api/auth/signup/route";
import { GET as cron } from "@/app/api/cron/notifications/route";
import { GET as readPrefs, POST as savePrefs } from "@/app/api/push/preferences/route";
import { POST as subscribe } from "@/app/api/push/subscribe/route";
import { POST as testPush } from "@/app/api/push/test/route";
import { CONSENT_VERSION } from "@/lib/consentVersion";
import { endOtherSessions } from "@/lib/server/account";
import { mustWipe } from "@/lib/wipeDevice";
import { PRIVACY_VERSION, TERMS_VERSION } from "@/lib/legalVersions";
import { CONSENT_COOKIE, makeConsentCookieValue } from "@/lib/server/consent";
import { IP_CEILING } from "@/lib/server/request";
import { SESSION_COOKIE } from "@/lib/server/supabase";
import { AGREED } from "./agreed";
import { FakeSupabase, SUPABASE } from "./fakeSupabase";

const PASSWORD = "long enough";
let ip = "203.0.113.1";
let lastIp = 1;
const headers = (more: Record<string, string> = {}) => ({ host: "site.test", "x-ip": ip, "user-agent": "Test Browser 1", ...more });
const post = (path: string, body: unknown = {}, more: Record<string, string> = {}) =>
  new Request(`http://site.test${path}`, { method: "POST", body: JSON.stringify(body), headers: headers(more) });
const get = (path: string, more: Record<string, string> = {}) => new Request(`http://site.test${path}`, { headers: headers(more) });
const json = async <T,>(res: Response) => (await res.json()) as T;
const migration = (name: string) => readFileSync(new URL(`../supabase/migrations/${name}`, import.meta.url), "utf8");

let supabase: FakeSupabase;
const rows = async <T,>(sql: string, values: unknown[] = []) => (await supabase.pg.query<T>(sql, values)).rows;
const join = async (email: string, more: object = {}) => (await signup(post("/api/auth/signup", { ...AGREED, email, password: PASSWORD, ...more }))).status;
const userOf = (email: string) => [...supabase.users.values()].find((u) => u.email === email)!;
const tokenOf = () => {
  const text = [...jar].filter(([k]) => k === SESSION_COOKIE || /\.\d+$/.test(k)).sort().map(([, v]) => v).join("").replace("base64-", "");
  return (JSON.parse(Buffer.from(text, "base64url").toString()) as { access_token: string }).access_token;
};
const ask = async (device?: string) => json<{ user: string | null; deleted?: boolean }>(await access(get("/api/access", device ? { "X-Device-User": device } : {})));

beforeAll(async () => { supabase = await FakeSupabase.start(); });
beforeEach(async () => {
  jar = new Map();
  ip = `203.0.113.${++lastIp}`; // counts start over in each test
  push.send.mockReset();
  await supabase.clear();
  vi.stubGlobal("fetch", vi.fn((url: string, init: RequestInit) => supabase.fetch(url, init)));
  for (const [k, v] of Object.entries({
    SUPABASE_URL: SUPABASE, SUPABASE_SECRET_KEY: "sb_secret_x", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x",
    SITE_URL: "https://real.example", CLIENT_IP_HEADER: "x-ip", NEXT_PUBLIC_PAYWALL_ENABLED: "false",
    VAPID_PUBLIC_KEY: "public", VAPID_PRIVATE_KEY: "private", CRON_SECRET: "cron-test",
  })) vi.stubEnv(k, v);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("rate limits count people, not addresses", () => {
  it("lets a second person behind the same address in when the first has used up theirs", async () => {
    await join("one@example.com");
    const one = jar;
    jar = new Map();
    await join("two@example.com");
    const two = jar;
    jar = one;
    for (let i = 0; i < 120; i++) await access(get("/api/access"));
    const refused = await access(get("/api/access"));
    expect(refused.status).toBe(429);
    expect(await refused.json()).toEqual({ error: "slow_down" });
    ip = "198.51.100.7"; // moving to another network does not reset it
    expect((await access(get("/api/access"))).status).toBe(429);
    jar = two;
    expect((await access(get("/api/access"))).status).toBe(200);
  });

  it("holds strangers back by address, with a much higher ceiling", async () => {
    let status = 200;
    let n = 0;
    while (status === 200 && n < 5_000) { status = (await access(get("/api/access"))).status; n += 1; }
    expect(status).toBe(429);
    expect(n).toBe(120 * IP_CEILING + 1);
    ip = "198.51.100.8";
    expect((await access(get("/api/access"))).status).toBe(200);
  });
});

describe("sign-up attribution belongs to the server", () => {
  it("is written once, readable by its owner only, and never by the browser", async () => {
    await join("fan@example.com", { ref: "creator_1", utm_source: "tiktok" });
    const mine = tokenOf();
    const id = userOf("fan@example.com").id;
    const own = "select ref, utm_source from public.signup_attribution";
    expect(await supabase.as(mine, own)).toEqual([{ ref: "creator_1", utm_source: "tiktok" }]);
    jar = new Map();
    await join("other@example.com");
    expect(await supabase.as(tokenOf(), own)).toEqual([]);
    await expect(supabase.as(null, own)).rejects.toThrow(/permission denied/);
    for (const sql of [
      "update public.signup_attribution set ref = 'me'", "delete from public.signup_attribution",
      `insert into public.signup_attribution (user_id, ref, method) values ('${id}', 'me', 'email')`,
      `select public.record_signup_attribution('${id}', 'me', null, 'email')`,
    ]) await expect(supabase.as(mine, sql), sql).rejects.toThrow(/permission denied/);
    // Not even the server changes it.
    expect(await rows(`select public.record_signup_attribution('${id}', 'later', null, 'google') as v`)).toEqual([{ v: false }]);
    await expect(supabase.pg.exec("update public.signup_attribution set ref = 'later'")).rejects.toThrow(/never change/);
    expect(await supabase.as(mine, own)).toEqual([{ ref: "creator_1", utm_source: "tiktok" }]);
  });

  it("copies what older accounts had, once, and leaves junk behind", async () => {
    const old = await FakeSupabase.start(`
      insert into auth.users (id, email, raw_user_meta_data) values
        ('00000000-0000-4000-8000-000000000001', 'a@x.test', '{"ref":" friend_01 ","utm_source":"tiktok"}'),
        ('00000000-0000-4000-8000-000000000002', 'b@x.test', '{"ref":"<script>","utm_source":"ads"}'),
        ('00000000-0000-4000-8000-000000000003', 'c@x.test', '{"ref":"bad code"}'),
        ('00000000-0000-4000-8000-000000000004', 'd@x.test', '{}');`);
    const all = async () => (await old.pg.query("select ref, utm_source, method from public.signup_attribution order by user_id")).rows;
    const expected = [{ ref: "friend_01", utm_source: "tiktok", method: "backfill" }, { ref: null, utm_source: "ads", method: "backfill" }];
    expect(await all()).toEqual(expected);
    // Somebody edits their own metadata afterwards, and the migration is run again.
    await old.pg.exec(`update auth.users set raw_user_meta_data = '{"ref":"self_made"}'`);
    await old.pg.exec(migration("095_signup_attribution.sql"));
    expect(await all()).toEqual(expected);
  });
});

const form = (props: Pick<ComponentProps<typeof SignInForm>, "problem" | "start">) =>
  createElement(AppProvider, null, createElement(SignInForm, { next: null, google: true, googleFailed: false, legal: false, ...props }));

describe("proof of consent", () => {
  it("refuses an email sign-up without it, and makes no account", async () => {
    const attempt = async (body: object) => {
      const res = await signup(post("/api/auth/signup", { email: "no@example.com", password: PASSWORD, ...body }));
      return [res.status, (await json<{ error: string }>(res)).error];
    };
    expect(await attempt({})).toEqual([400, "not_agreed"]);
    expect(await attempt({ consentVersion: CONSENT_VERSION })).toEqual([400, "not_agreed"]);
    expect(await attempt({ agreed: "true", consentVersion: CONSENT_VERSION })).toEqual([400, "not_agreed"]);
    expect(await attempt({ agreed: true })).toEqual([400, "not_agreed"]);
    expect(await attempt({ agreed: true, consentVersion: "2020-01-01/2020-01-01" })).toEqual([409, "consent_outdated"]);
    expect(supabase.users.size).toBe(0);
  });

  it("stores who, what, how, when, which browser and a hashed address", async () => {
    await join("yes@example.com");
    const [row] = await rows<Record<string, unknown>>("select * from public.consent_events");
    expect(row).toMatchObject({ user_id: userOf("yes@example.com").id, method: "email", terms_version: TERMS_VERSION, privacy_version: PRIVACY_VERSION, user_agent: "Test Browser 1" });
    expect(row.accepted_at).toBeInstanceOf(Date);
    expect(row.ip_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(row)).not.toContain(ip);
  });

  it("asks the same of Google", async () => {
    expect((await google(get("/api/auth/google?consent=1"))).headers.get("location")).toBe("/login?mode=signup&problem=google");
    expect(jar.has(CONSENT_COOKIE)).toBe(false);
    expect((await google(get("/api/auth/google?consent=1&consentVersion=old"))).headers.get("location")).toBe("/login?mode=signup&problem=consent_outdated");
    expect(jar.has(CONSENT_COOKIE)).toBe(false);
    await google(get(`/api/auth/google?consent=1&consentVersion=${encodeURIComponent(CONSENT_VERSION)}`));
    await callback(get(`/api/auth/callback?code=${await supabase.google("g@example.com")}`));
    expect(await rows("select method, terms_version, user_agent from public.consent_events")).toEqual([{ method: "google", terms_version: TERMS_VERSION, user_agent: "Test Browser 1" }]);
  });

  it("sends Google sign-up with an outdated consent version back to sign-up with the refresh message", async () => {
    expect((await google(get("/api/auth/google?consent=1&consentVersion=old"))).headers.get("location")).toBe("/login?mode=signup&problem=consent_outdated");
    expect(jar.has(CONSENT_COOKIE)).toBe(false);
    const html = renderToStaticMarkup(form({ problem: "consent_outdated", start: "signup" })).replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ");
    expect(html).toContain("The Terms of Service or Privacy Policy changed since this page loaded. Refresh this page, then try again.");
    expect(html).not.toContain("Google sign-in didn't finish. Please try again.");
    expect(readFileSync(new URL("../app/login/page.tsx", import.meta.url), "utf8")).toContain("redirect(search ? `/signin?${search}` : \"/signin\")");
    expect(readFileSync(new URL("../app/signin/page.tsx", import.meta.url), "utf8")).toContain('problem={typeof params.problem === "string" && params.problem.trim() ? params.problem : null}');
  });

  it("never shows what a link put in ?problem=, only our own messages", () => {
    const shown = (problem: string | null) => {
      const html = renderToStaticMarkup(form({ problem, start: "signin" }));
      // The message's words, without the small mark drawn in front of them (the mark is for the eye; a screen reader skips it).
      return /<p role="alert"[^>]*>(.*?)<\/p>/.exec(html)?.[1].replace(/^<svg[^>]*aria-hidden="true"[^>]*>.*?<\/svg>/, "").replace(/^<span class="min-w-0">(.*)<\/span>$/, "$1").replace(/&#x27;/g, "'") ?? null;
    };
    const generic = "That didn't work just now. Check your connection and try again.";
    expect(shown(null)).toBeNull();
    expect(shown("")).toBeNull();
    expect(shown("   ")).toBeNull();
    expect(shown("google")).toBe("Google sign-in didn't finish. Please try again.");
    // The last ones are words every JavaScript object knows, and messages that only the form itself may show.
    for (const problem of ["Call 555-0100 to unlock your account", "<b>hi</b>", "constructor", "toString", "__proto__", "email_taken"]) expect(shown(problem), problem).toBe(generic);
  });

  it("keeps a Google account without consent out until it agrees to the current text", async () => {
    await google(get("/api/auth/google"));
    await callback(get(`/api/auth/callback?code=${await supabase.google("late@example.com")}`));
    expect((await savePrefs(post("/api/push/preferences", {}))).status).toBe(403);
    expect((await agree(post("/api/auth/agree", { agreed: true }))).status).toBe(400);
    expect((await agree(post("/api/auth/agree", { agreed: true, consentVersion: "old" }))).status).toBe(409);
    expect((await agree(post("/api/auth/agree", AGREED))).status).toBe(200);
    expect(await rows("select method, ip_hash is not null as hashed from public.consent_events")).toEqual([{ method: "google", hashed: true }]);
  });

  it("does not accept a consent cookie somebody made up", async () => {
    jar.set(CONSENT_COOKIE, `${makeConsentCookieValue()!.split(".")[0]}.forged`);
    await callback(get(`/api/auth/callback?code=${await supabase.google("forged@example.com")}`));
    expect(await rows("select 1 from public.consent_events")).toEqual([]);
  });

  it("still records the agreement when migration 096 has not been applied yet", async () => {
    await supabase.pg.exec("alter table public.consent_events drop column user_agent, drop column ip_hash");
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await join("early@example.com")).toBe(200);
    quiet.mockRestore();
    expect(await rows("select method from public.consent_events")).toEqual([{ method: "email" }]);
    await supabase.pg.exec(migration("096_consent_proof.sql"));
  });
});

describe("deleting the account", () => {
  it("ends every sign-in, and tells other devices the account is gone", async () => {
    await join("gone@example.com");
    const phone = jar;
    const id = userOf("gone@example.com").id;
    jar = new Map();
    expect((await signin(post("/api/auth/signin", { email: "gone@example.com", password: PASSWORD }))).status).toBe(200);
    const laptop = jar;
    expect(await rows("select 1 from auth.sessions")).toHaveLength(2);
    jar = phone;
    expect((await removeAccount(post("/api/account/delete", { confirm: "DELETE" }))).status).toBe(200);
    const revoked = supabase.sent.findIndex((x) => x.path.endsWith("/logout"));
    const deleted = supabase.sent.findIndex((x) => x.method === "DELETE" && x.path.includes("/admin/users/"));
    expect(revoked).toBeGreaterThan(-1);
    expect(revoked).toBeLessThan(deleted);
    expect(await rows("select 1 from auth.sessions")).toEqual([]);
    jar = laptop;
    expect(await ask(id)).toMatchObject({ user: null, deleted: true });
  });

  it("signs the other devices out but keeps this one when the deletion fails", async () => {
    await join("stay@example.com");
    const phone = jar;
    jar = new Map();
    await signin(post("/api/auth/signin", { email: "stay@example.com", password: PASSWORD }));
    jar = phone;
    supabase.before = (method, path) => { if (method === "DELETE" && path.includes("/admin/users/")) throw new TypeError("down"); };
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await removeAccount(post("/api/account/delete", { confirm: "DELETE" }))).status).toBe(502);
    quiet.mockRestore();
    supabase.before = null;
    expect(await rows("select 1 from auth.sessions")).toHaveLength(1);
    expect((await ask()).user).toBe(userOf("stay@example.com").id);
  });

  it("keeps the data of a device whose session ended for another reason", async () => {
    await join("kept@example.com");
    const phone = jar;
    const id = userOf("kept@example.com").id;
    jar = new Map();
    await signin(post("/api/auth/signin", { email: "kept@example.com", password: PASSWORD }));
    await endOtherSessions(tokenOf()); // what a password change does to the phone
    expect(phone.size).toBeGreaterThan(0);
    jar = new Map(); // the phone's sign-in no longer works
    const answer = await ask(id);
    expect(answer.user).toBeNull();
    expect(mustWipe(answer)).toBe(false);
    // Only this one wipes.
    expect(mustWipe({ user: null, deleted: true })).toBe(true);
    for (const other of [null, undefined, { user: null }, { user: null, deleted: false }, { user: id, deleted: true }]) expect(mustWipe(other)).toBe(false);
    // The app wipes in one place, behind that answer, and a signed-out person goes to sign-in.
    const store = readFileSync(new URL("../lib/store.tsx", import.meta.url), "utf8");
    expect(store.match(/await forgetEverything\(\)/g)).toHaveLength(1);
    expect(store).toMatch(/if \(mustWipe\(access\)\) \{[\s\S]{0,120}await forgetEverything\(\)/);
    expect(readFileSync(new URL("../components/layout/AppScreen.tsx", import.meta.url), "utf8")).toContain("router.replace(`/signin?next=");
  });

  it("never says so about an account that is only signed out, or when Supabase can't answer", async () => {
    await join("out@example.com");
    const id = userOf("out@example.com").id;
    jar = new Map();
    expect((await ask(id)).deleted).toBeUndefined();
    expect((await ask("not-an-id")).deleted).toBeUndefined();
    supabase.before = (_method, path) => { if (path.includes("/admin/users/")) throw new TypeError("down"); };
    expect((await ask("00000000-0000-4000-8000-00000000dead")).deleted).toBeUndefined();
  });
});

describe("download my data", () => {
  it("returns every table that has rows of this person, only theirs, and logs it", async () => {
    await join("other@example.com");
    jar = new Map();
    await join("me@example.com", { ref: "creator_1" });
    const id = userOf("me@example.com").id;
    await supabase.pg.query("insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values ($1, 'https://fcm.googleapis.com/1', 'device-key', 'device-secret')", [id]);
    await savePrefs(post("/api/push/preferences", { lunchTime: "12:07" }));
    const res = await exportData(post("/api/account/export"));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-disposition")).toMatch(/^attachment; filename="easylean-data-\d{4}-\d\d-\d\d\.json"$/);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const text = await res.text();
    const file = JSON.parse(text) as { account: { id: string; email: string }; data: Record<string, Record<string, unknown>[]> };
    expect(file.account).toMatchObject({ id, email: "me@example.com" });
    const tables = (await rows<{ t: string }>("select table_name as t from information_schema.columns where table_schema = 'public' and column_name = 'user_id' order by 1")).map((r) => r.t);
    expect(Object.keys(file.data).sort()).toEqual(tables);
    for (const table of ["profiles", "daily_logs", "custom_recipes", "consent_events", "signup_attribution", "notification_preferences"]) expect(tables).toContain(table);
    expect(file.data.signup_attribution).toMatchObject([{ ref: "creator_1" }]);
    expect(file.data.consent_events).toHaveLength(1);
    expect(file.data.notification_preferences).toMatchObject([{ lunch_time: "12:07" }]);
    expect(file.data.push_subscriptions).toMatchObject([{ endpoint: "https://fcm.googleapis.com/1" }]);
    expect(text).not.toMatch(/device-key|device-secret|other@example\.com/);
    expect(await rows("select user_id, user_agent from public.data_exports")).toEqual([{ user_id: id, user_agent: "Test Browser 1" }]);
  });

  it("needs a sign-in, comes from our own site and stops after five an hour", async () => {
    expect((await exportData(post("/api/account/export"))).status).toBe(401);
    await join("often@example.com");
    expect((await exportData(post("/api/account/export", {}, { origin: "https://evil.test" }))).status).toBe(403);
    for (let i = 0; i < 5; i++) expect((await exportData(post("/api/account/export"))).status).toBe(200);
    const refused = await exportData(post("/api/account/export"));
    expect(refused.status).toBe(429);
    expect(await refused.json()).toEqual({ error: "slow_down" });
    const mine = tokenOf();
    for (const sql of ["select * from public.data_exports", `select public.export_my_data('${userOf("often@example.com").id}', null, null)`]) {
      await expect(supabase.as(mine, sql)).rejects.toThrow(/permission denied/);
    }
  });
});

describe("reminders", () => {
  const run = async (secret = "cron-test") => cron(get("/api/cron/notifications", { authorization: `Bearer ${secret}` }));
  const at = (time: string) => vi.setSystemTime(new Date(time));
  const device = (n: number) => ({ endpoint: `https://fcm.googleapis.com/${n}`, keys: { p256dh: "k", auth: "a" } });
  const setUp = async (email: string, devices: number[], prefs: object = {}) => {
    jar = new Map();
    await join(email);
    for (const n of devices) expect((await subscribe(post("/api/push/subscribe", device(n)))).status).toBe(200);
    expect((await savePrefs(post("/api/push/preferences", {
      enabled: true, timezone: "America/New_York", morningSummary: false, afternoonCheckin: false, eveningNudge: false, weekReady: false, tonightDinner: false, mealReminders: true,
      breakfastTime: "08:00", lunchTime: "12:07", dinnerTime: "18:30", ...prefs,
    }))).status).toBe(200);
  };
  const sentTo = () => push.send.mock.calls.map(([sub]) => sub.endpoint);
  beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); at("2027-01-11T17:05:00Z"); });

  it("needs the secret", async () => {
    expect((await run("wrong")).status).toBe(401);
    vi.stubEnv("CRON_SECRET", "");
    expect((await run("")).status).toBe(401);
  });

  it("sends at the chosen local time, once, however often the job runs", async () => {
    await setUp("a@example.com", [1]);
    await run();
    expect(sentTo()).toEqual([]); // 12:05 there
    at("2027-01-11T17:10:00Z");
    await Promise.all([run(), run(), run()]);
    at("2027-01-11T17:15:00Z");
    await run();
    expect(sentTo()).toEqual(["https://fcm.googleapis.com/1"]);
    expect(JSON.parse(push.send.mock.calls[0][1])).toMatchObject({ title: "Lunch reminder" });
    at("2027-01-12T17:10:00Z");
    await run();
    expect(sentTo()).toHaveLength(2);
  });

  it("removes devices that are gone and still reaches the others", async () => {
    await setUp("b@example.com", [1, 2, 3]);
    push.send.mockImplementation(async ({ endpoint }) => {
      if (endpoint.endsWith("/1")) throw Object.assign(new Error("gone"), { statusCode: 410 });
      if (endpoint.endsWith("/2")) throw Object.assign(new Error("gone"), { statusCode: 404 });
    });
    const real = supabase.fetch;
    // The stand-in has no DELETE for tables, so do what the real one does.
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      const u = new URL(String(url));
      if (init.method !== "DELETE" || !u.pathname.endsWith("/push_subscriptions")) return real(url, init);
      await supabase.pg.query("delete from public.push_subscriptions where endpoint = $1", [u.searchParams.get("endpoint")!.replace("eq.", "")]);
      return new Response(null, { status: 204 });
    }));
    at("2027-01-11T17:10:00Z");
    expect(await json(await run())).toMatchObject({ sent: 1, pruned: 2, failed: 0 });
    expect(await rows("select endpoint from public.push_subscriptions")).toEqual([{ endpoint: "https://fcm.googleapis.com/3" }]);
  });

  it("tries again in the next run when no device could be reached", async () => {
    await setUp("c@example.com", [1]);
    push.send.mockRejectedValueOnce(Object.assign(new Error("busy"), { statusCode: 500 }));
    at("2027-01-11T17:10:00Z");
    expect(await json(await run())).toMatchObject({ sent: 0, failed: 1 });
    at("2027-01-11T17:15:00Z");
    expect(await json(await run())).toMatchObject({ sent: 1 });
  });

  it("respects opt-outs, and one broken time zone does not stop the rest", async () => {
    await setUp("off@example.com", [1], { enabled: false });
    await setUp("meals-off@example.com", [2], { mealReminders: false });
    await setUp("odd@example.com", [3], { timezone: "Not/AZone" });
    await setUp("fine@example.com", [4]);
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    at("2027-01-11T17:10:00Z");
    await run();
    quiet.mockRestore();
    expect(sentTo()).toEqual(["https://fcm.googleapis.com/4"]);
  });

  it("moves a shared phone to whoever signed in on it last", async () => {
    await setUp("first@example.com", [1]);
    await setUp("second@example.com", [1]);
    expect(await rows("select user_id from public.push_subscriptions")).toEqual([{ user_id: userOf("second@example.com").id }]);
  });

  it("offers the test reminder everywhere but on the live site", async () => {
    await join("tester@example.com");
    vi.stubEnv("VERCEL_ENV", "production");
    expect((await testPush(post("/api/push/test"))).status).toBe(404);
    expect(await json(await readPrefs())).toMatchObject({ canTest: false });
    vi.stubEnv("VERCEL_ENV", "preview");
    expect((await testPush(post("/api/push/test"))).status).toBe(200);
    expect(await json(await readPrefs())).toMatchObject({ canTest: true });
    expect(readFileSync(new URL("../components/settings/PushNotifications.tsx", import.meta.url), "utf8")).toMatch(/canTest && <Button[^\n]*Send test reminder/);
  });

  it("is started by the database every five minutes", async () => {
    const sql = migration("098_push_delivery.sql");
    expect(sql).toContain("'*/5 * * * *'");
    expect(sql).toContain("vault.decrypted_secrets");
    await expect(supabase.as(null, "select public.call_push_cron()")).rejects.toThrow(/permission denied/);
  });
});

describe("migrations next to the code that runs in production now", () => {
  const FILES = ["095_signup_attribution.sql", "096_consent_proof.sql", "097_data_exports.sql", "098_push_delivery.sql"];

  it("only add: nothing is renamed, dropped, retyped or made required", () => {
    for (const name of FILES) {
      const sql = migration(name).replace(/--.*$/gm, "").toLowerCase();
      expect(sql, name).not.toMatch(/\brename\b|drop (table|column|function|schema|type|constraint|index)|alter column|truncate/);
      for (const [, column] of sql.matchAll(/add column if not exists ([^;]+);/g)) expect(column, name).not.toMatch(/not null/);
    }
  });

  it("accept every write the current production code makes", async () => {
    await join("old-code@example.com");
    const id = userOf("old-code@example.com").id;
    const mine = tokenOf();
    await rows("insert into public.consent_events (user_id, terms_version, privacy_version, method) values ($1, 'a', 'b', 'email')", [id]);
    const save = `insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent) values ('${id}', 'https://fcm.googleapis.com/old', 'k', 'a', 'x')
      on conflict (endpoint) do update set p256dh = excluded.p256dh returning endpoint`;
    expect(await supabase.as(mine, save)).toHaveLength(1);
    expect(await supabase.as(mine, "select endpoint, p256dh, auth from public.push_subscriptions")).toHaveLength(1);
    const sent = "insert into public.notification_sends (user_id, slot, local_date, sent_at) values ($1, 'lunch', '2027-01-01', now()) on conflict (user_id, slot, local_date) do update set sent_at = excluded.sent_at returning slot";
    expect(await rows(sent, [id])).toHaveLength(1);
    expect(await rows(sent, [id])).toHaveLength(1);
  });
});

it("every new migration can be run twice, and every table has row level security", async () => {
  for (const name of ["095_signup_attribution.sql", "096_consent_proof.sql", "097_data_exports.sql", "098_push_delivery.sql"]) await supabase.pg.exec(migration(name));
  expect(await rows("select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity")).toEqual([]);
});
