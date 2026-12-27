import { readdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    get: (k: string) => (jar.has(k) ? { value: jar.get(k)! } : undefined),
    set: (k: string, v: string, o: { maxAge: number }) => void (o.maxAge > 0 ? jar.set(k, v) : jar.delete(k)),
  }),
}));

import { GET as googleStart } from "@/app/api/auth/google/route";
import { POST as signup } from "@/app/api/auth/signup/route";
import { GET as exportData } from "@/app/api/export/route";
import { POST as subscribe } from "@/app/api/push/subscribe/route";
import { isPushAddress } from "@/lib/server/pushHosts";
import { sendWebPush } from "@/lib/server/webpush";
import { FakeSupabase, SUPABASE } from "./fakeSupabase";

let supabase: FakeSupabase;
const rows = async <T,>(sql: string, values: unknown[] = []) => (await supabase.pg.query<T>(sql, values)).rows;
const post = (path: string, body: unknown) => new Request(`http://site.test${path}`, { method: "POST", body: JSON.stringify(body), headers: { host: "site.test" } });

/** Signs up, fills every table with a row of theirs, and returns their id and token. */
async function person(name: string) {
  jar.clear();
  expect((await signup(post("/api/auth/signup", { email: `${name}@example.com`, password: "long enough" }))).status).toBe(200);
  const [{ user_id: id }] = await rows<{ user_id: string }>("select user_id from public.profiles where email = $1", [`${name}@example.com`]);
  await rows("update public.profiles set favorites = $2 where user_id = $1", [id, JSON.stringify([`secret-${name}`])]);
  await rows("insert into public.daily_logs (user_id, log_date, steps, rev) values ($1, '2027-01-05', $2, 1)", [id, name === "ann" ? 1111 : 2222]);
  await rows("insert into public.grocery_checks (user_id, week_index) values ($1, 0)", [id]);
  await rows("insert into public.custom_recipes (id, user_id, title, slot, calories, protein_g, carbs, fat) values ('custom-' || $2, $1, 'Recipe of ' || $2, 'dinner', 400, 30, 30, 10)", [id, name]);
  await rows("insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values ($1, 'https://fcm.googleapis.com/' || $2, 'k', 'a')", [id, name]);
  await rows("insert into public.notification_preferences (user_id) values ($1)", [id]);
  await rows("insert into public.notification_sends (user_id, slot, local_date) values ($1, 'lunch', '2027-01-05')", [id]);
  await rows("insert into public.app_reviews (user_id, rating, comment) values ($1, 5, 'Review of ' || $2)", [id, name]);
  await rows("insert into public.entry_times (user_id, key, edited_at, rev) values ($1, 'favorites', 1, 1)", [id]);
  await rows("insert into public.signup_attributions (user_id, ref_code) values ($1, 'ref-' || $2)", [id, name]);
  const res = await supabase.fetch(`${SUPABASE}/auth/v1/token?grant_type=password`, { method: "POST", headers: { apikey: "sb_publishable_x" }, body: JSON.stringify({ email: `${name}@example.com`, password: "long enough" }) });
  return { id, token: ((await res.json()) as { access_token: string }).access_token };
}

