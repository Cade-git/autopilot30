import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

let jar = new Map<string, string>();
const cookieSets: { name: string; value: string; options: Record<string, unknown> }[] = [];
vi.mock("next/headers", () => ({
  cookies: async () => ({
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    get: (k: string) => (jar.has(k) ? { value: jar.get(k)! } : undefined),
    set: (k: string, v: string, o: { maxAge: number } & Record<string, unknown>) => {
      cookieSets.push({ name: k, value: v, options: o });
      void (o.maxAge > 0 ? jar.set(k, v) : jar.delete(k));
    },
  }),
}));

import { GET as callback } from "@/app/api/auth/callback/route";
import { GET as google } from "@/app/api/auth/google/route";
import { POST as signup } from "@/app/api/auth/signup/route";
import {
  ATTR_COOKIE,
  ATTR_COOKIE_MAX_AGE,
  ATTR_COOKIE_OPTIONS,
  applySignupAttribution,
  clearAttributionCookie,
  decodeAttributionCookie,
  encodeAttributionCookie,
  isRecentlyCreated,
  readAttributionCookie,
  sanitizeAttribution,
  sanitizeAttributionValue,
  setAttributionCookie,
  type AttrCookieJar,
} from "@/lib/server/attribution";
import { FakeSupabase, SUPABASE } from "./fakeSupabase";

const PASSWORD = "long enough";
const post = (path: string, body: unknown = {}) =>
  new Request(`http://site.test${path}`, {
    method: "POST",
    body: JSON.stringify(body),
    headers: { host: "site.test", "Content-Type": "application/json" },
  });
const get = (path: string) => new Request(`http://site.test${path}`);

function memoryJar(initial: Record<string, string> = {}): AttrCookieJar & { data: Map<string, string>; last?: { name: string; value: string; options: Record<string, unknown> } } {
  const data = new Map(Object.entries(initial));
  const jarLike: AttrCookieJar & { data: Map<string, string>; last?: { name: string; value: string; options: Record<string, unknown> } } = {
    data,
    get: (name) => (data.has(name) ? { value: data.get(name)! } : undefined),
    set: (name, value, options) => {
      jarLike.last = { name, value, options };
      if (options.maxAge > 0) data.set(name, value);
      else data.delete(name);
    },
  };
  return jarLike;
}

describe("attribution sanitize", () => {
  it("keeps the RefCapture allowlist and drops junk", () => {
    expect(sanitizeAttributionValue("test123")).toBe("test123");
    expect(sanitizeAttributionValue(" friend_01 ")).toBe("friend_01");
    expect(sanitizeAttributionValue("tiktok")).toBe("tiktok");
    expect(sanitizeAttributionValue("a".repeat(64))).toBe("a".repeat(64));
    expect(sanitizeAttributionValue("a".repeat(65))).toBeNull();
    expect(sanitizeAttributionValue("bad code")).toBeNull();
    expect(sanitizeAttributionValue("<script>")).toBeNull();
    expect(sanitizeAttributionValue("")).toBeNull();
    expect(sanitizeAttributionValue(null)).toBeNull();
    expect(sanitizeAttribution({ ref: "test123", utm_source: "tiktok" })).toEqual({ ref: "test123", utm_source: "tiktok" });
    expect(sanitizeAttribution({ ref: "bad code", utm_source: "<x>" })).toEqual({ ref: null, utm_source: null });
  });
});

