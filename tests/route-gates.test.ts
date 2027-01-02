import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

let jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    get: (k: string) => (jar.has(k) ? { value: jar.get(k)! } : undefined),
    set: (k: string, v: string, o: { maxAge: number }) => void (o.maxAge > 0 ? jar.set(k, v) : jar.delete(k)),
  }),
}));

import { POST as signup } from "@/app/api/auth/signup/route";
import { DEMO_ACCESS_COOKIE, FILM_ACCESS_COOKIE } from "@/lib/server/gates";
import { SESSION_COOKIE } from "@/lib/server/supabase";
import { proxy } from "@/proxy";
import { AGREED } from "./agreed";
import { FakeSupabase, SUPABASE } from "./fakeSupabase";

const PASSWORD = "long enough";
const DEMO_KEY = "team-demo-key";
const FILM_KEY = "team-film-key";
const APP_ROUTES = ["/today", "/meals", "/groceries", "/progress", "/settings", "/account", "/app", "/success", "/onboarding/finish"];

const locationOf = (res: Response) => res.headers.get("location");
const cookieHeader = () => [...jar].map(([k, v]) => `${k}=${v}`).join("; ");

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
    NEXT_PUBLIC_PAYWALL_ENABLED: "false",
    DEMO_ACCESS_KEY: DEMO_KEY,
    FILM_ACCESS_KEY: FILM_KEY,
  })) vi.stubEnv(k, v);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("signed-out app routes", () => {
  it("sends each app route to /signin and keeps the return path", async () => {
    for (const path of APP_ROUTES) {
      const res = await proxy(new NextRequest(`https://real.example${path}`));
      expect(res.status, path).toBeGreaterThanOrEqual(300);
      expect(locationOf(res), path).toBe(`https://real.example/signin?next=${encodeURIComponent(path)}`);
    }
  });

  it("serves public meal photos signed out but still gates /meals pages", async () => {
    for (const path of ["/meals/m38.webp", "/meals/m19.webp", "/meals/M68.WEBP"]) {
      const res = await proxy(new NextRequest(`https://real.example${path}`));
      expect(locationOf(res), path).toBeNull();
    }
    for (const path of ["/meals", "/meals/m38"]) {
      const res = await proxy(new NextRequest(`https://real.example${path}`));
      expect(locationOf(res), path).toBe(`https://real.example/signin?next=${encodeURIComponent(path)}`);
    }
  });

  it("lets a real Supabase session open /today", async () => {
    const joined = await signup(new Request("http://site.test/api/auth/signup", {
      method: "POST",
      body: JSON.stringify({ ...AGREED, email: "gate@example.com", password: PASSWORD }),
      headers: { host: "site.test" },
    }));
    expect(joined.status).toBe(200);
    const res = await proxy(new NextRequest("https://real.example/today", { headers: { cookie: cookieHeader() } }));
    expect(locationOf(res)).toBeNull();
    // Nothing in the browser talks to Supabase or any other server.
    expect(res.headers.get("content-security-policy")).toContain("connect-src 'self';");
    expect(res.headers.get("content-security-policy")).toContain("base-uri 'self'");
    expect(res.headers.get("content-security-policy")).not.toContain("base-uri 'none'");
    expect(jar.get(SESSION_COOKIE) || cookieHeader()).toBeTruthy();
  });
});

describe("/demo access key", () => {
  it("sends /demo without a key to /", async () => {
    const res = await proxy(new NextRequest("https://real.example/demo"));
    expect(locationOf(res)).toBe("https://real.example/");
  });

  it("sends /demo to / when DEMO_ACCESS_KEY is unset", async () => {
    vi.stubEnv("DEMO_ACCESS_KEY", "");
    const res = await proxy(new NextRequest(`https://real.example/demo?key=${DEMO_KEY}`));
    expect(locationOf(res)).toBe("https://real.example/");
  });

  it("allows /demo when the query key matches, then keeps the cookie for later visits", async () => {
    const first = await proxy(new NextRequest(`https://real.example/demo?key=${DEMO_KEY}`));
    expect(locationOf(first)).toBe("https://real.example/demo");
    const set = first.cookies.get(DEMO_ACCESS_COOKIE);
    expect(set?.value).toBe(DEMO_KEY);
    expect(set).toMatchObject({ httpOnly: true, path: "/" });

    const next = await proxy(new NextRequest("https://real.example/demo", { headers: { cookie: `${DEMO_ACCESS_COOKIE}=${DEMO_KEY}` } }));
    expect(locationOf(next)).toBeNull();
    expect(next.headers.get("x-robots-tag")).toContain("noindex");

    const today = await proxy(new NextRequest("https://real.example/today", { headers: { cookie: `${DEMO_ACCESS_COOKIE}=${DEMO_KEY}` } }));
    expect(locationOf(today)).toBeNull();
  });

  it("rejects a wrong demo key", async () => {
    const res = await proxy(new NextRequest("https://real.example/demo?key=wrong"));
    expect(locationOf(res)).toBe("https://real.example/");
  });
});

describe("/film access key", () => {
  it("sends /film and /?film=1 to / without a key", async () => {
    expect(locationOf(await proxy(new NextRequest("https://real.example/film")))).toBe("https://real.example/");
    expect(locationOf(await proxy(new NextRequest("https://real.example/?film=1")))).toBe("https://real.example/");
  });

  it("sends film entry to / when FILM_ACCESS_KEY is unset", async () => {
    vi.stubEnv("FILM_ACCESS_KEY", "");
    expect(locationOf(await proxy(new NextRequest(`https://real.example/film?k=${FILM_KEY}`)))).toBe("https://real.example/");
    expect(locationOf(await proxy(new NextRequest(`https://real.example/?film=1&k=${FILM_KEY}`)))).toBe("https://real.example/");
  });

  it("allows /film and /?film=1 when k matches, then keeps filming with the cookie", async () => {
    const film = await proxy(new NextRequest(`https://real.example/film?k=${FILM_KEY}`));
    expect(locationOf(film)).toBe("https://real.example/film");
    expect(film.cookies.get(FILM_ACCESS_COOKIE)?.value).toBe(FILM_KEY);
    expect(film.cookies.get(FILM_ACCESS_COOKIE)).toMatchObject({ httpOnly: true });

    const query = await proxy(new NextRequest(`https://real.example/?film=1&k=${FILM_KEY}`));
    expect(locationOf(query)).toBe("https://real.example/?film=1");

    const cookie = `${FILM_ACCESS_COOKIE}=${FILM_KEY}`;
    expect(locationOf(await proxy(new NextRequest("https://real.example/film", { headers: { cookie } })))).toBeNull();
    expect(locationOf(await proxy(new NextRequest("https://real.example/?film=1", { headers: { cookie } })))).toBeNull();
    const today = await proxy(new NextRequest("https://real.example/today?film=1", { headers: { cookie } }));
    expect(locationOf(today)).toBeNull();
    expect(today.headers.get("x-robots-tag")).toContain("noindex");
  });

  it("rejects a wrong film key", async () => {
    expect(locationOf(await proxy(new NextRequest("https://real.example/film?k=wrong")))).toBe("https://real.example/");
    expect(locationOf(await proxy(new NextRequest("https://real.example/?film=1&k=wrong")))).toBe("https://real.example/");
  });
});