beforeAll(async () => { supabase = await FakeSupabase.start(); });
beforeEach(async () => {
  jar.clear();
  await supabase.clear();
  for (const [k, v] of Object.entries({ SUPABASE_URL: SUPABASE, SUPABASE_SECRET_KEY: "sb_secret_x", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x", SITE_URL: "https://site.test" })) vi.stubEnv(k, v);
  vi.stubGlobal("fetch", vi.fn((input: string | URL | Request, init?: RequestInit) =>
    String(input instanceof Request ? input.url : input).startsWith(SUPABASE) ? supabase.fetch(input, init) : Promise.reject(new Error("offline"))));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const OWNED = "select c.table_name as t from information_schema.columns c join information_schema.tables b using (table_schema, table_name) where c.table_schema = 'public' and c.column_name = 'user_id' and b.table_type = 'BASE TABLE' order by 1";

describe("row level security", () => {
  it("is on for every table, and nothing is open to visitors", async () => {
    const tables = await rows<{ name: string; kind: string; rls: boolean; anon: boolean; options: string[] | null }>(`
      select relname as name, relkind as kind, relrowsecurity as rls, reloptions as options,
        has_table_privilege('anon', oid, 'select, insert, update, delete, truncate') or has_any_column_privilege('anon', oid, 'select, insert, update') as anon
      from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p', 'v', 'm', 'f')`);
    expect(tables.length).toBeGreaterThan(15);
    for (const t of tables) {
      expect(t.anon, t.name).toBe(false);
      if (t.kind === "v") expect(t.options, t.name).toContain("security_invoker=true");
      else expect(t.rls, t.name).toBe(true);
    }
  });

  it("asks for a live sign-in on every table people can reach", async () => {
    const open = await rows<{ name: string; live: boolean }>(`
      select c.relname as name, exists (select 1 from pg_policy p where p.polrelid = c.oid and not p.polpermissive and p.polcmd = '*'
        and pg_get_expr(p.polqual, p.polrelid) like '%live_session%') as live
      from pg_class c where relnamespace = 'public'::regnamespace and relkind = 'r'
        and (has_table_privilege('authenticated', c.oid, 'select, insert, update, delete') or has_any_column_privilege('authenticated', c.oid, 'select, insert, update'))`);
    expect(open.length).toBeGreaterThan(8);
    expect(open.filter((t) => !t.live)).toEqual([]);
  });

  it("lets people run only the functions meant for them", async () => {
    const callable = (role: string) => rows<{ f: string }>("select proname as f from pg_proc where pronamespace = 'public'::regnamespace and has_function_privilege($1, oid, 'execute') order by 1", [role]);
    expect(await callable("anon")).toEqual([]);
    expect((await callable("authenticated")).map((r) => r.f)).toEqual(["live_session", "sync_my_data", "sync_my_data_v2"]);
  });

  it("shows, changes and deletes nobody else's rows in any table", async () => {
    const ann = await person("ann");
    const bob = await person("bob");
    const tables = (await rows<{ t: string }>(OWNED)).map((r) => r.t);
    expect(tables.length).toBeGreaterThan(10);
    const copy = async () => JSON.stringify(await Promise.all(tables.map((t) => rows(`select * from public.${t} where user_id = $1`, [bob.id]))));
    const before = await copy();
    let seen = 0;
    for (const t of tables) {
      expect(await rows(`select 1 from public.${t} where user_id = $1`, [bob.id]), `${t} has nothing to steal`).not.toEqual([]);
      const mine = await supabase.as(ann.token, `select user_id from public.${t}`).catch((e: Error) => { expect(e.message, t).toMatch(/permission denied/); return null; });
      if (mine) {
        seen++;
        expect(new Set(mine.map((r) => (r as { user_id: string }).user_id)), t).toEqual(new Set([ann.id]));
      }
      for (const sql of [`delete from public.${t} where user_id = '${bob.id}'`, `update public.${t} set user_id = '${ann.id}' where user_id = '${bob.id}'`, `insert into public.${t} (user_id) values ('${bob.id}')`]) {
        await supabase.as(ann.token, sql).catch(() => {});
      }
    }
    expect(seen).toBeGreaterThan(7);
    expect(await copy()).toBe(before);
  });

  it("ends at once for a token whose sign-in is over", async () => {
    const ann = await person("ann");
    await rows("delete from auth.sessions where user_id = $1", [ann.id]);
    for (const { t } of await rows<{ t: string }>(OWNED)) {
      expect(await supabase.as(ann.token, `select 1 from public.${t}`).catch(() => []), t).toEqual([]);
    }
  });
});

describe("export", () => {
  it("holds only the caller's data, whatever the request says", async () => {
    const bob = await person("bob");
    await person("ann"); // signed in now
    for (const query of ["", `?user=${bob.id}&user_id=${bob.id}&email=bob@example.com`, `?format=csv&user=${bob.id}`]) {
      const res = await exportData(new Request(`http://site.test/api/export${query}`));
      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toBe("no-store");
      const text = await res.text();
      expect(text).toContain("1111");
      expect(text).not.toMatch(/bob|2222/);
      expect(text).not.toContain(bob.id);
    }
  });

  it("is refused without a sign-in and from other websites", async () => {
    await person("ann");
    expect((await exportData(new Request("http://site.test/api/export", { headers: { "sec-fetch-site": "cross-site" } }))).status).toBe(403);
    jar.clear();
    expect((await exportData(new Request("http://site.test/api/export"))).status).toBe(401);
  });
});

describe("rate limits", () => {
  /** Leaves the cookie that makes the way back from Google ask Supabase. */
  const signInWithGoogleStart = () => googleStart(new Request("http://site.test/api/auth/google"));

  // Found on disk, so a new route without a limit fails here.
  const files = readdirSync("app/api", { recursive: true, encoding: "utf8" }).map((f) => f.replaceAll("\\", "/")).filter((f) => f.endsWith("route.ts")).sort();

  it.each(files)("%s", async (file) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_x");
    const route = (await import(/* @vite-ignore */ pathToFileURL(path.resolve("app/api", file)).href)) as Record<string, unknown>;
    const methods = ["GET", "POST", "PUT", "PATCH", "DELETE"].filter((m) => typeof route[m] === "function");
    expect(methods).not.toEqual([]);
    for (const [i, method] of methods.entries()) {
      const call = route[method] as (req: Request, ctx: unknown) => Promise<Response>;
      const hit = (ip: string) => call(new Request(`http://site.test/api/${file}?code=x`, {
        method, headers: { host: "site.test", "x-real-ip": ip }, body: method === "GET" ? undefined : JSON.stringify({ email: "a@example.com", password: "long enough", token: "long-enough-token" }),
      }), { params: Promise.resolve({ code: "0000000000000" }) });
      const ip = `198.51.${files.indexOf(file)}.${i + 1}`;
      // People land on these three as pages, so they are sent somewhere useful instead. That must differ from what happened before.
      const page = /google|callback|checkout\/return/.test(file);
      if (/callback/.test(file)) await signInWithGoogleStart();
      const answer = async () => {
        const before = vi.mocked(fetch).mock.calls.length;
        const res = await hit(ip);
        return { status: res.status, seen: `${res.headers.get("location")} ${vi.mocked(fetch).mock.calls.length - before}` };
      };
      const sentAway = /(problem=google|checkout=retry#price) 0$/; // and nobody else was asked
      const first = await answer();
      let refused = false;
      for (let n = 0; n < 610 && !refused; n++) {
        if (/callback/.test(file)) await signInWithGoogleStart();
        const now = await answer();
        refused = page ? now.status === 303 && sentAway.test(now.seen) && !sentAway.test(first.seen) : now.status === 429;
      }
      expect(refused, `${method} is never refused`).toBe(true);
    }
  });
});

describe("push addresses", () => {
  it("are only those of real push services", async () => {
    for (const ok of ["https://fcm.googleapis.com/fcm/send/x", "https://web.push.apple.com/x", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://wns2-by3p.notify.windows.com/w/?token=x"]) expect(isPushAddress(ok), ok).toBe(true);
    for (const bad of ["http://fcm.googleapis.com/x", "https://169.254.169.254/latest", "https://localhost/x", "https://fcm.googleapis.com.evil.test/x", "https://fcm.googleapis.com:8443/x", "https://a@web.push.apple.com/x", "https://evilnotify.windows.com/x", "https://site.test/api/account/delete", "", "x"]) expect(isPushAddress(bad), bad).toBe(false);
    await person("ann");
    expect((await subscribe(post("/api/push/subscribe", { endpoint: "https://169.254.169.254/x", keys: { p256dh: "k", auth: "a" } }))).status).toBe(400);
    expect(await sendWebPush({ endpoint: "https://10.0.0.1/x", p256dh: "k", auth: "a" }, { title: "", body: "", url: "" })).toBe("gone");
  });
});