describe("attribution cookie set/read/clear", () => {
  it("sets a 30-minute HttpOnly Secure SameSite=Lax __Host- cookie and reads it back", () => {
    const cookies = memoryJar();
    setAttributionCookie(cookies, { ref: "test123", utm_source: "tiktok" });
    expect(ATTR_COOKIE.startsWith("__Host-")).toBe(true);
    expect(ATTR_COOKIE_MAX_AGE).toBe(30 * 60);
    expect(ATTR_COOKIE_OPTIONS).toMatchObject({ httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 1800 });
    expect(cookies.last).toMatchObject({
      name: ATTR_COOKIE,
      options: { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 1800 },
    });
    expect(readAttributionCookie(cookies)).toEqual({ ref: "test123", utm_source: "tiktok" });
    expect(decodeAttributionCookie(encodeAttributionCookie({ ref: "test123", utm_source: "tiktok" }))).toEqual({
      ref: "test123",
      utm_source: "tiktok",
    });
  });

  it("ignores junk on write and read, and clear removes the cookie", () => {
    const cookies = memoryJar();
    setAttributionCookie(cookies, { ref: "bad code", utm_source: "<x>" });
    expect(cookies.data.has(ATTR_COOKIE)).toBe(false);
    cookies.data.set(ATTR_COOKIE, "ref=bad code&utm_source=<x>");
    expect(readAttributionCookie(cookies)).toEqual({ ref: null, utm_source: null });
    setAttributionCookie(cookies, { ref: "test123", utm_source: "tiktok" });
    clearAttributionCookie(cookies);
    expect(cookies.data.has(ATTR_COOKIE)).toBe(false);
    expect(cookies.last).toMatchObject({ name: ATTR_COOKIE, value: "", options: { maxAge: 0 } });
  });
});

