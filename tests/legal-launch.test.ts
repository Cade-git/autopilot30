import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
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

import ConsumerHealthDataPage from "@/app/consumer-health-data/page";
import PrivacyPage from "@/app/privacy/page";
import RefundsPage from "@/app/refunds/page";
import TermsPage from "@/app/terms/page";
import { GET as callback } from "@/app/api/auth/callback/route";
import { GET as google } from "@/app/api/auth/google/route";
import { POST as signup } from "@/app/api/auth/signup/route";
import { POST as parseRecipe } from "@/app/api/recipes/parse/route";
import { isShowReviewsEnabled } from "@/lib/flags";
import { PRIVACY_VERSION, TERMS_VERSION } from "@/lib/legalVersions";
import { ESTIMATED_MACROS_NOTE } from "@/lib/logic/customRecipes";
import { fetchImportStatus } from "@/lib/recipeImport";
import { isRecipePhotoPublicEnabled, isRecipeVideoPublicEnabled } from "@/lib/recipePhoto";
import { recipeAiEnabled } from "@/lib/server/recipeAiConfig";
import { CONSENT_COOKIE } from "@/lib/server/consent";
import { proxy } from "@/proxy";
import sitemap from "@/app/sitemap";
import { PRIVACY_MARKDOWN } from "@/app/privacy/content";
import { TERMS_MARKDOWN } from "@/app/terms/content";
import { CONSUMER_HEALTH_DATA_MARKDOWN } from "@/app/consumer-health-data/content";
import { FakeSupabase, SUPABASE } from "./fakeSupabase";
import { AGREED } from "./agreed";
import { CONSENT_VERSION } from "@/lib/consentVersion";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
const text = (node: React.ReactNode) =>
  renderToStaticMarkup(node).replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ");
const post = (pathName: string, body: unknown = {}) =>
  new Request(`http://site.test${pathName}`, { method: "POST", body: JSON.stringify(body), headers: { host: "site.test", "Content-Type": "application/json" } });
const get = (pathName: string) => new Request(`http://site.test${pathName}`);

