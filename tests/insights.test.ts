import { existsSync, readdirSync, readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanError, cleanFrames, cleanMessage, cleanPath, cleanUrl, deviceOf, PAGES, readReport } from "@/lib/insights/clean";
import { countStep, startSending, stepsFrom, STEPS } from "@/lib/insights/funnel";
import { choose, mayCount, readChoice, retell, settleChoice, tiedTo } from "@/lib/insights/choice";
import { forgetInsights } from "@/lib/insights/forget";
import { insightsEnabled } from "@/lib/insights/flag";
import { INSIGHTS_NOTICE, INSIGHTS_NOTICE_VERSION } from "@/lib/insights/notice";
import { STORAGE_KEY } from "@/lib/config";
import { addDays } from "@/lib/dates";
import { releaseDevice } from "@/lib/deviceOwner";
import { setEaten } from "@/lib/kitchen";
import { toEntries } from "@/lib/sync";
import { readDsn, sentryEvent } from "@/lib/server/sentry";
import { person, START } from "./foodState";

// Legal's words aren't in yet, which keeps all of this off. These stand in for them.
beforeEach(() => { INSIGHTS_NOTICE.text = "Notice."; });
const DSN = "https://abcdef0123456789@o1.ingest.sentry.test/42";
const STACK = `TypeError: Cannot read properties of undefined (reading 'meals')
    at tG (https://easylean.app/_next/static/chunks/12-ab.js?dpl=9:1:2345)
    at Array.map (<anonymous>)
    at chrome-extension://abc/x.js:1:2
    at async https://easylean.app/_next/static/chunks/app/today/page-1.js:3:44`;
const report = () => cleanError(Object.assign(new TypeError("Cannot read properties of undefined (reading 'meals')"), { stack: STACK }), "https://easylean.app/today?x=1#y", { browser: "Safari", system: "iOS" });

