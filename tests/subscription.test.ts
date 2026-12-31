import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

let jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    set: (name: string, value: string, options?: { maxAge?: number }) => void (options?.maxAge === 0 ? jar.delete(name) : jar.set(name, value)),
    delete: (name: string) => void jar.delete(name),
  }),
  headers: async () => new Headers(),
}));
vi.mock("server-only", () => ({}));

import { GET as access } from "@/app/api/access/route";
import { POST as removeAccount } from "@/app/api/account/delete/route";
import { POST as signup } from "@/app/api/auth/signup/route";
import { POST as checkout } from "@/app/api/checkout/route";
import { GET as comeBack } from "@/app/api/checkout/return/route";
import { GET as read, POST as change } from "@/app/api/subscription/route";
import RefundsPage from "@/app/refunds/page";
import { SubscriptionCard } from "@/components/account/SubscriptionCard";
import { mailer, type EmailMessage } from "@/lib/server/email";
import { cancelText, dateRow, deleteWarning, FREE_PLAN, longDate, priceText, resubscribeText, STORES, type PaidSubscription, type SubscriptionView } from "@/lib/subscription";
import { AGREED } from "./agreed";
import { FakeStripe, nowSeconds, type FakeSub } from "./fakeStripe";
import { FakeSupabase, SUPABASE } from "./fakeSupabase";

const DAY = 86_400;
const source = (file: string) => readFileSync(path.resolve(import.meta.dirname, "..", file), "utf8");
const post = (body: unknown = {}, headers: Record<string, string> = {}) =>
  new Request("http://site.test/x", { method: "POST", body: JSON.stringify(body), headers: { host: "site.test", ...headers } });
const get = () => new Request("http://site.test/x");
const paid = async () => ((await (await access(get())).json()) as { paid: boolean }).paid;
const view = async () => (await (await read(get())).json()) as SubscriptionView;
const paidView = async () => {
  const v = await view();
  if (v.kind !== "paid") throw new Error("Not a paid subscription");
  return v;
};
const act = async (action: string, more: object = {}) => {
  const res = await change(post({ action, ...more }));
  return { status: res.status, ...((await res.json()) as { subscription?: SubscriptionView; emailed?: boolean; error?: string }) };
};
const join = async () => expect((await signup(post({ ...AGREED, email: "a@example.com", password: "long enough" }))).status).toBe(200);
const sql = (text: string) => supabase.pg.exec(text);

let stripe: FakeStripe;
let supabase: FakeSupabase;
const subscribe = async (plan = "yearly") => {
  await checkout(post({ interval: plan }));
  const sub = stripe.pay();
  await comeBack(get());
  return sub;
};
const endOf = (sub: FakeSub) => new Date(sub.items.data[0].current_period_end * 1000).toISOString();