describe("legal launch pages", () => {
  beforeEach(() => {
    vi.stubEnv("BUSINESS_NAME", "EasyLean");
    vi.stubEnv("SUPPORT_EMAIL", "support@easylean.app");
    vi.stubEnv("NEXT_PUBLIC_PAYWALL_ENABLED", "");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("puts the approved Terms phrases on /terms and drops browsewrap", () => {
    const terms = text(TermsPage());
    expect(terms).toContain("By creating an account and checking the agreement box, you agree to these Terms and acknowledge the Privacy Policy at");
    expect(terms).toContain("If you do not agree, do not create an account and do not use the Service.");
    expect(read("app/terms/terms.md")).toContain("By creating an account and checking the agreement box, you agree to these Terms and acknowledge the Privacy Policy at https://easylean.app/privacy. If you do not agree, do not create an account and do not use the Service. Questions about these Terms can be sent to support@easylean.app.");
    expect(terms).not.toContain("otherwise using");
    expect(terms).toContain("The Service is intended only for adults aged 18 or older. By using the Service, you represent that you are at least 18 years old and that you have the legal capacity to enter into these Terms. The Service will not create a plan for anyone younger than 18, and permission from a parent or guardian does not change this requirement. The Service also will not create a plan for anyone whose current weight is already below a healthy weight for their height (a body mass index under 18.5).");
    expect(terms).toContain("By checking the agreement box, you confirm that you meet these eligibility requirements.");
    expect(terms).toContain("Talk to a physician or other qualified health professional before starting a new diet or exercise routine, especially if you are 65 or older, are pregnant or breastfeeding, have a medical condition, take medication, or have or have had an eating disorder. Stop using the Service and seek medical help if you feel unwell.");
    expect(terms).not.toContain("18 to 80");
    expect(terms).not.toContain("older than 80");
    expect(terms).toContain("Wellness Information Only; Not Medical Advice; Food Safety; Exercise; No Guaranteed Results");
    expect(terms).toContain("They are not an allergy screening");
    expect(terms).toContain("Physical activity carries a risk of injury.");
    expect(terms).toContain("A review is featured only if you choose to allow it.");
    expect(terms).toContain("which is provided by the U.S. Department of Agriculture");
    expect(terms).not.toContain("which is in the public domain");
    expect(terms).toContain("If you believe content on the Service infringes your copyright, write to support@easylean.app");
    expect(terms).toContain("THIS LIMITATION APPLIES TO CLAIMS BASED ON NEGLIGENCE OR FAULT");
    expect(terms).toContain("US $100");
    expect(terms).toContain("the state and federal courts located in the State of Missouri");
    expect(terms).not.toMatch(/arbitration/i);
    expect(terms).toContain("we may ask you to agree to the updated Terms before you continue using the Service.");
    expect(terms).toContain("Questions about these Terms can be sent to EasyLean at");
    expect(terms).toContain("Last Updated: December 30, 2026");
    expect(TERMS_MARKDOWN.trim()).toBe(read("app/terms/terms.md").trim());
    expect(TERMS_VERSION).toBe("2026-12-30.1");
    expect(terms).toContain("Effective Date: December 30, 2026");
  });

  it("publishes /consumer-health-data and links it from /privacy", () => {
    const page = text(ConsumerHealthDataPage());
    expect(page).toContain("Consumer Health Data Privacy Policy");
    expect(page).toContain("EasyLean does not sell consumer health data.");
    expect(page).toContain("Effective Date: December 30, 2026");
    const privacyNode = PrivacyPage();
    const privacy = text(privacyNode);
    expect(privacy).toContain("If you are a Washington or Nevada consumer, also read the Consumer Health Data Privacy Policy at");
    expect(read("app/privacy/privacy.md")).toContain("If you are a Washington or Nevada consumer, also read the Consumer Health Data Privacy Policy at https://easylean.app/consumer-health-data.");
    expect(renderToStaticMarkup(privacyNode)).toContain('href="/consumer-health-data"');
    expect(PRIVACY_MARKDOWN.trim()).toBe(read("app/privacy/privacy.md").trim());
    expect(privacy).toContain("The Service is intended only for adults aged 18 or older and is not directed to anyone under 18.");
    expect(privacy).toContain("We do not knowingly collect personal information from anyone under 18.");
    expect(privacy).not.toContain("18 to 80");
    expect(CONSUMER_HEALTH_DATA_MARKDOWN.trim()).toBe(read("app/consumer-health-data/consumer-health-data.md").trim());
    expect(PRIVACY_VERSION).toBe("2026-12-30.1");
    expect(privacy).toContain("Effective Date: December 30, 2026");
    expect(privacy).toContain("the foods you have at home, the date you bought each one, and the date you froze it");
    expect(CONSUMER_HEALTH_DATA_MARKDOWN).toContain("purchase dates, and freeze dates");
    expect(CONSUMER_HEALTH_DATA_MARKDOWN).toContain("adjust targets and explain each change, which you can review and change in Settings");
    expect(CONSUMER_HEALTH_DATA_MARKDOWN).not.toContain("accept or decline");
    expect(read("app/privacy/privacy.md")).toContain("Last Updated: December 30, 2026");
    expect(sitemap().some((entry) => entry.url.endsWith("/consumer-health-data"))).toBe(true);
  });

  it("keeps /consumer-health-data public", async () => {
    const res = await proxy(new NextRequest("https://real.example/consumer-health-data"));
    expect(res.headers.get("location")).toBeNull();
    expect(res.status).toBe(200);
  });

  it("uses the free refunds wording while payments are off", () => {
    const refunds = text(RefundsPage());
    expect(refunds).toContain("A free account is not charged, so there is nothing to refund.");
    expect(refunds).toContain("If paid subscriptions are offered later, this page will state the refund window, what is refunded, and what happens to access.");
    expect(refunds).not.toContain("within 14 days after that charge");
  });

  it("uses the 14-day refund wording only when the paywall is on", () => {
    vi.stubEnv("NEXT_PUBLIC_PAYWALL_ENABLED", "true");
    const refunds = text(RefundsPage());
    expect(refunds).toContain("write to support@easylean.app within 14 days after that charge");
    expect(refunds).toContain("When a refund is issued, access to the paid subscription ends");
    expect(refunds).not.toContain("there is nothing to refund");
  });
});

describe("legal launch flags", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("keeps recipe photo reading on unless RECIPE_PHOTO_ENABLED is exactly false, and only for signed-in people", async () => {
    vi.stubEnv("RECIPE_PHOTO_ENABLED", "");
    vi.stubEnv("NEXT_PUBLIC_RECIPE_PHOTO_ENABLED", "");
    expect(recipeAiEnabled("photo")).toBe(true);
    expect(isRecipePhotoPublicEnabled()).toBe(true);
    vi.stubEnv("RECIPE_PHOTO_ENABLED", "false");
    vi.stubEnv("NEXT_PUBLIC_RECIPE_PHOTO_ENABLED", "false");
    expect(recipeAiEnabled("photo")).toBe(false);
    expect(isRecipePhotoPublicEnabled()).toBe(false);
    const photo = await parseRecipe(post("/api/recipes/parse", { imageBase64: "abc", mimeType: "image/jpeg" }));
    expect([401, 503]).toContain(photo.status);
    const pasted = await parseRecipe(post("/api/recipes/parse", { text: "Greek yogurt bowl\n1 cup yogurt" }));
    expect(pasted.status).toBe(200);
    expect((await pasted.json()).note).toBe(ESTIMATED_MACROS_NOTE);
    expect(read("components/meals/MyRecipes.tsx")).toContain("useImportStatus");
  });

  it("keeps recipe video reading off unless RECIPE_VIDEO_ENABLED is exactly true", () => {
    vi.stubEnv("RECIPE_VIDEO_ENABLED", "");
    vi.stubEnv("NEXT_PUBLIC_RECIPE_VIDEO_ENABLED", "");
    expect(recipeAiEnabled("video")).toBe(false);
    expect(isRecipeVideoPublicEnabled()).toBe(false);
    vi.stubEnv("RECIPE_VIDEO_ENABLED", "true");
    vi.stubEnv("NEXT_PUBLIC_RECIPE_VIDEO_ENABLED", "true");
    expect(recipeAiEnabled("video")).toBe(true);
    expect(isRecipeVideoPublicEnabled()).toBe(true);
  });

  it("lets the public switches hide photo and video import, and never open them", async () => {
    const offered = async (server: boolean, app: string) => {
      vi.stubEnv("NEXT_PUBLIC_RECIPE_PHOTO_ENABLED", app);
      vi.stubEnv("NEXT_PUBLIC_RECIPE_VIDEO_ENABLED", app);
      vi.stubGlobal("fetch", vi.fn(async () => Response.json({ link: { enabled: true }, photo: { enabled: server }, video: { enabled: server } })));
      const status = await fetchImportStatus();
      return [status?.photo.enabled, status?.video.enabled];
    };
    expect(await offered(true, "true")).toEqual([true, true]);
    expect(await offered(true, "false")).toEqual([false, false]);
    expect(await offered(false, "true")).toEqual([false, false]);
    vi.unstubAllGlobals();
  });

  it("hides public reviews unless NEXT_PUBLIC_SHOW_REVIEWS is exactly true", () => {
    vi.stubEnv("NEXT_PUBLIC_SHOW_REVIEWS", "");
    expect(isShowReviewsEnabled()).toBe(false);
    vi.stubEnv("NEXT_PUBLIC_SHOW_REVIEWS", "true");
    expect(isShowReviewsEnabled()).toBe(true);
    const site = ["app/page.tsx", "components/site/Hero.tsx", "components/site/Close.tsx", "components/site/Pricing.tsx"].map(read).join("\n");
    expect(site).not.toMatch(/testimonial|star rating|featured review/i);
    expect(read("components/review/FeatureShareCheckbox.tsx")).toContain("Share my review on our website");
  });
});

describe("consent events", () => {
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
    supabase.pg.query<{ user_id: string; terms_version: string; privacy_version: string; method: string }>(
      "select user_id, terms_version, privacy_version, method from public.consent_events order by id",
    );

  it("records email sign-up with the server Terms and Privacy versions", async () => {
    const res = await signup(post("/api/auth/signup", {
      ...AGREED,
      email: "consent@example.com",
      password: "long enough",
      terms_version: "client-forged",
      privacy_version: "client-forged",
    }));
    expect(res.status).toBe(200);
    const stored = (await rows()).rows;
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ terms_version: TERMS_VERSION, privacy_version: PRIVACY_VERSION, method: "email" });
    expect(stored[0].terms_version).not.toBe("client-forged");
  });

  it("carries Google sign-up consent in a signed cookie and writes the row on callback", async () => {
    const start = await google(get(`/api/auth/google?consent=1&consentVersion=${CONSENT_VERSION}`));
    expect(start.headers.get("location")).toContain(SUPABASE);
    expect(jar.get(CONSENT_COOKIE)).toBeTruthy();
    const code = await supabase.google("google-consent@example.com");
    expect((await callback(get(`/api/auth/callback?code=${code}`))).headers.get("location")).toBe("/login");
    const stored = (await rows()).rows;
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ terms_version: TERMS_VERSION, privacy_version: PRIVACY_VERSION, method: "google" });
    expect(jar.get(CONSENT_COOKIE)).toBeUndefined();
  });

  it("does not write a Google consent row when the agreement cookie is missing", async () => {
    await google(get("/api/auth/google"));
    const code = await supabase.google("google-signin@example.com");
    expect((await callback(get(`/api/auth/callback?code=${code}`))).headers.get("location")).toBe("/login");
    expect((await rows()).rows).toHaveLength(0);
  });

  it("refuses sign-up, and keeps no account, when the consent can't be stored", async () => {
    await supabase.pg.exec("drop table public.consent_events");
    const errors: unknown[] = [];
    const spy = vi.spyOn(console, "error").mockImplementation((message) => void errors.push(message));
    const res = await signup(post("/api/auth/signup", { ...AGREED, email: "missing-table@example.com", password: "long enough" }));
    expect(res.status).toBe(502);
    expect(supabase.users.size).toBe(0);
    expect(errors.length).toBeGreaterThan(0);
    spy.mockRestore();
    await supabase.pg.exec(read("supabase/migrations/093_consent_events.sql"));
    await supabase.pg.exec(read("supabase/migrations/096_consent_proof.sql"));
  });

  it("keeps consent rows closed to the browser roles", async () => {
    const sql = read("supabase/migrations/093_consent_events.sql");
    expect(sql).toContain("create table if not exists public.consent_events");
    expect(sql).toContain("enable row level security");
    expect(sql).toContain("revoke all on public.consent_events from public, anon, authenticated");
    expect(sql).not.toContain("create policy");
    await signup(post("/api/auth/signup", { ...AGREED, email: "rls@example.com", password: "long enough" }));
    await expect(supabase.as(null, "select * from public.consent_events")).rejects.toThrow(/permission denied/);
  });
});