describe("what may leave the app", () => {
  it("sends the page and nothing else from an address", () => {
    expect(cleanUrl("https://easylean.app/join?a=1#code=SECRET")).toBe("https://easylean.app/join");
    expect(cleanUrl("https://easylean.app/reset?token=abc")).toBe("https://easylean.app/reset");
    expect(cleanPath("https://easylean.app/pat@example.com")).toBe("/other");
    expect(cleanPath("/signin/?next=/today")).toBe("/signin");
    expect(cleanPath("https://[")).toBe("/other");
  });
  it("knows every page there is", () => {
    const files = readdirSync("app", { recursive: true }).map((f) => String(f).replaceAll("\\", "/")).filter((f) => /(^|\/)page\.tsx$/.test(f));
    expect([...PAGES].sort()).toEqual(files.map((f) => `/${f.replace(/\/?page\.tsx$/, "")}`).sort());
  });
  it("keeps our own places in the code, from every browser", () => {
    expect(cleanFrames(STACK)).toEqual([
      { file: "/_next/static/chunks/12-ab.js", fn: "tG", line: 1, col: 2345 },
      { file: "/_next/static/chunks/app/today/page-1.js", fn: "?", line: 3, col: 44 },
    ]);
    expect(cleanFrames("tG@https://easylean.app/_next/static/chunks/12-ab.js:1:2345\n@https://other.test/a.js:1:2")).toEqual([{ file: "/_next/static/chunks/12-ab.js", fn: "tG", line: 1, col: 2345 }]);
    expect(cleanFrames("    at GET (C:\\site\\.next\\server\\app\\api\\plan\\route.js:2:30)")).toEqual([{ file: "/_next/server/app/api/plan/route.js", fn: "GET", line: 2, col: 30 }]);
  });
  it("leaves out wording that could quote a person", () => {
    expect(cleanMessage("TypeError", "Cannot read properties of undefined (reading 'mealId')")).toBe("Cannot read properties of undefined (reading 'mealId')");
    expect(cleanMessage("TypeError", "Cannot read properties of undefined (reading 'pat@example.com')")).not.toContain("example");
    expect(cleanMessage("TypeError", "Weight 212 lb is not allowed for Pat")).toBe("");
    expect(cleanMessage("SyntaxError", "Unexpected token 'P', \"Pat 212 lb\" is not valid JSON")).toBe("");
    expect(cleanMessage("Error", "Could not save pat@example.com")).toBe("");
    expect(cleanMessage("Error", "Minified React error #418; visit https://react.dev/errors/418?args[]=Pat for the full message")).toBe("React error 418");
  });
  it("keeps a browser's sentence only when nothing is added to it", () => {
    for (const whole of ["Failed to fetch", "Load failed", "null is not an object (evaluating 'day.meals')", "t.map is not a function", "Can't find variable: plan", "Maximum call stack size exceeded."]) expect(cleanMessage("TypeError", whole)).toBe(whole);
    for (const tail of ["Failed to fetch recipe for Pat", "Cannot read properties of undefined (reading 'mealId') for Pat, 212 lb", "Pat Smith is not defined", "x is not a function\nPat", "Cannot save Pat's weight", "Load failed: beef stew", "null is not an object (evaluating 'a[\"beef stew\"]')", "Pat says Failed to fetch"]) expect(cleanMessage("TypeError", tail)).toBe("");
  });
  it("names the browser's family only", () => {
    expect(deviceOf("Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.1 Mobile/15E148 Safari/604.1")).toEqual({ browser: "Safari", system: "iOS" });
  });
  it("cleans again on the server and refuses what isn't a report", () => {
    expect(readReport({ ...report() })).toEqual(report());
    const dirty = readReport({ ...report(), email: "pat@example.com", page: "/today?weight=212", message: "Pat weighs 212", browser: "Pat", name: "Pat" });
    expect(JSON.stringify(dirty)).not.toMatch(/Pat|212|pat@/);
    for (const bad of [{}, { page: "/today", frames: "x" }, { page: "/today", frames: [{ file: "/etc/passwd", fn: "a", line: 1, col: 1 }] }, { page: "/today", frames: Array(21).fill(report().frames[0]) }]) expect(readReport(bad)).toBeNull();
  });
  it("puts no person, address or request in what Sentry gets", () => {
    const event = sentryEvent(report(), "a".repeat(32), new Date(0));
    expect(Object.keys(event).sort()).toEqual(["environment", "event_id", "exception", "level", "platform", "release", "tags", "timestamp", "transaction", "user"]);
    expect(event.user).toEqual({ ip_address: null });
    expect(event.exception.values[0].stacktrace.frames.at(-1)).toMatchObject({ function: "tG" });
  });
  it("reads only a proper Sentry address", () => {
    expect(readDsn(DSN)).toEqual({ url: "https://o1.ingest.sentry.test/api/42/envelope/", key: "abcdef0123456789" });
    for (const bad of [undefined, "", "http://abcdef0123456789@x.test/1", "https://x.test/1", "https://abcdef0123456789@x.test/a"]) expect(readDsn(bad)).toBeNull();
  });
});

