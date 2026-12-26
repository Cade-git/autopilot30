// Checks that a deployment is ready to sell. It never charges anyone and prints no secrets.
//   node --env-file=.env.launch scripts/check-launch.mjs https://your-site.com
// .env.launch holds the same values as the host and is ignored by git.
const site = process.argv[2]?.replace(/\/$/, "");
if (!site) {
  console.error("Usage: node --env-file=.env.launch scripts/check-launch.mjs https://your-site.com");
  process.exit(1);
}
const env = process.env;
let failed = 0;
async function check(name, test, fix) {
  let problem;
  try {
    const result = await test();
    problem = result === true ? null : typeof result === "string" ? result : fix;
  } catch (error) {
    problem = `${fix} (${error.message})`;
  }
  if (problem) failed++;
  console.log(`${problem ? "FIX " : "ok  "} ${name}${problem ? `: ${problem}` : ""}`);
}
const get = (path, init = {}) => fetch(site + path, { redirect: "manual", signal: AbortSignal.timeout(15_000), ...init });
const post = (path) => get(path, { method: "POST", headers: { Origin: site, "Content-Type": "application/json" }, body: "{}" });
const stripe = (path, init = {}) =>
  fetch(`https://api.stripe.com/v1/${path}`, { ...init, headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}` }, signal: AbortSignal.timeout(15_000) });

console.log("Settings");
await check("STRIPE_SECRET_KEY", () => /^(sk|rk)_live_/.test(env.STRIPE_SECRET_KEY ?? ""), "needs a live key (sk_live_ or rk_live_)");
await check("SITE_URL", () => env.SITE_URL?.replace(/\/$/, "") === site && site.startsWith("https://"), "must be this site's https address");
await check("BUSINESS_NAME and SUPPORT_EMAIL", () => !!env.BUSINESS_NAME && !!env.SUPPORT_EMAIL, "needed for the privacy and terms pages");
await check("STRIPE_WEBHOOK_SECRET", () => /^whsec_/.test(env.STRIPE_WEBHOOK_SECRET ?? ""), "comes from the webhook endpoint in Stripe");
await check("SUPABASE_URL", () => /^https:\/\/\S+$/.test(env.SUPABASE_URL ?? ""), "comes from the Supabase project settings");
await check("SUPABASE_PUBLISHABLE_KEY", () => /^sb_publishable_/.test(env.SUPABASE_PUBLISHABLE_KEY ?? ""), "needs the publishable key (sb_publishable_)");
await check("SUPABASE_SECRET_KEY", () => /^sb_secret_/.test(env.SUPABASE_SECRET_KEY ?? ""), "needs a secret key (sb_secret_)");
await check("TEST_CHECKOUT", () => env.TEST_CHECKOUT !== "true", "remove it");

console.log("\nSupabase");
const supabase = (path, init = {}, key = env.SUPABASE_SECRET_KEY) =>
  fetch(env.SUPABASE_URL + path, { ...init, headers: { apikey: key, "Content-Type": "application/json" }, signal: AbortSignal.timeout(15_000) });
const lookUp = { method: "POST", body: JSON.stringify({ p_user: "00000000-0000-0000-0000-000000000000" }) };
await check("database is set up", async () => (await supabase("/rest/v1/rpc/get_subscription", lookUp)).ok, "run supabase/migrations/001_easylean_init.sql");
await check("database is closed to strangers", async () => (await supabase("/rest/v1/rpc/get_subscription", lookUp, env.SUPABASE_PUBLISHABLE_KEY)).status === 401, "the publishable key may not run server functions");
await check("Google sign-in", async () => (await (await supabase("/auth/v1/settings")).json()).external?.google === true, "is off, so the button is hidden: add the Google provider");
await check("new accounts", async () => (await (await supabase("/auth/v1/settings")).json()).disable_signup === false, "sign-ups are switched off");

console.log("\nStripe");
// Made-up ids: "not found" proves the key was allowed to look, and nothing is changed.
const allowed = async (path) => (await stripe(path, { method: "POST", body: new URLSearchParams({ "metadata[check]": "1" }) })).status === 404;
await check("key can read checkouts", async () => (await stripe("checkout/sessions?limit=1")).ok, "allow Checkout Sessions: write");
await check("key can update subscriptions", () => allowed("subscriptions/sub_launchcheck000"), "allow Subscriptions: write, or buyers get locked out");
await check("key can update customers", () => allowed("customers/cus_launchcheck000"), "allow Customers: write");
for (const [name, amount, interval] of [["STRIPE_PRICE_YEARLY", 3999, "year"], ["STRIPE_PRICE_MONTHLY", 1299, "month"]]) {
  await check(name, async () => {
    if (!env[name]) return "is not set";
    const p = await (await stripe(`prices/${env[name]}`)).json();
    if (p.error) return "was not found, or the key may not read Prices";
    const right = p.active && p.livemode && p.currency === "usd" && p.unit_amount === amount && p.recurring?.interval === interval && p.recurring.interval_count === 1;
    return right || `should be live, active, and ${amount / 100} USD every ${interval}`;
  }, "could not be read");
}
await check("customers can cancel", async () => {
  const res = await stripe("billing_portal/configurations?is_default=true&active=true&limit=1");
  if (!res.ok) return "allow Customer portal: write";
  const [config] = (await res.json()).data;
  const f = config?.features;
  return !!f?.subscription_cancel.enabled && f.subscription_cancel.mode === "at_period_end" && f.payment_method_update.enabled;
}, "in Stripe's customer portal settings, turn on cancelling (at the end of the billing period) and updating the payment method, then save");

console.log("\nSite");
await check("home page", async () => (await get("/")).status === 200, "does not open");
await check("script policy", async () => (await get("/")).headers.get("content-security-policy")?.includes("nonce-") ?? false, "missing security headers");
await check("prices shown", async () => {
  const html = await (await get("/")).text();
  const text = html.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<[^>]*>/g, "");
  if (/\$24\b|no subscription|one-time payment/i.test(text)) return "the page still offers the old one-time price";
  return text.includes("39.99") && text.includes("12.99");
}, "the page should show 39.99 and 12.99");
await check("webhook is on", async () => (await post("/api/stripe/webhook")).status === 400, "set STRIPE_WEBHOOK_SECRET on the host");
await check("portal is locked", async () => (await post("/api/portal")).status === 401, "opens without signing in");
await check("quiz is locked", async () => [303, 307].includes((await get("/onboarding")).status), "opens without paying");
await check("plans are locked", async () => (await post("/api/plan")).status === 402, "can be made without paying");
await check("demo", async () => (await get("/api/demo?today=2027-01-01")).status === 200, "does not load");
await check("privacy and terms", async () => (await get("/privacy")).status === 200 && (await get("/terms")).status === 200, "set BUSINESS_NAME and SUPPORT_EMAIL on the host");
await check("logs are locked", async () => (await post("/api/sync")).status === 401, "open without signing in");
await check("checkout asks for an account", async () => {
  const res = await post("/api/checkout");
  const { url = "" } = await res.json();
  if (res.status === 503) return "closed: check STRIPE_SECRET_KEY, SITE_URL, both prices and the Supabase settings on the host, then redeploy";
  return url === "/login?next=yearly";
}, "failed");

console.log(failed ? `\n${failed} to fix.` : "\nReady. Now sign up and subscribe once for real, sign in on a second device, reset the password, cancel in the app, and refund yourself.");
process.exit(failed ? 1 : 0);
