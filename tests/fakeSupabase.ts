import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const MIGRATIONS = "supabase/migrations";
export const SUPABASE = "https://project.supabase.co";

interface FakeUser {
  id: string;
  email: string;
  password: string;
  google: boolean;
  app_metadata: Record<string, unknown>;
  user_metadata: Record<string, unknown>;
  created_at: string;
}
interface Claims { sub: string; session_id: string; exp: number; role: string }
const encode = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url");
const claimsOf = (token: string | null | undefined): Claims | null => {
  try {
    return JSON.parse(Buffer.from(token!.split(".")[1], "base64url").toString()) as Claims;
  } catch {
    return null;
  }
};

/** Supabase with a real Postgres engine running our real migrations, including meal-slot deletes. Only the sign-in service is imitated. */
export class FakeSupabase {
  users = new Map<string, FakeUser>();
  sent: { method: string; path: string; headers: Headers; body: Record<string, unknown> }[] = [];
  down = false;
  /** How long new sign-ins last before they must be renewed. */
  lasts = 3600;
  /** Runs before each request, to make things happen at an awkward moment or fail. */
  before: ((method: string, path: string) => unknown) | null = null;
  /** One-time codes and email tokens, by the address they are for. */
  codes = new Map<string, string>();
  resets = new Map<string, string>();
  /** Renewal tokens and the sessions they belong to. */
  renewals = new Map<string, { user: string; session: string }>();
  private constructor(public pg: PGlite) {}

