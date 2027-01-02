import { readFileSync } from "node:fs";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

let jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-ip": "203.0.113.1" }),
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    set: (name: string, value: string, options?: { maxAge?: number }) => { if (options?.maxAge === 0) jar.delete(name); else jar.set(name, value); },
    delete: (name: string) => jar.delete(name),
  }),
}));

// Legal's words aren't in yet, which keeps invitations closed. These stand in for them.
const notice = vi.hoisted(() => ({ cookText: "Cook text.", cookCheckbox: "Cook box.", joinText: "Join text.", joinCheckbox: "Join box.", existingUsers: "" }));
vi.mock("@/lib/householdNotice", async (original) => {
  const real = await original<typeof import("@/lib/householdNotice")>();
  Object.assign(real.HOUSEHOLD_NOTICE, notice);
  return real;
});

import { GET as access } from "@/app/api/access/route";
import { POST as signup } from "@/app/api/auth/signup/route";
import { GET as household, POST as change } from "@/app/api/household/route";
import { POST as sync } from "@/app/api/sync/route";
import { todayKey } from "@/lib/dates";
import { newPerson } from "@/lib/household";
import { HOUSEHOLD_NOTICE, HOUSEHOLD_NOTICE_VERSION } from "@/lib/householdNotice";
import { forgetConsent } from "@/lib/server/consent";
import { PRIVACY_VERSION, TERMS_VERSION } from "@/lib/legalVersions";
import type { HouseholdView } from "@/lib/householdView";
import { forgetLibrary } from "@/lib/server/library";
import { SESSION_COOKIE } from "@/lib/server/supabase";
import { toEntries } from "@/lib/sync";
import type { AppState } from "@/lib/types";
import { AGREED } from "./agreed";
import { FakeSupabase, SUPABASE } from "./fakeSupabase";
import { person } from "./foodState";

const HEAD = { host: "site.test", "x-ip": "203.0.113.1" };
const post = (path: string, body: unknown = {}) => new Request(`http://site.test${path}`, { method: "POST", body: JSON.stringify(body), headers: HEAD });
let supabase: FakeSupabase;
let n = 0;
interface Somebody { user: string; token: string; jar: Map<string, string> }
async function join(): Promise<Somebody> {
  jar = new Map();
  expect((await signup(post("/x", { ...AGREED, email: `home${++n}@example.com`, password: "long enough" }))).status).toBe(200);
  const { user } = (await (await access(new Request("http://site.test/api/access", { headers: HEAD }))).json()) as { user: string };
  const text = [...jar].filter(([k]) => k === SESSION_COOKIE || /\.\d+$/.test(k)).sort().map(([, v]) => v).join("").replace("base64-", "");
  return { user, jar, token: (JSON.parse(Buffer.from(text, "base64url").toString()) as { access_token: string }).access_token };
}
const act = async (who: Somebody | null, action: string, more: Record<string, unknown> = {}) => {
  jar = who?.jar ?? new Map();
  const res = await change(post("/api/household", { action, ...(who ? { user: who.user } : {}), ...(action === "invite" || action === "join" ? { agreed: true, notice: HOUSEHOLD_NOTICE_VERSION, age: 40 } : {}), ...more }));
  return { status: res.status, body: (await res.json()) as { error?: string; token?: string; name?: string } };
};
const view = async (who: Somebody) => {
  jar = who.jar;
  const res = await household(new Request(`http://site.test/api/household?today=${todayKey()}`, { headers: HEAD }));
  expect(res.status).toBe(200);
  return (await res.json()) as HouseholdView & { user: string };
};
const today = () => todayKey();
/** The fixture's plan, moved so that today is its first day. */
const planned = (s: AppState): AppState => {
  const from = Date.parse(s.plan[0].date);
  const move = (date: string) => new Date(Date.parse(today()) + Date.parse(date) - from).toISOString().slice(0, 10);
  return { ...s, plan: s.plan.map((d) => ({ ...d, date: move(d.date) })), profile: { ...s.profile!, startDate: today() }, cycleStartDate: today() };
};
const save = async (who: Somebody, s: AppState) => {
  jar = who.jar;
  const res = await sync(post("/api/sync", { v: 2, user: who.user, since: 0, changes: toEntries(s) }));
  expect(res.status).toBe(200);
  expect(((await res.json()) as { held?: string[] }).held).toBeUndefined();
};
const SAM = newPerson("sam");
const cookState = () => planned({ ...person(), household: { people: [SAM], me: "Dana", invited: true } });
const samState = () => planned({ ...person({ startLb: 150, goalLb: 130, dislikes: ["mushrooms"] }), planId: "q" });
/** A cook with a plan, and somebody who joined them. */
async function pair() {
  const cook = await join();
  await save(cook, cookState());
  const { body } = await act(cook, "invite", { person: "sam" });
  const sam = await join();
  expect((await act(sam, "join", { token: body.token, name: "Sam" })).status).toBe(200);
  return { cook, sam };
}

