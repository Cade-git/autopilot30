import { existsSync, readdirSync, readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanError, cleanFrames, cleanMessage, cleanPath, cleanUrl, deviceOf, PAGES, readReport } from "@/lib/insights/clean";
import { countStep, startSending, stepsFrom, STEPS } from "@/lib/insights/funnel";
import { addDays } from "@/lib/dates";
import { setEaten } from "@/lib/kitchen";
import { readDsn, sentryEvent } from "@/lib/server/sentry";
import { person, START } from "./foodState";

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
    expect(Object.keys(event).sort()).toEqual(["environment", "event_id", "exception", "level", "platform", "release", "tags", "timestamp", "transaction"]);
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
  beforeEach(() => {
    store.clear();
    vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
    vi.stubGlobal("navigator", {});
  });
  afterEach(() => { startSending(() => {}); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it("does nothing while it is off, or for someone who opted out in their browser", () => {
    countStep("Landing");
    expect(store.size).toBe(0);
    vi.stubEnv("NEXT_PUBLIC_INSIGHTS_ENABLED", "true");
    vi.stubGlobal("navigator", { globalPrivacyControl: true });
    countStep("Landing");
    expect(store.size).toBe(0);
  });
  it("counts each step once, holds one for the next page, and survives damaged storage", () => {
    vi.stubEnv("NEXT_PUBLIC_INSIGHTS_ENABLED", "true");
    const got: string[] = [];
    startSending((s) => got.push(s));
    countStep("Landing");
    countStep("Landing");
    countStep("Sign Up", { leaving: true });
    expect(got).toEqual(["Landing"]);
    startSending((s) => got.push(s));
    expect(got).toEqual(["Landing", "Sign Up"]);
    store.set("easylean:steps", '{"sent":"x","waiting":["<b>"]}');
    countStep("Quiz Start");
    expect(got.at(-1)).toBe("Quiz Start");
  });
  it("sees the first meal on day 1 and the return a week later, never for the demo", () => {
    const s = person();
    expect(stepsFrom(s, START)).toEqual([]);
    const ate = setEaten(s, START, "breakfast", true);
    expect(stepsFrom(ate, START)).toEqual(["Day 1 Meal Eaten"]);
    expect([1, 6, 7, 13, 14].map((n) => stepsFrom(ate, addDays(START, n)).length)).toEqual([0, 0, 1, 1, 0]);
    expect(stepsFrom({ ...ate, cycleNumber: 2 }, START)).toEqual([]);
    expect(stepsFrom({ ...ate, profile: { ...ate.profile!, id: "demo" } }, START)).toEqual([]);
  });
  it("is wired to every step", () => {
    const code = ["components/insights/Insights.tsx", "components/onboarding/Onboarding.tsx", "components/account/SignInForm.tsx", "components/account/AgreeForm.tsx", "lib/store.tsx", "lib/insights/funnel.ts"].map((f) => (existsSync(f) ? readFileSync(f, "utf8").replace(/export const STEPS[^;]*;/, "") : "")).join("\n");
    for (const step of STEPS) expect(code).toContain(`"${step}"`);
  });
});
