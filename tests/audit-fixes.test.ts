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
import { GET as demo } from "@/app/api/demo/route";
import { POST as subscribe } from "@/app/api/push/subscribe/route";
import { fetchAccess, fetchPlan } from "@/lib/api";
import { calcTargets } from "@/lib/calc";
import { STORAGE_KEY } from "@/lib/config";
import { clearPersonalKeys } from "@/lib/deviceOwner";
import { targetsAfter } from "@/lib/logic/planSettings";
import { mustResend } from "@/lib/logic/pushSchedule";
import { isPushService } from "@/lib/server/webpush";
import { emptyState } from "@/lib/state";
import { localStorageAdapter, UNREADABLE_KEY } from "@/lib/storage/localStorageAdapter";
import { fromEntries, toEntries } from "@/lib/sync";
import { proxy } from "@/proxy";
import { AGREED } from "./agreed";
import { FakeSupabase, SUPABASE } from "./fakeSupabase";
import { person } from "./foodState";

let supabase: FakeSupabase;
const post = (path: string, body: unknown) => new Request(`http://site.test${path}`, { method: "POST", body: JSON.stringify(body), headers: { host: "site.test" } });
const join = async (email = "a@example.com") => (await signup(post("/api/auth/signup", { ...AGREED, email, password: "long enough" }))).status;
const accounts = async () => (await supabase.pg.query("select id from auth.users")).rows.length;