describe("the error route", () => {
  const post = async (body: unknown, headers: Record<string, string> = {}) => {
    const { POST } = await import("@/app/api/errors/route");
    return POST(new Request("https://easylean.app/api/errors", { method: "POST", headers: { host: "easylean.app", ...headers }, body: JSON.stringify(body) }));
  };
  const sent = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => new Response("{}"));
  beforeEach(() => { sent.mockClear(); vi.stubGlobal("fetch", sent); });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it("sends nothing while it is switched off, or without an address", async () => {
    vi.stubEnv("SENTRY_DSN", DSN);
    expect((await post(report())).status).toBe(204);
    vi.stubEnv("NEXT_PUBLIC_INSIGHTS_ENABLED", "true");
    vi.stubEnv("SENTRY_DSN", "");
    expect((await post(report())).status).toBe(204);
    vi.stubEnv("SENTRY_DSN", DSN);
    INSIGHTS_NOTICE.text = "";
    expect((await post(report())).status).toBe(204);
    INSIGHTS_NOTICE.text = "Notice.";
    expect((await post(report(), { "sec-gpc": "1" })).status).toBe(204);
    expect(sent).not.toHaveBeenCalled();
  });
  it("passes a clean report on, without the visitor's address or browser", async () => {
    vi.stubEnv("SENTRY_DSN", DSN);
    vi.stubEnv("NEXT_PUBLIC_INSIGHTS_ENABLED", "true");
    const response = await post({ ...report(), note: "Pat" }, { "x-real-ip": "203.0.113.9", "user-agent": "PatPhone", cookie: "a=b" });
    expect(response.status).toBe(204);
    expect(sent).toHaveBeenCalledOnce();
    expect(sent.mock.calls[0][0]).toBe("https://o1.ingest.sentry.test/api/42/envelope/");
    expect(JSON.stringify(sent.mock.calls[0])).not.toMatch(/Pat|203\.0|a=b/);
    expect(String(sent.mock.calls[0][1].body).split("\n")).toHaveLength(3);
    expect((await post({ hello: 1 })).status).toBe(400);
    expect((await post(report(), { "sec-fetch-site": "cross-site" })).status).toBe(403);
    sent.mockRejectedValueOnce(new Error("down"));
    expect((await post(report())).status).toBe(204);
  });
});

