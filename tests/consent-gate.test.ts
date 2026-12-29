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
import { POST as agree } from "@/app/api/auth/agree/route";
import { GET as callback } from "@/app/api/auth/callback/route";
import { GET as google } from "@/app/api/auth/google/route";
import { POST as signup } from "@/app/api/auth/signup/route";
import { POST as sync } from "@/app/api/sync/route";
import { agreeDestination, agreePath, needsConsentRedirect } from "@/lib/consentGate";
import { hasCompletedQuiz } from "@/lib/onboardingGate";
import { applyLocalQuiz } from "@/lib/demoPlan";
import { emptyState } from "@/lib/state";
import { ONBOARDING_DRAFT_KEY, readOnboardingDraft, saveOnboardingDraft, type OnboardingDraftAnswers } from "@/lib/onboardingDraft";
import { PRIVACY_VERSION, TERMS_VERSION } from "@/lib/legalVersions";
import { FakeSupabase, SUPABASE } from "./fakeSupabase";

const PASSWORD = "long enough";
const post = (path: string, body: unknown = {}, headers: Record<string, string> = {}) =>
  new Request(`http://site.test${path}`, {
    method: "POST",
    body: JSON.stringify(body),
    headers: { host: "site.test", "Content-Type": "application/json", ...headers },
  });
const get = (path: string) => new Request(`http://site.test${path}`);
const json = async <T,>(res: Response) => (await res.json()) as T;

describe("consent redirect logic", () => {
  it("sends a signed-in user with no consent row to /agree from app routes", () => {
    for (const pathname of ["/today", "/meals", "/groceries", "/progress", "/settings", "/onboarding", "/onboarding/plan", "/account"]) {
      expect(needsConsentRedirect({ pathname, signedIn: true, consented: false, demo: false, filming: false }), pathname).toBe(true);
    }
    expect(agreePath("/today")).toBe("/agree?next=%2Ftoday");
  });

  it("leaves legal, marketing, sign-in, and /agree reachable", () => {
    for (const pathname of ["/", "/terms", "/privacy", "/refunds", "/consumer-health-data", "/signin", "/agree"]) {
      expect(needsConsentRedirect({ pathname, signedIn: true, consented: false, demo: false, filming: false }), pathname).toBe(false);
    }
  });

  it("does not redirect once consent is true", () => {
    expect(needsConsentRedirect({ pathname: "/today", signedIn: true, consented: true, demo: false, filming: false })).toBe(false);
    expect(needsConsentRedirect({ pathname: "/onboarding", signedIn: true, consented: true, demo: false, filming: false })).toBe(false);
    expect(agreeDestination({ hasPlan: true, next: "/today" })).toBe("/today");
    expect(agreeDestination({ hasPlan: true, next: null })).toBe("/today");
    expect(agreeDestination({ hasPlan: false, next: "/today" })).toBe("/onboarding");
  });

  it("never redirects demo or film sessions", () => {
    expect(needsConsentRedirect({ pathname: "/today", signedIn: true, consented: false, demo: true, filming: false })).toBe(false);
    expect(needsConsentRedirect({ pathname: "/demo", signedIn: true, consented: false, demo: true, filming: false })).toBe(false);
    expect(needsConsentRedirect({ pathname: "/today", signedIn: true, consented: false, demo: false, filming: true })).toBe(false);
    expect(needsConsentRedirect({ pathname: "/today", signedIn: false, consented: false, demo: false, filming: false })).toBe(false);
    expect(needsConsentRedirect({ pathname: "/today", signedIn: true, consented: true, demo: false, filming: false })).toBe(false);
    expect(needsConsentRedirect({ pathname: "/onboarding", signedIn: true, consented: true, demo: false, filming: false })).toBe(false);
    expect(needsConsentRedirect({ pathname: "/today", signedIn: true, consented: null, demo: false, filming: false })).toBe(false);
  });
});