beforeAll(async () => {
  supabase = await FakeSupabase.start();
});
beforeEach(async () => {
  jar = new Map();
  await supabase.clear();
  vi.stubGlobal("fetch", vi.fn((url: string, init: RequestInit) => supabase.fetch(url, init)));
  for (const [k, v] of Object.entries({
    SUPABASE_URL: SUPABASE, SUPABASE_SECRET_KEY: "sb_secret_x", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x",
    SITE_URL: "https://real.example", NEXT_PUBLIC_PAYWALL_ENABLED: "false",
  })) vi.stubEnv(k, v);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("a sign-in that hiccups right after signing up", () => {
  it("is tried again, and the person is in", async () => {
    let failures = 1;
    supabase.before = (_, path) => { if (path.endsWith("/token") && failures-- > 0) throw new TypeError("connection lost"); };
    expect(await join()).toBe(200);
  });

  it("leaves no half-made account that says the email is taken", async () => {
    supabase.before = (_, path) => { if (path.endsWith("/token")) throw new TypeError("connection lost"); };
    expect(await join()).toBe(502);
    expect(await accounts()).toBe(0);
    supabase.before = null;
    expect(await join()).toBe(200);
  });
});

describe("opening the app while Supabase is down", () => {
  const visit = (path: string, method = "GET") =>
    proxy(new NextRequest(`https://real.example${path}`, { method, headers: { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") } }));
  const goesToSignIn = async (path: string, method?: string) => !!(await visit(path, method)).headers.get("location")?.includes("/signin");

  it("opens the pages for somebody who was signed in, and for nobody else", async () => {
    expect(await join()).toBe(200);
    expect(await goesToSignIn("/today")).toBe(false);
    const down = (_: string, path: string) => { if (path.includes("/auth/v1/")) throw new TypeError("connection refused"); };
    supabase.before = down;
    expect(await goesToSignIn("/today")).toBe(false);
    expect(await goesToSignIn("/meals", "POST")).toBe(true);
    jar = new Map();
    expect(await goesToSignIn("/today")).toBe(true);
  }, 30_000);

  it("still asks for a sign-in when Supabase says it is not valid", async () => {
    expect(await join()).toBe(200);
    await supabase.pg.exec("delete from auth.users");
    supabase.users.clear();
    supabase.renewals.clear();
    expect(await goesToSignIn("/today")).toBe(true);
  });
});

describe("the targets after a change in Settings", () => {
  const state = person();
  const before = state.profile!;
  const adapted = { ...state.targets!, calorieTarget: state.targets!.calorieTarget - 100, proteinFloorG: state.targets!.proteinFloorG + 7 };

  it("keep what a check-in set, when the formula's answer is the same", () => {
    const after = { ...before, quickMeals: true, mealsPerDay: before.mealsPerDay === 3 ? 2 as const : 3 as const, dailyStepTarget: 9_000 };
    expect(targetsAfter(before, after, adapted, calcTargets(after))).toEqual({ ...adapted, stepTarget: calcTargets(after).stepTarget });
  });

  it("follow the formula when the change moves it", () => {
    const after = { ...before, startWeightKg: before.startWeightKg - 8 };
    const made = calcTargets(after);
    expect(made.calorieTarget).not.toBe(calcTargets(before).calorieTarget);
    expect(targetsAfter(before, after, adapted, made)).toEqual(made);
    expect(targetsAfter(before, before, null, made)).toEqual(made);
  });
});

describe("push services", () => {
  it("are the ones browsers use, and nothing else", () => {
    for (const ok of ["https://fcm.googleapis.com/fcm/send/x", "https://android.googleapis.com/gcm/send/x", "https://web.push.apple.com/x", "https://api.push.apple.com/x", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://db5p.notify.windows.com/w/?token=x", "https://wns2-bn1p.notify.windows.com/w/?token=x"]) expect(isPushService(ok), ok).toBe(true);
    for (const bad of ["http://fcm.googleapis.com/x", "https://evil.example/x", "https://fcm.googleapis.com.evil.example/x", "https://notgoogleapis.com/x", "https://localhost/x", "https://169.254.169.254/x", "https://fcm.googleapis.com:8443/x", "https://a@fcm.googleapis.com/x", "https://a:b@fcm.googleapis.com/x", "https://www.google.com/x", "https://googleapis.com/x", "https://accounts.google.com/x", "https://mozilla.com/x", "https://windows.com/x", "https://notify.windows.com.evil.example/x", "https://push.apple.com.evil.example/x", "nonsense"]) expect(isPushService(bad), bad).toBe(false);
  });

  it("are the only addresses the account keeps for a device", async () => {
    expect(await join()).toBe(200);
    const device = (endpoint: string) => subscribe(post("/api/push/subscribe", { endpoint, keys: { p256dh: "k", auth: "a" } }));
    expect((await device("https://evil.example/hook")).status).toBe(400);
    expect((await device("https://www.google.com/hook")).status).toBe(400);
    expect((await device("https://web.push.apple.com/abc")).status).toBe(200);
    expect((await supabase.pg.query("select endpoint from public.push_subscriptions")).rows).toEqual([{ endpoint: "https://web.push.apple.com/abc" }]);
  });
});

describe("reminder choices the account did not take", () => {
  it("are sent again, but never for somebody who chose nothing", () => {
    expect(mustResend({ saved: false, moved: true, waiting: [], held: [] })).toBe(false);
    expect(mustResend({ saved: false, moved: false, waiting: ["enabled"], held: [] })).toBe(true);
    expect(mustResend({ saved: true, moved: true, waiting: [], held: [] })).toBe(true);
    expect(mustResend({ saved: true, moved: false, waiting: ["tonight"], held: ["tonight"] })).toBe(false);
  });
});

describe("a saved plan that can't be read", () => {
  it("is set aside, not destroyed, and leaves with the person", () => {
    const items = new Map([[STORAGE_KEY, "{broken"]]);
    const localStorage = {
      getItem: (k: string) => items.get(k) ?? null, setItem: (k: string, v: string) => void items.set(k, v), removeItem: (k: string) => void items.delete(k),
      key: (i: number) => [...items.keys()][i] ?? null, get length() { return items.size; },
    };
    vi.stubGlobal("window", { localStorage });
    expect(localStorageAdapter.load()).toBeNull();
    expect(items.get(UNREADABLE_KEY)).toBe("{broken");
    expect(items.has(STORAGE_KEY)).toBe(false);
    clearPersonalKeys();
    expect(items.has(UNREADABLE_KEY)).toBe(false);
  });
});

describe("answers that are not what was asked for", () => {
  it("count as no answer", async () => {
    vi.stubGlobal("fetch", async () => Response.json({}));
    expect(await fetchAccess()).toBeNull();
    expect(await fetchPlan(person().profile!, [])).toBe("offline");
    vi.stubGlobal("fetch", async () => Response.json(null));
    expect(await fetchAccess()).toBeNull();
    expect(await fetchPlan(person().profile!, [])).toBe("offline");
  });

  it("never stop the app from starting: an account with meals but no answers has no plan", () => {
    const entries = toEntries(person());
    const core = entries.core as Record<string, unknown>;
    const state = fromEntries({ ...entries, core: { ...core, profile: null } }, emptyState());
    expect(state.plan).toEqual([]);
    expect(state.profile).toBeNull();
  });
});

describe("the sample user", () => {
  it("is not handed out without end to one address", async () => {
    vi.stubEnv("CLIENT_IP_HEADER", "x-real-ip");
    const ask = () => demo(new Request("http://site.test/api/demo", { headers: { "x-real-ip": "203.0.113.9" } }));
    for (let i = 0; i < 60; i++) expect((await ask()).status).toBe(400); // no date
    expect((await ask()).status).toBe(429);
  });
});