beforeAll(async () => { supabase = await FakeSupabase.start(); });
beforeEach(async () => {
  jar = new Map();
  await supabase.clear();
  stripe = new FakeStripe();
  vi.stubGlobal("fetch", vi.fn((url: string, init: RequestInit) => (String(url).startsWith(SUPABASE) ? supabase : stripe).fetch(url, init)));
  for (const [k, v] of Object.entries({
    SUPABASE_URL: SUPABASE, SUPABASE_SECRET_KEY: "sb_secret_x", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x", STRIPE_SECRET_KEY: "sk_test_x",
    STRIPE_PRICE_YEARLY: "price_year", STRIPE_PRICE_MONTHLY: "price_month", SITE_URL: "https://real.example", TEST_CHECKOUT: "",
    NEXT_PUBLIC_PAYWALL_ENABLED: "true",
  })) vi.stubEnv(k, v);
});
afterEach(() => { mailer.send = null; vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("the free plan", () => {
  it("has nothing to cancel, with the paywall on or off", async () => {
    await join();
    for (const flag of ["true", "false"]) {
      vi.stubEnv("NEXT_PUBLIC_PAYWALL_ENABLED", flag);
      expect(await view()).toEqual({ kind: "free", ended: false });
      expect(await act("cancel")).toMatchObject({ status: 200, subscription: { kind: "free" }, emailed: false });
    }
    expect(stripe.sent).toHaveLength(0);
  });

  it("says so in the exact words, with a refund link and no cancel button", () => {
    vi.stubEnv("NEXT_PUBLIC_PAYWALL_ENABLED", "false");
    const html = renderToStaticMarkup(createElement(SubscriptionCard, { offline: true })).replaceAll("&#x27;", "'");
    expect(FREE_PLAN).toBe("You're on the free plan. There's nothing to cancel.");
    expect(html).toContain(FREE_PLAN);
    expect(html).toContain('href="/refunds"');
    expect(html).toContain("mailto:support@easylean.app");
    expect(html).not.toContain("<button");
  });

  it("is only for the signed-in person, from our own site", async () => {
    expect((await read(get())).status).toBe(401);
    expect((await act("cancel")).status).toBe(401);
    await join();
    expect((await act("refund")).status).toBe(400);
    expect((await change(post({ action: "cancel" }, { "sec-fetch-site": "cross-site" }))).status).toBe(403);
  });
});

describe("a paid subscription", () => {
  it("shows its plan, price and renewal date", async () => {
    await join();
    const sub = await subscribe();
    expect(await view()).toEqual({
      kind: "paid", plan: "yearly", price: "$39.99 a year", renewsOn: endOf(sub), endsOn: null,
      paymentFailed: false, canChange: true, canManage: true, store: null, endsWithAccount: true,
    });
    Object.assign(sub.items.data[0].price, { unit_amount: 2999, currency: "usd" });
    expect((await paidView()).price).toBe("$29.99 a year"); // what they really pay
    expect(priceText("monthly")).toBe("$12.99 a month");
  });

  it("can still be canceled while the paywall is off", async () => {
    await join();
    await subscribe();
    vi.stubEnv("NEXT_PUBLIC_PAYWALL_ENABLED", "false");
    expect((await view()).kind).toBe("paid");
    expect((await act("cancel")).status).toBe(200);
  });

  it("shows our last copy when the processor is down, and doesn't pretend to cancel", async () => {
    await join();
    await subscribe();
    stripe.down = true;
    expect(await paidView()).toMatchObject({ endsOn: null });
    expect(await act("cancel")).toEqual({ status: 502, error: "billing_failed" });
    stripe.down = false;
    expect(await paidView()).toMatchObject({ endsOn: null });
  });
});

describe("canceling", () => {
  it("stops the renewal, keeps the paid time and can be repeated", async () => {
    await join();
    const sub = await subscribe();
    const first = await act("cancel");
    expect(first).toMatchObject({ status: 200, subscription: { kind: "paid", endsOn: endOf(sub), renewsOn: null } });
    expect(sub).toMatchObject({ status: "active", cancel_at_period_end: true });
    expect(await paid()).toBe(true);
    const changes = () => stripe.sent.filter((s) => s.method === "POST" && s.path === `subscriptions/${sub.id}`).length;
    expect(changes()).toBe(1);
    expect(await act("cancel")).toMatchObject({ status: 200, subscription: { endsOn: endOf(sub) } });
    expect(changes()).toBe(1);
  });

  it("ends access when the paid period is over, even if no webhook arrives and the processor is down", async () => {
    await join();
    const sub = await subscribe("monthly");
    sub.items.data[0].current_period_end = nowSeconds() + 3 * DAY;
    await act("cancel");
    stripe.down = true;
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(sub.items.data[0].current_period_end * 1000 - 60_000);
    await sql("update public.subscriptions set checked_at = now()");
    expect(await paid()).toBe(true);
    vi.setSystemTime(sub.items.data[0].current_period_end * 1000 + 1000);
    expect(await paid()).toBe(false);
    expect(await view()).toEqual({ kind: "free", ended: true });
  });

  it("can be taken back before the end, and not after", async () => {
    await join();
    const sub = await subscribe();
    await act("cancel");
    expect(await act("resume")).toMatchObject({ status: 200, subscription: { endsOn: null, renewsOn: endOf(sub) }, emailed: false });
    expect(sub.cancel_at_period_end).toBe(false);
    await act("cancel");
    sub.status = "canceled";
    expect(await act("resume")).toMatchObject({ status: 200, subscription: { kind: "free", ended: true } });
  });

  it("ends at once when the last payment failed, so the open bill is not collected", async () => {
    await join();
    const sub = await subscribe();
    sub.status = "past_due";
    expect(await paidView()).toMatchObject({ paymentFailed: true });
    expect(await act("cancel")).toMatchObject({ status: 200, subscription: { kind: "free", ended: true } });
    expect(sub.status).toBe("canceled");
  });

  it("stops every subscription of the account", async () => {
    await join();
    const sub = await subscribe();
    const other = stripe.addSub({ customer: sub.customer });
    await act("cancel");
    expect([sub, other].map((s) => s.cancel_at_period_end)).toEqual([true, true]);
  });

  it("works with the stand-in provider, without any processor", async () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    vi.stubEnv("TEST_CHECKOUT", "true");
    await join();
    await checkout(post({ interval: "monthly" }));
    const { renewsOn } = await paidView();
    expect(Date.parse(renewsOn!)).toBeGreaterThan(Date.now() + 27 * DAY * 1000);
    expect(await act("cancel")).toMatchObject({ status: 200, subscription: { endsOn: renewsOn } });
    expect(await paid()).toBe(true);
    expect(await act("resume")).toMatchObject({ subscription: { endsOn: null } });
    await act("cancel");
    await sql("update public.subscriptions set cancels_at = now() - interval '1 minute'");
    expect(await paid()).toBe(false);
  });
});

describe("the confirmation email", () => {
  it("goes out once per cancel, with the date where the person lives", async () => {
    const sent: EmailMessage[] = [];
    mailer.send = async (m) => void sent.push(m);
    await join();
    const sub = await subscribe();
    expect(await act("cancel", { timeZone: "America/Chicago" })).toMatchObject({ emailed: true });
    expect(await act("cancel")).toMatchObject({ emailed: false });
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe("a@example.com");
    expect(sent[0].text).toContain(`You'll keep access until ${longDate(endOf(sub), "America/Chicago")}.`);
    expect(sent[0].text).toContain("You won't be charged again.");
  });

  it("is never claimed when nothing was sent, and a failed one doesn't undo the cancel", async () => {
    await join();
    const sub = await subscribe();
    expect(await act("cancel", { timeZone: "nowhere" })).toMatchObject({ status: 200, emailed: false });
    await act("resume");
    mailer.send = async () => { throw new Error("down"); };
    expect(await act("cancel")).toMatchObject({ status: 200, emailed: false });
    expect(sub.cancel_at_period_end).toBe(true);
  });
});

describe("app store subscriptions", () => {
  it.each(["apple", "google"] as const)("sends %s subscribers to the store and never cancels for them", async (store) => {
    await join();
    await sql(`update public.subscriptions set billing_provider = '${store}', status = 'active', plan_interval = 'monthly', current_period_end = now() + interval '9 days', checked_at = now()`);
    expect(await paid()).toBe(true);
    expect(await paidView()).toMatchObject({ store, price: null, canChange: false, canManage: false, endsWithAccount: false });
    for (const action of ["cancel", "resume"]) expect(await act(action)).toEqual({ status: 409, error: "use_store" });
    expect(await paidView()).toMatchObject({ endsOn: null });
    expect(deleteWarning(await view())).toContain(`Deleting your account doesn't cancel your subscription. Cancel it in ${STORES[store].name}'s subscription settings first`);
    expect((await removeAccount(post({ confirm: "DELETE" }))).status).toBe(200);
    expect(stripe.sent).toHaveLength(0);
  });

  it("links to each store's own page", () => {
    expect(STORES.apple.url).toBe("https://apps.apple.com/account/subscriptions");
    expect(STORES.google.url).toBe("https://play.google.com/store/account/subscriptions");
  });
});

describe("the words", () => {
  const sub: PaidSubscription = {
    kind: "paid", plan: "yearly", price: "$39.99 a year", renewsOn: "2027-03-03T18:00:00Z", endsOn: null,
    paymentFailed: false, canChange: true, canManage: true, store: null, endsWithAccount: true,
  };
  const canceled = { ...sub, renewsOn: null, endsOn: sub.renewsOn };

  it("say when access ends and what resubscribing costs", () => {
    expect(cancelText(sub)).toBe("You'll keep access until March 3, 2027. You won't be charged again.");
    expect(dateRow(sub)).toEqual(["Renews on", "March 3, 2027"]);
    expect(dateRow(canceled)).toEqual(["Ends on", "March 3, 2027"]);
    expect(resubscribeText(canceled)).toBe("Your yearly plan will renew on March 3, 2027 for $39.99 a year and keep renewing until you cancel.");
  });

  it("warn before deleting an account", () => {
    expect(deleteWarning({ kind: "free", ended: false })).toBe("");
    expect(deleteWarning(sub)).toBe(" Your subscription ends now, and the time you've paid for is lost.");
    expect(deleteWarning(null)).toContain("cancel it first");
  });

  it("put Cancel on Settings itself: one tap there, one to confirm", () => {
    expect(source("app/settings/page.tsx")).toMatch(/<SettingsGroup title="Subscription"[^>]*>\s*<SubscriptionCard/);
    const card = source("components/account/SubscriptionCard.tsx");
    expect(card).toContain(`onClick={() => ask("cancel")} className={actionRow}>Cancel subscription</button>`);
    expect(card).toContain("Keep my plan");
    expect(card.match(/<Sheet /g)).toHaveLength(1);
  });
});

describe("wording from Legal", () => {
  it("keeps the Refunds page exact while the paywall is off", () => {
    vi.stubEnv("NEXT_PUBLIC_PAYWALL_ENABLED", "false");
    const words = () => renderToStaticMarkup(RefundsPage()).replace(/<[^>]+>/g, "").replaceAll("&#x27;", "'");
    const html = words();
    expect(html).toContain("EasyLean is free to use, and paid subscriptions aren't on sale, so there is no subscription to cancel. If paid subscriptions are offered later, this page will explain how to cancel. A subscription bought on the website would be canceled in EasyLean Settings or Account, through Stripe's billing page. A subscription bought in an app store would be canceled in that store's subscription settings. You can write to support@easylean.app with a billing question.");
    vi.stubEnv("NEXT_PUBLIC_PAYWALL_ENABLED", "true");
    const on = words();
    expect(on).toContain("tap Cancel subscription, then confirm. You'll keep EasyLean access");
    expect(on).toContain("write to support@easylean.app within 14 days after that charge. EasyLean will refund that charge.");
  });

  it("promises no steady gain, and asks who it's not for first", () => {
    const quiz = source("components/onboarding/Onboarding.tsx");
    expect(quiz).toContain("We&apos;ll plan bigger portions for your goal to gain weight.");
    expect(quiz).not.toContain("gain steadily");
    const faq = source("components/site/Close.tsx");
    expect(faq).toMatch(/const FAQ: \[string, string\]\[\] = \[\s*\["Who is it not for\?"/);
    expect(faq).toContain("EasyLean is free right now. Create a free account with no credit card.");
  });

  it("calls none of the added meals vegan and puts no Parmesan in them", () => {
    const { meals } = JSON.parse(source("lib/server/librarySeed.json")) as { meals: { id: string }[] };
    const added = meals.filter((m) => m.id >= "el225" && m.id <= "el238");
    expect(added).toHaveLength(14);
    const text = JSON.stringify(added) + source("supabase/migrations/114_vegetarian_meals.sql");
    expect(text).not.toMatch(/vegan|parmesan/i);
    expect(text).toContain("vegetarian hard cheese");
  });
});