describe("first-touch attribution write", () => {
  let supabase: FakeSupabase;

  beforeAll(async () => {
    supabase = await FakeSupabase.start();
  });
  beforeEach(async () => {
    jar = new Map();
    cookieSets.length = 0;
    await supabase.clear();
    vi.stubGlobal("fetch", vi.fn((url: string, init: RequestInit) => supabase.fetch(url, init)));
    for (const [k, v] of Object.entries({
      SUPABASE_URL: SUPABASE,
      SUPABASE_SECRET_KEY: "sb_secret_x",
      SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x",
      SITE_URL: "https://real.example",
    })) vi.stubEnv(k, v);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("does not overwrite an existing ref", async () => {
    const code = await supabase.google("kept@example.com");
    const user = [...supabase.users.values()][0];
    user.user_metadata = { ref: "original", utm_source: "newsletter" };
    await applySignupAttribution(user.id, { ref: "hijack", utm_source: "tiktok" });
    expect(user.user_metadata).toEqual({ ref: "original", utm_source: "newsletter" });
    expect(code).toBeTruthy();
  });

  it("writes ref and utm_source only for a recently created account with no ref", async () => {
    await supabase.google("fresh@example.com");
    const user = [...supabase.users.values()][0];
    await applySignupAttribution(user.id, { ref: "test123", utm_source: "tiktok" });
    expect(user.user_metadata).toEqual({ ref: "test123", utm_source: "tiktok" });

    user.created_at = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    user.user_metadata = {};
    await applySignupAttribution(user.id, { ref: "later", utm_source: "ads" });
    expect(user.user_metadata).toEqual({});
    expect(isRecentlyCreated(new Date().toISOString())).toBe(true);
    expect(isRecentlyCreated(new Date(Date.now() - 60 * 60 * 1000).toISOString())).toBe(false);
  });
});

describe("Google OAuth attribution round trip", () => {
  let supabase: FakeSupabase;

  beforeAll(async () => {
    supabase = await FakeSupabase.start();
  });
  beforeEach(async () => {
    jar = new Map();
    cookieSets.length = 0;
    await supabase.clear();
    vi.stubGlobal("fetch", vi.fn((url: string, init: RequestInit) => supabase.fetch(url, init)));
    for (const [k, v] of Object.entries({
      SUPABASE_URL: SUPABASE,
      SUPABASE_SECRET_KEY: "sb_secret_x",
      SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x",
      SITE_URL: "https://real.example",
    })) vi.stubEnv(k, v);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  const start = (query = "") => google(get(`/api/auth/google${query}`));
  const finish = async (code: string) => (await callback(get(`/api/auth/callback?code=${code}`))).headers.get("location");

  it("stores sanitized ref and utm_source from the Google start URL and writes them on first sign-in", async () => {
    await start("?consent=1&ref=test123&utm_source=tiktok");
    expect(jar.get(ATTR_COOKIE)).toBe("ref=test123&utm_source=tiktok");
    const set = cookieSets.find((c) => c.name === ATTR_COOKIE && Number(c.options.maxAge) > 0);
    expect(set?.options).toMatchObject({ httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 1800 });
    expect(await finish(await supabase.google("new@example.com"))).toBe("/login");
    const user = [...supabase.users.values()][0];
    expect(user.user_metadata).toEqual({ ref: "test123", utm_source: "tiktok" });
    expect(jar.has(ATTR_COOKIE)).toBe(false);
  });

  it("ignores junk query values and still clears the cookie after callback", async () => {
    await start("?ref=bad code&utm_source=<x>");
    expect(jar.has(ATTR_COOKIE)).toBe(false);
    jar.set(ATTR_COOKIE, "ref=bad code&utm_source=<x>");
    expect(await finish(await supabase.google("junk@example.com"))).toBe("/login");
    expect([...supabase.users.values()][0].user_metadata).toEqual({});
    expect(jar.has(ATTR_COOKIE)).toBe(false);
  });

  it("does not overwrite an existing ref on Google callback", async () => {
    await start("?ref=hijack&utm_source=tiktok");
    const code = await supabase.google("owned@example.com");
    [...supabase.users.values()][0].user_metadata = { ref: "original" };
    expect(await finish(code)).toBe("/login");
    expect([...supabase.users.values()][0].user_metadata.ref).toBe("original");
    expect(jar.has(ATTR_COOKIE)).toBe(false);
  });

  it("still finishes Google sign-in when the attribution write fails", async () => {
    await start("?ref=test123&utm_source=tiktok");
    const real = supabase.fetch;
    supabase.fetch = async (input, init) => {
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
      if (body.user_metadata) throw new TypeError("attribution write failed");
      return real(input, init);
    };
    expect(await finish(await supabase.google("failwrite@example.com"))).toBe("/login");
    expect(jar.has(ATTR_COOKIE)).toBe(false);
    supabase.fetch = real;
  });
});

describe("email sign-up attribution", () => {
  let supabase: FakeSupabase;

  beforeAll(async () => {
    supabase = await FakeSupabase.start();
  });
  beforeEach(async () => {
    jar = new Map();
    await supabase.clear();
    vi.stubGlobal("fetch", vi.fn((url: string, init: RequestInit) => supabase.fetch(url, init)));
    for (const [k, v] of Object.entries({
      SUPABASE_URL: SUPABASE,
      SUPABASE_SECRET_KEY: "sb_secret_x",
      SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x",
      SITE_URL: "https://real.example",
    })) vi.stubEnv(k, v);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("saves sanitized ref and utm_source on the new account", async () => {
    expect((await signup(post("/api/auth/signup", { email: "mail@example.com", password: PASSWORD, ref: "test123", utm_source: "tiktok" }))).status).toBe(200);
    const created = supabase.sent.find((x) => x.path.endsWith("/admin/users") && x.method === "POST");
    expect(created?.body.user_metadata).toEqual({ ref: "test123", utm_source: "tiktok" });
    expect([...supabase.users.values()][0].user_metadata).toEqual({ ref: "test123", utm_source: "tiktok" });
  });

  it("drops junk ref and utm_source on email sign-up", async () => {
    expect((await signup(post("/api/auth/signup", { email: "junk@example.com", password: PASSWORD, ref: "bad code", utm_source: "<x>" }))).status).toBe(200);
    const created = supabase.sent.find((x) => x.path.endsWith("/admin/users") && x.method === "POST");
    expect(created?.body.user_metadata).toBeUndefined();
  });
});