describe("consent gate APIs", () => {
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
    })) vi.stubEnv(k, v);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  const rows = () =>
    supabase.pg.query<{ terms_version: string; privacy_version: string; method: string }>(
      "select terms_version, privacy_version, method from public.consent_events order by id",
    );

  async function googleSignInWithoutConsent(email: string) {
    await google(get("/api/auth/google"));
    const code = await supabase.google(email);
    expect((await callback(get(`/api/auth/callback?code=${code}`))).headers.get("location")).toBe("/login");
  }

  it("rejects agree without a session, without agreed:true, and from another origin", async () => {
    expect((await agree(post("/api/auth/agree", { agreed: true }))).status).toBe(401);
    await googleSignInWithoutConsent("gate@example.com");
    expect((await agree(post("/api/auth/agree", { agreed: false }))).status).toBe(400);
    expect((await agree(post("/api/auth/agree", {}))).status).toBe(400);
    const cross = await agree(post("/api/auth/agree", { agreed: true }, { origin: "https://evil.test" }));
    expect(cross.status).toBe(403);
    expect(await json<{ error: string }>(cross)).toEqual({ error: "wrong_site" });
  });

  it("inserts a new row when the stored versions are older, then stays idempotent", async () => {
    await googleSignInWithoutConsent("reagree@example.com");
    expect((await agree(post("/api/auth/agree", { agreed: true }))).status).toBe(200);
    await supabase.pg.exec("update public.consent_events set terms_version = '2026-12-28.3', privacy_version = '2026-12-28.3'");
    const { forgetConsent } = await import("@/lib/server/consent");
    const user = (await json<{ user: string }>(await access(get("/api/access")))).user;
    forgetConsent(user);
    expect((await agree(post("/api/auth/agree", { agreed: true }))).status).toBe(200);
    expect((await rows()).rows).toEqual([
      { terms_version: "2026-12-28.3", privacy_version: "2026-12-28.3", method: "google" },
      { terms_version: TERMS_VERSION, privacy_version: PRIVACY_VERSION, method: "google" },
    ]);
    expect((await agree(post("/api/auth/agree", { agreed: true }))).status).toBe(200);
    expect((await rows()).rows).toHaveLength(2);
  });

  it("writes one Google consent row with server versions and stays idempotent", async () => {
    await googleSignInWithoutConsent("google-gate@example.com");
    expect((await json<{ consented: boolean }>(await access(get("/api/access")))).consented).toBe(false);
    const first = await agree(post("/api/auth/agree", { agreed: true, terms_version: "forged", privacy_version: "forged" }));
    expect(first.status).toBe(200);
    const second = await agree(post("/api/auth/agree", { agreed: true }));
    expect(second.status).toBe(200);
    const stored = (await rows()).rows;
    expect(stored).toEqual([{ terms_version: TERMS_VERSION, privacy_version: PRIVACY_VERSION, method: "google" }]);
    expect((await json<{ consented: boolean }>(await access(get("/api/access")))).consented).toBe(true);
  });

  it("records email method for an email account that has no consent row", async () => {
    expect((await signup(post("/api/auth/signup", { email: "email-gate@example.com", password: PASSWORD }))).status).toBe(200);
    await supabase.pg.exec("delete from public.consent_events");
    const { forgetConsent } = await import("@/lib/server/consent");
    const user = (await json<{ user: string }>(await access(get("/api/access")))).user;
    forgetConsent(user);
    expect((await agree(post("/api/auth/agree", { agreed: true }))).status).toBe(200);
    expect((await rows()).rows).toEqual([{ terms_version: TERMS_VERSION, privacy_version: PRIVACY_VERSION, method: "email" }]);
  });

  it("blocks sync without a consent row and allows it after agree", async () => {
    await googleSignInWithoutConsent("sync-gate@example.com");
    const { user } = await json<{ user: string }>(await access(get("/api/access")));
    const blocked = await sync(post("/api/sync", { user, since: 0, changes: {} }));
    expect(blocked.status).toBe(403);
    expect(await json<{ error: string }>(blocked)).toEqual({ error: "consent_required" });
    expect((await agree(post("/api/auth/agree", { agreed: true }))).status).toBe(200);
    expect((await sync(post("/api/sync", { user, since: 0, changes: {} }))).status).toBe(200);
  });

  it("returns an error from agree when the consent write fails", async () => {
    await googleSignInWithoutConsent("fail-gate@example.com");
    await supabase.pg.exec("drop table public.consent_events");
    const res = await agree(post("/api/auth/agree", { agreed: true }));
    expect(res.status).toBe(503);
    await supabase.pg.exec(`
      create table if not exists public.consent_events (
        id bigint generated always as identity primary key,
        user_id uuid not null references auth.users on delete cascade,
        accepted_at timestamptz not null default now(),
        terms_version text not null,
        privacy_version text not null,
        method text not null check (method in ('email', 'google'))
      );
      create index if not exists consent_events_user_id_idx on public.consent_events (user_id);
      alter table public.consent_events enable row level security;
      revoke all on public.consent_events from public, anon, authenticated;
    `);
  });
});
