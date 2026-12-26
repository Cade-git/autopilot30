import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const MIGRATION = "supabase/migrations/20261226000000_accounts.sql";
export const SUPABASE = "https://project.supabase.co";

interface FakeUser { id: string; email: string; password: string; google: boolean }

/** Supabase with a real Postgres engine running our real migration. Only the sign-in service is imitated. */
export class FakeSupabase {
  users = new Map<string, FakeUser>();
  sent: { method: string; path: string; headers: Headers; body: Record<string, unknown> }[] = [];
  down = false;
  /** Runs before each request, to make things happen at an awkward moment or fail. */
  before: ((method: string, path: string) => unknown) | null = null;
  /** One-time codes and email tokens, by the address they are for. */
  codes = new Map<string, string>();
  resets = new Map<string, string>();
  private constructor(public pg: PGlite) {}

  static async start(): Promise<FakeSupabase> {
    const pg = new PGlite();
    await pg.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth; create table auth.users (id uuid primary key);
      grant usage on schema public to anon, authenticated, service_role;
      alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
      alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;`);
    await pg.exec(readFileSync(MIGRATION, "utf8"));
    return new FakeSupabase(pg);
  }
  async clear() {
    await this.pg.exec("delete from auth.users; delete from public.attempts");
    this.users.clear();
    this.sent = [];
    this.down = false;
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
    const user = { id: randomUUID(), email, password, google: false };
    this.users.set(user.id, user);
    await this.pg.query("insert into auth.users values ($1)", [user.id]);
    return user;
  }

  fetch = async (input: string | URL | Request, init: RequestInit = {}): Promise<Response> => {
    const url = new URL(input as string);
    const method = init.method ?? "GET";
    await this.before?.(method, url.pathname);
    const headers = new Headers(init.headers);
    const body = init.body ? (JSON.parse(init.body as string) as Record<string, unknown>) : {};
    this.sent.push({ method, path: url.pathname, headers, body });
    if (this.down) throw new TypeError("connection refused");
    if (headers.get("apikey") !== "sb_secret_x") return Response.json({}, { status: 401 });
    const no = (status: number, error_code: string) => Response.json({ error_code }, { status });
    const show = (u: FakeUser) => ({ id: u.id, email: u.email });

    const fn = /^\/rest\/v1\/rpc\/(\w+)$/.exec(url.pathname)?.[1];
    if (fn) {
      const names = Object.keys(body);
      const values = names.map((n) => (typeof body[n] === "object" && body[n] !== null ? JSON.stringify(body[n]) : body[n]));
      try {
        const { rows } = await this.pg.transaction(async (tx) => {
          await tx.exec("set local role service_role");
          return tx.query<{ v: unknown }>(`select public.${fn}(${names.map((n, i) => `${n} => $${i + 1}`)}) as v`, values);
        });
        return Response.json(rows[0].v);
      } catch (error) {
        console.error(fn, error);
        return no(400, "database");
      }
    }
    const path = url.pathname.replace("/auth/v1", "");
    if (path === "/settings") return Response.json({ external: { google: true } });
    if (path === "/recover") {
      const user = [...this.users.values()].find((u) => u.email === body.email);
      if (user) this.resets.set(`token-${user.id}`, user.id);
      return Response.json({});
    }
    if (path === "/admin/users" && method === "POST") {
      if ([...this.users.values()].some((u) => u.email === body.email)) return no(422, "email_exists");
      return Response.json(show(await this.add(body.email as string, body.password as string)));
    }
    const id = /^\/admin\/users\/([\w-]+)$/.exec(path)?.[1];
    if (id) {
      const user = this.users.get(id);
      if (!user) return no(404, "user_not_found");
      if (method === "PUT") user.password = body.password as string;
      if (method === "DELETE") {
        this.users.delete(id);
        await this.pg.query("delete from auth.users where id = $1", [id]);
      }
      return Response.json(show(user));
    }
    const once = (from: Map<string, string>, k: unknown) => { const v = from.get(String(k)); from.delete(String(k)); return v && this.users.get(v); };
    let user: FakeUser | undefined | "";
    if (path === "/verify") user = once(this.resets, body.token_hash);
    else if (url.search === "?grant_type=pkce") user = body.code_verifier ? once(this.codes, body.auth_code) : undefined;
    else if (url.search === "?grant_type=password") user = [...this.users.values()].find((u) => u.email === body.email && u.password && u.password === body.password);
    return user ? Response.json({ access_token: "never-sent-to-browsers", user: show(user) }) : no(400, "invalid_credentials");
  };
}