beforeAll(async () => { supabase = await FakeSupabase.start(); });
beforeEach(async () => {
  await supabase.clear();
  forgetLibrary();
  vi.stubGlobal("fetch", vi.fn((url: string, init?: RequestInit) => supabase.fetch(url, init)));
  for (const [k, v] of Object.entries({
    SUPABASE_URL: SUPABASE, SUPABASE_SECRET_KEY: "sb_secret_x", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x",
    SITE_URL: "https://real.example", CLIENT_IP_HEADER: "x-ip", NEXT_PUBLIC_PAYWALL_ENABLED: "false",
  })) vi.stubEnv(k, v);
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("invitations", () => {
  it("say who sent them, work once, and stop working when taken back", async () => {
    const cook = await join();
    await save(cook, cookState());
    const { status, body } = await act(cook, "invite", { person: "sam" });
    expect(status).toBe(200);
    expect(body.token).toMatch(/^[\w-]{32}$/);
    expect((await act(null, "peek", { token: body.token })).body).toEqual({ name: "Dana" });
    expect((await view(cook)).invites).toMatchObject([{ person: "sam" }]);
    // Only a hash is stored.
    expect(JSON.stringify((await supabase.pg.query("select * from public.household_invites")).rows)).not.toContain(body.token);

    // A second link for the same plate replaces the first.
    const second = (await act(cook, "invite", { person: "sam" })).body.token!;
    const sam = await join();
    expect((await act(sam, "join", { token: body.token, name: "Sam" })).body.error).toBe("invalid");
    expect((await act(sam, "join", { token: second, name: "Sam" })).status).toBe(200);
    const late = await join();
    expect((await act(late, "join", { token: second, name: "Eve" })).body.error).toBe("invalid");
    expect((await act(null, "peek", { token: second })).status).toBe(404);

    const third = (await act(cook, "invite", { person: "kid" })).body.token!;
    expect((await act(cook, "remove", { person: "kid" })).status).toBe(200);
    expect((await act(late, "join", { token: third, name: "Eve" })).body.error).toBe("invalid");
  });
  it("run out after 7 days", async () => {
    const cook = await join();
    const { token } = (await act(cook, "invite", { person: "sam" })).body;
    await supabase.pg.exec("update public.household_invites set expires_at = now() - interval '1 second'");
    const sam = await join();
    expect((await act(null, "peek", { token })).status).toBe(404);
    expect((await act(sam, "join", { token, name: "Sam" })).body.error).toBe("invalid");
    expect((await view(cook)).invites).toEqual([]);
  });
  it("hold a household to four, one household each, and nobody in their own", async () => {
    const cook = await join();
    const tokens = [];
    for (const id of ["a", "b", "c"]) tokens.push((await act(cook, "invite", { person: id })).body.token!);
    expect((await act(cook, "invite", { person: "d" })).body.error).toBe("full");
    expect((await act(cook, "join", { token: tokens[0], name: "Me" })).body.error).toBe("own");
    const sam = await join();
    expect((await act(sam, "join", { token: tokens[0], name: "Sam" })).status).toBe(200);
    expect((await act(sam, "join", { token: tokens[1], name: "Sam" })).body.error).toBe("member");
    expect((await act(sam, "invite", { person: "x" })).body.error).toBe("member");
    expect((await act(cook, "invite", { person: "a" })).body.error).toBe("taken");
    // Somebody others already joined can't join elsewhere.
    const other = await join();
    const theirs = (await act(other, "invite", { person: "a" })).body.token!;
    expect((await act(cook, "join", { token: theirs, name: "Dana" })).body.error).toBe("cook");
  });
  it("need a sign-in, the right account and a name", async () => {
    const cook = await join();
    const { token } = (await act(cook, "invite", { person: "sam" })).body;
    const sam = await join();
    expect((await act(null, "join", { token, name: "Sam" })).status).toBe(401);
    expect((await act({ ...sam, user: cook.user }, "join", { token, name: "Sam" })).status).toBe(409);
    expect((await act(sam, "join", { token, name: " <> " })).status).toBe(400);
    expect((await act(sam, "join", { token: "short", name: "Sam" })).body.error).toBe("invalid");
    expect((await act(sam, "nonsense")).status).toBe(400);
  });
});

const rows = async (sql: string, args: unknown[] = []) => (await supabase.pg.query<Record<string, unknown>>(sql, args)).rows;
const CONSENTS = "select household_id, action, notice_version, notice_text, terms_version, privacy_version, created_at, ended_at from public.household_consents where user_id = $1 order by id";
describe("agreeing before anything is shared", () => {
  it("records what the cook and the joiner agreed to, in the same step", async () => {
    const { cook, sam } = await pair();
    const [home] = await rows("select id from public.households");
    const agreed = { household_id: home.id, notice_version: "household-2026-12-30", terms_version: TERMS_VERSION, privacy_version: PRIVACY_VERSION, ended_at: null };
    expect(await rows(CONSENTS, [cook.user])).toEqual([{ ...agreed, action: "cook_opt_in", notice_text: "Cook text.\n\nCook box.", created_at: expect.any(Date) }]);
    expect(await rows(CONSENTS, [sam.user])).toEqual([{ ...agreed, action: "join", notice_text: "Join text.\n\nJoin box.", created_at: expect.any(Date) }]);
    expect((await view(cook)).optedIn).toBe(true);
    // Once is enough for the cook.
    expect((await act(cook, "invite", { person: "kid", agreed: false })).status).toBe(200);
    expect(await rows(CONSENTS, [cook.user])).toHaveLength(1);
    await act(sam, "leave");
    expect((await rows(CONSENTS, [sam.user]))[0].ended_at).not.toBeNull();
  });
  it("stops without the box, an old notice, the current Terms, or an adult's age", async () => {
    const cook = await join();
    for (const more of [{ agreed: false }, { agreed: "yes" }, { notice: "household-2020-01-01" }]) expect((await act(cook, "invite", { person: "sam", ...more })).body.error).toBe("opt_in_required");
    expect(await rows("select * from public.households")).toEqual([]);
    const { token } = (await act(cook, "invite", { person: "sam" })).body;
    const sam = await join();
    for (const age of [17, 0, undefined, "40", 18.5, 900]) expect((await act(sam, "join", { token, name: "Sam", age })).body.error).toBe("adults_only");
    expect((await act(sam, "join", { token, name: "Sam", agreed: false })).body.error).toBe("opt_in_required");
    await supabase.pg.query("update public.consent_events set terms_version = '2026-01-01'");
    forgetConsent(cook.user);
    forgetConsent(sam.user);
    expect(await act(sam, "join", { token, name: "Sam" })).toMatchObject({ status: 403, body: { error: "consent_required" } });
    expect(await act(cook, "invite", { person: "kid" })).toMatchObject({ status: 403, body: { error: "consent_required" } });
    expect(await rows("select * from public.household_members")).toEqual([]);
    expect(await rows(CONSENTS, [sam.user])).toEqual([]);
  });
  it("can't be skipped by calling the database directly", async () => {
    const { cook, sam } = await pair();
    const args = "'x', 'y', true, 'v', 't', 'a', 'b')";
    await expect(supabase.as(cook.token, `select public.household_invite('${cook.user}', ${args}`)).rejects.toThrow(/permission denied/);
    await expect(supabase.as(sam.token, `select public.household_join('${sam.user}', ${args}`)).rejects.toThrow(/permission denied/);
    await expect(supabase.as(sam.token, "select public.household_invite('x', 'y')")).rejects.toThrow(/does not exist/);
    await expect(supabase.as(sam.token, "delete from public.household_consents")).rejects.toThrow(/permission denied/);
    expect(await supabase.as(sam.token, "select action from public.household_consents")).toEqual([{ action: "join" }]);
    // The database checks the Terms itself too.
    expect(await rows(`select public.household_invite('${cook.user}', ${args} as v`)).toEqual([{ v: "consent_required" }]);
  });
  it("stays closed until every text is there", async () => {
    const cook = await join();
    const { token } = (await act(cook, "invite", { person: "sam" })).body;
    const sam = await join();
    HOUSEHOLD_NOTICE.joinText = " ";
    try {
      for (const result of [await act(null, "peek", { token }), await act(sam, "join", { token, name: "Sam" }), await act(cook, "invite", { person: "kid" })]) expect(result).toMatchObject({ status: 501, body: { error: "not_ready" } });
      // Leaving and ending always work.
      expect((await act(cook, "end")).status).toBe(200);
    } finally {
      HOUSEHOLD_NOTICE.joinText = notice.joinText;
    }
  });
});

describe("what people in a household see", () => {
  it("is dinners, plates and groceries, and nothing about their body or targets", async () => {
    const { cook, sam } = await pair();
    await save(sam, samState());
    const mine = await view(sam);
    expect(mine).toMatchObject({ role: "member", me: "sam", cookName: "Dana", people: {}, invites: [] });
    expect(mine.dinners).toHaveLength(14);
    expect(mine.dinners[0].plates.map((p) => p.name)).toEqual(["Dana", "Sam"]);
    expect(mine.lists[0]).toMatchObject({ who: "cook", name: "Dana", planId: "p" });
    expect(mine.lists[0].weeks[0].items.length).toBeGreaterThan(10);

    const theirs = await view(cook);
    expect(theirs).toMatchObject({ role: "cook", me: "cook", dinners: [] });
    expect(theirs.people.sam).toMatchObject({ name: "Sam", avoid: ["mushrooms"] });
    expect(Object.keys(theirs.people.sam.dinners).length).toBeGreaterThan(20);
    expect(theirs.lists.map((l) => l.who)).toEqual(["sam"]);
    for (const seen of [mine, theirs]) expect(JSON.stringify(seen)).not.toMatch(/weight|target|goal|calorieT|proteinF|@|"age"|"sex"/i);
  });
  it("never says whether the cook ate", async () => {
    const { cook, sam } = await pair();
    const s = cookState();
    await save(cook, { ...s, plan: s.plan.map((d) => ({ ...d, meals: d.meals.map((m) => ({ ...m, eaten: true })) })) });
    const seen = await view(sam);
    expect(seen.dinners.length).toBeGreaterThan(0);
    expect(JSON.stringify(seen)).not.toMatch(/eaten/i);
  });
  it("works for somebody without a plan of their own", async () => {
    const { cook, sam } = await pair();
    expect((await view(sam)).dinners[0].plates).toHaveLength(2);
    expect((await view(cook)).people.sam).toEqual({ name: "Sam", avoid: [], dinners: {} });
  });
  it("leaves out their own meals when they say so", async () => {
    const { cook, sam } = await pair();
    await save(sam, samState());
    expect((await act(sam, "share_own", { on: false })).status).toBe(200);
    expect((await view(cook)).lists).toEqual([]);
    expect((await act(cook, "check", { who: "sam", plan: "q", week: 0, key: "x", checked: true })).body.error).toBe("invalid");
    expect((await view(sam)).shareOwn).toBe(false);
  });
});

describe("one shared list", () => {
  it("carries a check to the person whose list it is, and clears it once their app has it", async () => {
    const { cook, sam } = await pair();
    const { key } = (await view(sam)).lists[0].weeks[0].items[0];
    expect((await act(sam, "check", { who: "cook", plan: "p", week: 0, key, checked: true })).status).toBe(200);
    expect((await view(sam)).lists[0].weeks[0].items.find((i) => i.key === key)!.checked).toBe(true);
    const { checks } = await view(cook);
    expect(checks).toMatchObject([{ planId: "p", week: 0, key, checked: true }]);
    // Sam can't clear what isn't theirs.
    await act(sam, "checks_done", { seqs: checks.map((c) => c.seq) });
    expect((await view(cook)).checks).toHaveLength(1);
    // Changed their mind before the cook's app saw it.
    await act(sam, "check", { who: "cook", plan: "p", week: 0, key, checked: false });
    const again = (await view(cook)).checks;
    expect(again).toMatchObject([{ key, checked: false }]);
    await act(cook, "checks_done", { seqs: checks.map((c) => c.seq) });
    expect((await view(cook)).checks).toHaveLength(1);
    await act(cook, "checks_done", { seqs: again.map((c) => c.seq) });
    expect((await view(cook)).checks).toEqual([]);
  });
});

describe("leaving", () => {
  it("ends everything the moment somebody leaves or is taken off", async () => {
    const { cook, sam } = await pair();
    await act(sam, "check", { who: "cook", plan: "p", week: 0, key: "x", checked: true });
    expect((await act(cook, "remove", { person: "sam" })).status).toBe(200);
    expect((await view(sam)).role).toBe("none");
    expect((await act(sam, "check", { who: "cook", plan: "p", week: 0, key: "x", checked: true })).body.error).toBe("invalid");
    expect(await supabase.as(sam.token, "select * from public.households")).toEqual([]);

    const { token } = (await act(cook, "invite", { person: "sam" })).body;
    expect((await act(sam, "join", { token, name: "Sam" })).status).toBe(200);
    expect((await act(sam, "leave")).status).toBe(200);
    expect((await view(sam)).role).toBe("none");
    expect((await view(cook)).people).toEqual({});
  });
  it("can be ended by the cook, whose account stays", async () => {
    const { cook, sam } = await pair();
    await act(cook, "invite", { person: "kid" });
    // A member can't end it.
    expect((await act(sam, "end")).status).toBe(200);
    expect((await view(sam)).role).toBe("member");
    expect((await act(cook, "end")).status).toBe(200);
    for (const table of ["households", "household_members", "household_invites", "household_checks"]) expect(await rows(`select * from public.${table}`)).toEqual([]);
    expect((await view(sam)).role).toBe("none");
    expect((await view(cook)).optedIn).toBe(false);
    expect(await rows("select id from auth.users where id = $1", [cook.user])).toHaveLength(1);
    expect((await rows("select ended_at from public.household_consents")).every((c) => c.ended_at !== null)).toBe(true);
    // Starting again asks again.
    expect((await act(cook, "invite", { person: "sam", agreed: false })).body.error).toBe("opt_in_required");
  });
  it("leaves no empty household and no expired link behind", async () => {
    const { cook, sam } = await pair();
    await act(sam, "leave");
    expect(await rows("select * from public.households")).toEqual([]);
    await act(cook, "invite", { person: "sam" });
    await supabase.pg.exec("update public.household_invites set expires_at = now() - interval '1 second'");
    await view(cook);
    expect(await rows("select * from public.household_invites")).toEqual([]);
    expect(await rows("select * from public.households")).toEqual([]);
    const { token } = (await act(cook, "invite", { person: "sam" })).body;
    await supabase.pg.exec("update public.household_invites set expires_at = now() - interval '1 second'");
    expect((await act(null, "peek", { token })).status).toBe(404);
    expect(await rows("select * from public.household_invites")).toEqual([]);
    await act(cook, "invite", { person: "sam" });
    await act(cook, "remove", { person: "sam" });
    expect(await rows("select * from public.households")).toEqual([]);
  });
  it("goes with a deleted account", async () => {
    const { cook, sam } = await pair();
    await supabase.pg.query("delete from auth.users where id = $1", [cook.user]);
    expect((await view(sam)).role).toBe("none");
    for (const table of ["households", "household_members", "household_invites", "household_checks"]) {
      expect((await supabase.pg.query(`select * from public.${table}`)).rows).toEqual([]);
    }
  });
});

describe("straight against the database", () => {
  const TABLES = ["households", "household_members", "household_checks"];
  it("shows a stranger nothing, and lets nobody write", async () => {
    const { cook, sam } = await pair();
    await act(sam, "check", { who: "cook", plan: "p", week: 0, key: "x", checked: true });
    const stranger = await join();
    for (const table of TABLES) {
      expect(await supabase.as(stranger.token, `select * from public.${table}`)).toEqual([]);
      expect(await supabase.as(sam.token, `select * from public.${table}`)).toHaveLength(1);
      await expect(supabase.as(null, `select * from public.${table}`)).rejects.toThrow(/permission denied/);
      await expect(supabase.as(sam.token, `delete from public.${table}`)).rejects.toThrow(/permission denied/);
    }
    await expect(supabase.as(stranger.token, "insert into public.household_members (user_id, household_id, person_id, name) select $1, gen_random_uuid(), 'x', 'Eve'", [stranger.user])).rejects.toThrow(/permission denied/);
    await expect(supabase.as(sam.token, "update public.household_members set person_id = 'x'")).rejects.toThrow(/permission denied/);
    expect(await supabase.as(stranger.token, "select public.my_household() as v")).toEqual([{ v: null }]);
    expect(await supabase.as(stranger.token, "select public.household_check($1, 'p', 0, 'x', true) as v", [cook.user])).toEqual([{ v: "invalid" }]);
  });
  it("keeps invitations to the cook and their hash to nobody", async () => {
    const { cook, sam } = await pair();
    await act(cook, "invite", { person: "kid" });
    expect(await supabase.as(cook.token, "select person_id from public.household_invites")).toEqual([{ person_id: "kid" }]);
    expect(await supabase.as(sam.token, "select person_id from public.household_invites")).toEqual([]);
    await expect(supabase.as(cook.token, "select token_hash from public.household_invites")).rejects.toThrow(/permission denied/);
  });
  it("never opens one person's saved plan to another", async () => {
    const { cook, sam } = await pair();
    await expect(supabase.as(sam.token, "select public.household_state($1)", [cook.user])).rejects.toThrow(/permission denied/);
    await expect(supabase.as(sam.token, "select public.household_invited_by('x')")).rejects.toThrow(/permission denied/);
    expect(await supabase.as(sam.token, "select * from public.food_state")).toEqual([]);
    expect(await supabase.as(sam.token, "select user_id from public.profiles")).toEqual([{ user_id: sam.user }]);
  });
  it("stops at sign-out", async () => {
    const { sam } = await pair();
    await supabase.pg.query("delete from auth.sessions where user_id = $1", [sam.user]);
    expect(await supabase.as(sam.token, "select * from public.households")).toEqual([]);
    expect(await supabase.as(sam.token, "select public.household_leave() as v")).toEqual([{ v: "signed_out" }]);
  });
  it("is part of a data export, and the migration can run twice", async () => {
    const { cook, sam } = await pair();
    await supabase.pg.exec(readFileSync(new URL("../supabase/migrations/119_household.sql", import.meta.url), "utf8"));
    const get = async (user: string) => JSON.stringify((await supabase.pg.query<{ v: unknown }>("select public.export_my_data($1, '', '') as v", [user])).rows[0].v);
    expect(await get(sam.user)).toContain('"household_members":[{');
    expect(await get(cook.user)).toContain('"households":[{');
  });
});

describe("before migration 119", () => {
  it("says it isn't ready, and the household stays on the device", async () => {
    const cook = await join();
    await supabase.pg.exec("begin; alter function public.my_household() rename to my_household_away; alter function public.household_invite(uuid, text, text, boolean, text, text, text, text) rename to household_invite_away; commit");
    try {
      jar = cook.jar;
      expect((await household(new Request("http://site.test/api/household", { headers: HEAD }))).status).toBe(501);
      expect((await act(cook, "invite", { person: "sam" })).body.error).toBe("not_ready");
    } finally {
      await supabase.pg.exec("alter function public.my_household_away() rename to my_household; alter function public.household_invite_away(uuid, text, text, boolean, text, text, text, text) rename to household_invite");
    }
  });
});