describe("the funnel", () => {
  const store = new Map<string, string>();
  const calls: Record<string, unknown>[] = [];
  let answer: { ok: boolean; on?: boolean } = { ok: true, on: true };
  const settle = () => new Promise((done) => setTimeout(done, 5));
  const steps = () => calls.filter((c) => c.action === "steps").flatMap((c) => c.steps as string[]);
  beforeEach(() => {
    store.clear();
    calls.length = 0;
    answer = { ok: true, on: true };
    const localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
    const session = new Map<string, string>();
    vi.stubGlobal("localStorage", localStorage);
    vi.stubGlobal("sessionStorage", { getItem: (k: string) => session.get(k) ?? null, setItem: (k: string, v: string) => void session.set(k, v) });
    vi.stubGlobal("window", { localStorage, dispatchEvent: () => true, location: { pathname: "/", search: "", href: "https://easylean.app/" } });
    vi.stubGlobal("navigator", {});
    vi.stubGlobal("fetch", async (_: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as Record<string, unknown>;
      calls.push(body);
      return { ok: answer.ok, json: async () => ({ on: body.action === "choose" ? body.on === true && answer.on : answer.on }) };
    });
    vi.stubEnv("NEXT_PUBLIC_INSIGHTS_ENABLED", "true");
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it("does nothing before a yes, when switched off, without Legal's text, with the browser's signal, or in the demo", async () => {
    countStep("Landing");
    expect(store.size).toBe(0);
    await choose(true);
    expect(mayCount()).toBe(true);
    vi.stubEnv("NEXT_PUBLIC_INSIGHTS_ENABLED", "false");
    expect(mayCount()).toBe(false);
    vi.stubEnv("NEXT_PUBLIC_INSIGHTS_ENABLED", "true");
    INSIGHTS_NOTICE.text = " ";
    expect([insightsEnabled(), mayCount()]).toEqual([false, false]);
    INSIGHTS_NOTICE.text = "Notice.";
    vi.stubGlobal("navigator", { globalPrivacyControl: true });
    expect(mayCount()).toBe(false);
    vi.stubGlobal("navigator", {});
    sessionStorage.setItem("autopilot30:demo", "1");
    expect(mayCount()).toBe(false);
    countStep("Landing");
    expect(store.has("easylean:steps")).toBe(false);
  });
  it("counts each step once, holds one for the next page, and keeps it until our server has it", async () => {
    await choose(true);
    await startSending();
    countStep("Landing");
    countStep("Landing");
    await settle();
    countStep("Sign Up", { leaving: true });
    expect(steps()).toEqual(["Landing"]);
    answer = { ok: false };
    await startSending();
    expect(JSON.parse(store.get("easylean:steps")!).waiting).toEqual(["Sign Up"]);
    answer = { ok: true, on: true };
    await startSending();
    expect(steps()).toEqual(["Landing", "Sign Up", "Sign Up"]);
    expect(JSON.parse(store.get("easylean:steps")!)).toEqual({ sent: ["Landing", "Sign Up"], waiting: [] });
    store.set("easylean:steps", '{"sent":"x","waiting":["<b>"]}');
    countStep("Quiz Start");
    await settle();
    expect(steps().at(-1)).toBe("Quiz Start");
  });
  it("stops after a no, here or on another phone, and tells the server even when that was offline", async () => {
    await choose(true);
    const { visitor } = readChoice()!;
    countStep("Landing");
    answer = { ok: false };
    await choose(false);
    expect(mayCount()).toBe(false);
    expect(store.has("easylean:steps")).toBe(false);
    answer = { ok: true, on: false };
    await retell();
    expect(calls.at(-1)).toMatchObject({ action: "choose", on: false, visitor });
    const told = calls.length;
    await retell();
    expect(calls).toHaveLength(told);
    answer = { ok: true, on: true };
    await choose(true);
    await startSending();
    answer = { ok: true, on: false };
    countStep("Landing");
    await settle();
    expect(readChoice()!.on).toBe(false);
  });
  it("forgets the choice, the device's id and the steps at sign-out, and asks again for a new notice", async () => {
    await choose(true);
    countStep("Landing");
    await settle();
    forgetInsights();
    expect(store.size).toBe(0);
    expect(readFileSync("lib/store.tsx", "utf8").split("forgetInsights();")).toHaveLength(3);
    store.set("easylean:insights", JSON.stringify({ version: "older", on: true, visitor: "3f0c8a52-6f6e-4a55-9a51-6d9d1c0c1a11" }));
    expect(readChoice()).toBeNull();
    expect(INSIGHTS_NOTICE_VERSION).toBe("insights-2026-12-30");
  });
  it("gives Vercel the cleaned page in every field, and nothing after a no", async () => {
    const { cleanEvent } = await import("@/components/insights/Counters");
    const event = { type: "pageview", url: "https://easylean.app/pat@example.com?x=1", route: "/pat@example.com", path: "/pat@example.com" };
    expect(cleanEvent(event)).toBeNull();
    await choose(true);
    expect(cleanEvent(event)).toEqual({ type: "pageview", url: "https://easylean.app/other", route: "/other", path: "/other" });
    const code = readFileSync("components/insights/Counters.tsx", "utf8");
    expect(code).not.toMatch(/@vercel\/[\w-]+\/next/);
    expect(code.match(/route=\{page\}/g)).toHaveLength(2);
  });
  it("sees an active day 1 and the return a week later, never for the demo", () => {
    const s = person();
    expect(stepsFrom(s, START)).toEqual([]);
    const ate = setEaten(s, START, "breakfast", true);
    expect(stepsFrom(ate, START)).toEqual(["Day 1 Active"]);
    expect([1, 6, 7, 13, 14].map((n) => stepsFrom(ate, addDays(START, n)).length)).toEqual([0, 0, 1, 1, 0]);
    expect(stepsFrom({ ...ate, cycleNumber: 2 }, START)).toEqual([]);
    expect(stepsFrom({ ...ate, profile: { ...ate.profile!, id: "demo" } }, START)).toEqual([]);
  });
  it("keeps a visitor's own answer and steps when the account that was here before makes way, and drops that account's", async () => {
    const A = "11111111-1111-4111-8111-111111111111";
    const phone = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k), key: (i: number) => [...store.keys()][i] ?? null, get length() { return store.size; } };
    const copyOfA = () => store.set(STORAGE_KEY, JSON.stringify({ ...person(), sync: { user: A, rev: 1, saved: toEntries(person()) } }));
    await startSending();

    // Allowed on the landing page after A's sign-in ended, then the quiz.
    copyOfA();
    await choose(true, true);
    countStep("Quiz Start");
    await settle();
    const { visitor } = readChoice()!;
    expect(releaseDevice(phone)).toBe(true);
    expect(mayCount()).toBe(true);
    countStep("Quiz Start");
    countStep("First Plan");
    await settle();
    expect(steps()).toEqual(["Quiz Start", "First Plan"]);
    // So a no later on is about the number the steps were sent under.
    await choose(false, true);
    expect(calls.at(-1)).toMatchObject({ action: "choose", on: false, visitor });
    copyOfA();
    releaseDevice(phone);
    expect(readChoice()).toMatchObject({ on: false, visitor });

    // Once somebody has signed in it is theirs, and goes with the rest of what is theirs.
    await choose(true, true);
    settleChoice();
    copyOfA();
    releaseDevice(phone);
    expect([store.has("easylean:insights"), store.has("easylean:steps")]).toEqual([false, false]);
    // So does one that was tied to an account, and one somebody gave while signed in.
    for (const signedIn of [true, false]) {
      await choose(true, !signedIn);
      if (!signedIn) tiedTo(A);
      copyOfA();
      releaseDevice(phone);
      expect(readChoice()).toBeNull();
    }
  });
  it("reaches the counting code from the screens only while it is switched on", async () => {
    const { countStep: fromScreen } = await import("@/lib/insights/count");
    await choose(true);
    vi.stubEnv("NEXT_PUBLIC_INSIGHTS_ENABLED", "false");
    await fromScreen("Quiz Start");
    vi.stubEnv("NEXT_PUBLIC_INSIGHTS_ENABLED", "true");
    expect(store.has("easylean:steps")).toBe(false);
    await fromScreen("Sign Up", { leaving: true });
    expect(JSON.parse(store.get("easylean:steps")!).waiting).toEqual(["Sign Up"]);
  });
  it("keeps the counting code out of every download while it is switched off", () => {
    const files = ["app", "components", "lib"].flatMap((dir) => readdirSync(dir, { recursive: true }).map((f) => `${dir}/${String(f).replaceAll("\\", "/")}`)).filter((f) => /\.tsx?$/.test(f));
    const outside = files.filter((f) => !/insights\/|^app\/api\/|^lib\/server\//.test(f));
    const used = new Set(outside.flatMap((f) => [...readFileSync(f, "utf8").matchAll(/from "([^"]*insights\/[^"]+)"/g)].map((m) => m[1].replace(/^.*?(lib|components)?\/insights\//, (_, dir) => `${dir ?? "lib"}/`))));
    expect([...used].sort()).toEqual(["components/lazy", "lib/count", "lib/forget"]);
    expect(readFileSync("components/insights/lazy.tsx", "utf8")).not.toMatch(/from "(?:\.|@\/)/);
    // A part whose name is left in a script is saved on every phone by the service worker, whether it is used or not. The
    // build only leaves it out behind a check it can work out itself, so the flag has to have a value there, set or not.
    const check = 'process.env.NEXT_PUBLIC_INSIGHTS_ENABLED === "true"';
    for (const file of ["components/insights/lazy.tsx", "lib/insights/count.ts"]) {
      const parts = readFileSync(file, "utf8").split("\n").filter((line) => line.includes("import("));
      expect(parts.length, file).toBeGreaterThan(1);
      for (const line of parts) expect(line.indexOf(check), line).toBeGreaterThan(-1);
    }
    expect(readFileSync("next.config.ts", "utf8")).toContain(`NEXT_PUBLIC_INSIGHTS_ENABLED: ${check} ? "true" : "false"`);
  });
  it("is wired to every step", () => {
    const code = ["components/insights/Insights.tsx", "components/insights/PlanSteps.tsx", "components/onboarding/Onboarding.tsx", "components/account/SignInForm.tsx", "components/account/AgreeForm.tsx", "lib/store.tsx", "lib/insights/funnel.ts"].map((f) => (existsSync(f) ? readFileSync(f, "utf8").replace(/export const STEPS[^;]*;/, "") : "")).join("\n");
    for (const step of STEPS) expect(code).toContain(`"${step}"`);
  });
});