  static async start(before = ""): Promise<FakeSupabase> {
    const pg = new PGlite();
    await pg.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth;
      create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb not null default '{}');
      create table auth.sessions (id uuid primary key, user_id uuid not null references auth.users on delete cascade);
      create function auth.jwt() returns jsonb language sql stable as $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
      create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;
      grant usage on schema auth, public to anon, authenticated, service_role;
      alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
      alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;`);
    await pg.exec(before);
    for (const file of readdirSync(MIGRATIONS).filter((name) => name.endsWith(".sql")).sort()) {
      await pg.exec(readFileSync(`${MIGRATIONS}/${file}`, "utf8"));
    }
    return new FakeSupabase(pg);
  }
  async clear() {
    await this.pg.exec("delete from auth.users; delete from public.attempts");
    try {
      await this.pg.exec("delete from public.consent_events");
    } catch {
      // Older fixtures or a test that dropped the table.
    }
    this.users.clear();
    this.sent = [];
    this.down = false;
    this.lasts = 3600;
    this.before = null;
  }

  /** Somebody picks a Google account. Supabase joins it to an existing account with the same address. */
  async google(email: string): Promise<string> {
    const user = [...this.users.values()].find((u) => u.email === email) ?? (await this.add(email, ""));
    user.google = true;
    const code = randomUUID();
    this.codes.set(code, user.id);
    return code;
  }
  private async add(email: string, password: string): Promise<FakeUser> {
    const user = { id: randomUUID(), email, password, google: false, app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
    this.users.set(user.id, user);
    await this.pg.query("insert into auth.users values ($1, $2)", [user.id, email]);
    return user;
  }

  /** Runs SQL the way a browser holding this token could, straight against the database. */
  async as<T>(token: string | null, sql: string, values: unknown[] = []): Promise<T[]> {
    return this.pg.transaction(async (tx) => {
      const claims = claimsOf(token);
      await tx.query("select set_config('request.jwt.claims', $1, true)", [claims ? JSON.stringify(claims) : ""]);
      await tx.exec(`set local role ${claims ? "authenticated" : "anon"}`);
      return (await tx.query<T>(sql, values)).rows;
    });
  }

  fetch = async (input: string | URL | Request, init: RequestInit = {}): Promise<Response> => {
    const url = new URL(String(input));
    const method = init.method ?? "GET";
    await this.before?.(method, url.pathname);
    const headers = new Headers(init.headers);
    const parsed = init.body ? JSON.parse(init.body as string) as unknown : {};
    const body = (parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {}) as Record<string, unknown>;
    this.sent.push({ method, path: url.pathname, headers, body });
    if (this.down) throw new TypeError("connection refused");
    const key = headers.get("apikey");
    if (key !== "sb_secret_x" && key !== "sb_publishable_x") return Response.json({}, { status: 401 });
    const secret = key === "sb_secret_x";
    const bearer = headers.get("authorization")?.replace("Bearer ", "");
    const token = bearer === key ? null : bearer;
    const no = (status: number, error_code: string) => Response.json({ code: status, error_code, msg: error_code }, { status });
    const show = (u: FakeUser) => ({
      id: u.id,
      aud: "authenticated",
      email: u.email,
      app_metadata: { ...u.app_metadata, provider: u.google ? "google" : "email", providers: [u.google ? "google" : "email"] },
      identities: [{ provider: u.google ? "google" : "email" }],
      user_metadata: { ...u.user_metadata },
      created_at: u.created_at,
    });

    const table = /^\/rest\/v1\/([a-z_]+)$/.exec(url.pathname)?.[1];
    if (table) {
      const run = async (sql: string, values: unknown[] = []) => {
        if (secret && !token) {
          return this.pg.transaction(async (tx) => {
            await tx.exec("set local role service_role");
            return (await tx.query(sql, values)).rows;
          });
        }
        return this.as(token ?? null, sql, values);
      };
      try {
        if (method === "POST") {
          const rows = (Array.isArray(parsed) ? parsed : [parsed]) as Record<string, unknown>[];
          // An upsert, like the real API: change the row that has the same primary key.
          const merge = new Headers(init?.headers).get("prefer")?.includes("merge-duplicates");
          const key = merge && (await this.pg.query<{ attname: string }>(
            "select a.attname from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey) where i.indrelid = $1::regclass and i.indisprimary",
            [`public.${table}`],
          )).rows.map((r) => r.attname).join(", ");
          for (const row of rows) {
            const names = Object.keys(row);
            await run(
              `insert into public.${table} (${names.join(", ")}) values (${names.map((_, i) => `$${i + 1}`).join(", ")})${key ? ` on conflict (${key}) do update set ${names.map((n) => `${n} = excluded.${n}`).join(", ")}` : ""}`,
              names.map((name) => row[name]),
            );
          }
          return new Response(null, { status: 201 });
        }
        if (method === "GET" || method === "DELETE") {
          const filters = [...url.searchParams.entries()].filter(([key]) => !["select", "limit", "offset", "order"].includes(key));
          const OPERATORS: Record<string, string> = { eq: "=", gt: ">", gte: ">=", lt: "<", lte: "<=" };
          const values: unknown[] = [];
          const where = filters.map(([key, filter]) => {
            const [, operator, value] = /^(eq|gte|gt|lte|lt|in)\.(.*)$/.exec(filter) ?? [, "eq", filter];
            if (operator === "in") {
              const wanted = value!.slice(1, -1).split(",").map((v) => v.replace(/^"|"$/g, ""));
              return `${key}::text in (${wanted.map((v) => `$${values.push(v)}`).join(", ")})`;
            }
            return `${key} ${OPERATORS[operator!]} $${values.push(value)}`;
          }).join(" and ");
          if (method === "DELETE") {
            // As the real API: the person's own role, so the row rules decide what may go. Never without a filter.
            if (!where) return Response.json({ message: "DELETE requires a WHERE clause", code: "21000" }, { status: 400 });
            await run(`delete from public.${table} where ${where}`, values);
            return new Response(null, { status: 204 });
          }
          const limit = url.searchParams.get("limit");
          const order = url.searchParams.get("order")?.replaceAll(".asc", "").replaceAll(".desc", " desc");
          const offset = Number(url.searchParams.get("offset") ?? 0);
          const sql = `select * from public.${table}${where ? ` where ${where}` : ""}${order ? ` order by ${order}` : ""}${offset ? ` offset ${offset}` : ""}${limit ? ` limit ${Number(limit)}` : ""}`;
          return Response.json(await run(sql, values));
        }
        return Response.json({ message: "unsupported" }, { status: 405 });
      } catch (error) {
        return Response.json({ message: String(error), code: "PGRST205" }, { status: 404 });
      }
    }

    const fn = /^\/rest\/v1\/rpc\/(\w+)$/.exec(url.pathname)?.[1];
    if (fn) {
      const names = Object.keys(body);
      const isList = (v: unknown) => Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === "number");
      const values = names.map((n) => (typeof body[n] === "object" && body[n] !== null && !isList(body[n]) ? JSON.stringify(body[n]) : body[n]));
      const sql = `select public.${fn}(${names.map((n, i) => `${n} => $${i + 1}`)}) as v`;
      try {
        const rows = secret && !token
          ? await this.pg.transaction(async (tx) => { await tx.exec("set local role service_role"); return (await tx.query<{ v: unknown }>(sql, values)).rows; })
          : await this.as<{ v: unknown }>(token ?? null, sql, values);
        return Response.json(rows[0].v);
      } catch (error) {
        console.error(fn, error);
        const missing = (error as { code?: string }).code === "42883" && String(error).includes(fn);
        return Response.json({ message: String(error), code: missing ? "PGRST202" : (error as { code?: string }).code }, { status: missing ? 404 : 400 });
      }
    }

    const path = url.pathname.replace("/auth/v1", "");
    const claims = claimsOf(token);
    const live = async (id: string) => (await this.pg.query("select 1 from auth.sessions where id = $1", [id])).rows.length > 0;
    const open = async (user: FakeUser, session = randomUUID() as string) => {
      await this.pg.query("insert into auth.sessions values ($1, $2) on conflict do nothing", [session, user.id]);
      const exp = Math.floor(Date.now() / 1000) + this.lasts;
      const refresh_token = randomUUID();
      this.renewals.set(refresh_token, { user: user.id, session });
      return Response.json({
        access_token: `${encode({ alg: "HS256" })}.${encode({ sub: user.id, session_id: session, exp, role: "authenticated" })}.${encode("signature")}`,
        token_type: "bearer", expires_in: this.lasts, expires_at: exp, refresh_token, user: show(user),
      });
    };
    if (path === "/settings") return Response.json({ external: { google: true } });
    if (path === "/user") {
      if (!claims || claims.exp * 1000 < Date.now()) return no(403, "bad_jwt");
      if (!(await live(claims.session_id))) return no(403, "session_not_found");
      return Response.json(show(this.users.get(claims.sub)!));
    }
    if (path === "/logout") {
      // scope=others ends every sign-in of this person but the one asking; local ends only that one.
      if (claims && url.searchParams.get("scope") === "others") {
        await this.pg.query("delete from auth.sessions where user_id = $1 and id <> $2", [claims.sub, claims.session_id]);
      } else if (claims) await this.pg.query("delete from auth.sessions where id = $1", [claims.session_id]);
      return new Response(null, { status: 204 });
    }
    if (path === "/recover") {
      const user = [...this.users.values()].find((u) => u.email === body.email);
      if (user) this.resets.set(`token-${user.id}`, user.id);
      return Response.json({});
    }
    if (path.startsWith("/admin/") && !secret) return no(403, "not_admin");
    if (path === "/admin/users" && method === "POST") {
      if ([...this.users.values()].some((u) => u.email === body.email)) return no(422, "email_exists");
      const created = await this.add(body.email as string, body.password as string);
      if (body.user_metadata && typeof body.user_metadata === "object" && !Array.isArray(body.user_metadata)) {
        Object.assign(created.user_metadata, body.user_metadata);
      }
      return Response.json(show(created));
    }
    const id = /^\/admin\/users\/([\w-]+)$/.exec(path)?.[1];
    if (id) {
      const user = this.users.get(id);
      if (!user) return no(404, "user_not_found");
      if (method === "PUT") {
        Object.assign(user.app_metadata, body.app_metadata);
        if (body.user_metadata && typeof body.user_metadata === "object" && !Array.isArray(body.user_metadata)) {
          Object.assign(user.user_metadata, body.user_metadata);
        }
        if (body.password) {
          user.password = body.password as string;
          await this.pg.query("delete from auth.sessions where user_id = $1", [id]); // as the real one does
        }
      }
      if (method === "DELETE") {
        this.users.delete(id);
        await this.pg.query("delete from auth.users where id = $1", [id]);
      }
      return Response.json(show(user));
    }
    const once = (from: Map<string, string>, k: unknown) => { const v = from.get(String(k)); from.delete(String(k)); return v ? this.users.get(v) : undefined; };
    let user: FakeUser | undefined;
    if (path === "/verify") user = once(this.resets, body.token_hash);
    else if (url.search === "?grant_type=pkce") user = body.code_verifier ? once(this.codes, body.auth_code) : undefined;
    else if (url.search === "?grant_type=password") user = [...this.users.values()].find((u) => u.email === body.email && u.password && u.password === body.password);
    else if (url.search === "?grant_type=refresh_token") {
      const old = this.renewals.get(String(body.refresh_token));
      this.renewals.delete(String(body.refresh_token));
      if (!old || !(await live(old.session))) return no(400, "refresh_token_not_found");
      return open(this.users.get(old.user)!, old.session);
    }
    return user ? open(user) : no(400, path === "/verify" ? "otp_expired" : "invalid_credentials");
  };
}
