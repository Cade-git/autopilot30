import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

let jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    get: (k: string) => (jar.has(k) ? { value: jar.get(k)! } : undefined),
    set: (k: string, v: string, o: { maxAge: number }) => void (o.maxAge > 0 ? jar.set(k, v) : jar.delete(k)),
  }),
}));

import { GET as access } from "@/app/api/access/route";
import { POST as signup } from "@/app/api/auth/signup/route";
import { POST as sync } from "@/app/api/sync/route";
import { forgetConsent } from "@/lib/server/consent";
import { AGREED } from "./agreed";
import { FakeSupabase, SUPABASE } from "./fakeSupabase";

const post = (path: string, body: unknown) =>
  new Request(`http://site.test${path}`, { method: "POST", body: JSON.stringify(body), headers: { host: "site.test", "Content-Type": "application/json" } });
const who = async () => (await (await access(new Request("http://site.test/api/access"))).json()) as { user: string | null; email: string | null };

describe("waiting on the database", () => {
  let supabase: FakeSupabase;
  beforeAll(async () => void (supabase = await FakeSupabase.start()));
  beforeEach(async () => {
    jar = new Map();
    await supabase.clear();
    vi.stubGlobal("fetch", vi.fn((url: string, init: RequestInit) => supabase.fetch(url, init)));
    for (const [k, v] of Object.entries({ SUPABASE_URL: SUPABASE, SUPABASE_SECRET_KEY: "sb_secret_x", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x", SITE_URL: "https://real.example", NEXT_PUBLIC_PAYWALL_ENABLED: "false" })) vi.stubEnv(k, v);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  const join = async (email: string) => {
    jar = new Map();
    expect((await signup(post("/api/auth/signup", { ...AGREED, email, password: "long enough" }))).status).toBe(200);
    return { jar: new Map(jar), user: (await who()).user! };
  };

  /** Holds every request back until no new one has come for a moment, then lets them all go. Gives how many rounds that took. */
  async function rounds(work: () => Promise<unknown>): Promise<string[][]> {
    const seen: string[][] = [];
    let waiting: { path: string; go: () => void }[] = [];
    let timer: ReturnType<typeof setTimeout> | undefined;
    supabase.before = (_method, path) => new Promise<void>((go) => {
      waiting.push({ path, go });
      clearTimeout(timer);
      timer = setTimeout(() => {
        const round = waiting;
        waiting = [];
        seen.push(round.map((r) => r.path));
        for (const r of round) r.go();
      }, 40);
    });
    await work();
    supabase.before = null;
    return seen;
  }

  it("opens the app in one round of questions, not one after another", async () => {
    const { user } = await join("one@example.com");
    forgetConsent(user);
    const seen = await rounds(who);
    expect(seen, JSON.stringify(seen)).toHaveLength(1);
    expect(seen[0]).toEqual(expect.arrayContaining(["/auth/v1/user", "/rest/v1/rpc/get_subscription", "/rest/v1/consent_events"]));
  });

  it("syncs in three: who is it, may they, the data", async () => {
    const { user } = await join("two@example.com");
    forgetConsent(user);
    const seen = await rounds(async () => expect((await sync(post("/api/sync", { user, since: 0, changes: {}, v: 2 }))).status).toBe(200));
    expect(seen.length, JSON.stringify(seen)).toBeLessThanOrEqual(3);
  });

  it("never uses what was read for a sign-in that Supabase says belongs to somebody else", async () => {
    const a = await join("a@example.com");
    const b = await join("b@example.com");
    // Supabase answers "this is B" for a sign-in that claims to be A, as with a changed token.
    jar = new Map(a.jar);
    const real = (await (await fetchUser(b.jar)).json()) as object;
    vi.stubGlobal("fetch", vi.fn((url: string, init: RequestInit) => (String(url).endsWith("/auth/v1/user") ? Promise.resolve(Response.json(real)) : supabase.fetch(url, init))));
    expect(await who()).toMatchObject({ user: b.user, email: "b@example.com" });
  });

  it("gives nothing when Supabase refuses the sign-in, whatever it claims", async () => {
    await join("gone@example.com");
    vi.stubGlobal("fetch", vi.fn((url: string, init: RequestInit) => (String(url).endsWith("/auth/v1/user") ? Promise.resolve(Response.json({ code: "bad_jwt", msg: "no" }, { status: 403 })) : supabase.fetch(url, init))));
    expect(await who()).toMatchObject({ user: null, email: null });
  });

  it("says try again, not signed out, when renewing an old sign-in is refused for now", async () => {
    await join("slow@example.com");
    for (const [name, value] of jar) {
      if (!value.startsWith("base64-")) continue;
      const session = JSON.parse(Buffer.from(value.slice(7), "base64url").toString()) as Record<string, unknown>;
      jar.set(name, `base64-${Buffer.from(JSON.stringify({ ...session, expires_at: 1 })).toString("base64url")}`);
    }
    for (const [status, answer] of [[429, 503], [503, 503], [400, 200]] as const) {
      const before = new Map(jar);
      vi.stubGlobal("fetch", vi.fn((url: string, init: RequestInit) => (String(url).includes("/auth/v1/token") ? Promise.resolve(Response.json({ code: "x", msg: "no" }, { status })) : supabase.fetch(url, init))));
      const res = await access(new Request("http://site.test/api/access"));
      expect(res.status, String(status)).toBe(answer);
      if (answer === 200) expect(((await res.json()) as { user: unknown }).user).toBeNull();
      jar = before;
    }
  }, 40_000);

  async function fetchUser(from: Map<string, string>): Promise<Response> {
    let kept: Response | null = null;
    const mine = jar;
    jar = new Map(from);
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      const answer = await supabase.fetch(url, init);
      if (String(url).endsWith("/auth/v1/user")) kept = answer.clone();
      return answer;
    }));
    await who();
    jar = mine;
    return kept!;
  }
});
