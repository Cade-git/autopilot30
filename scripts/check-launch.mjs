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
await check("ACCESS_SECRET", () => (env.ACCESS_SECRET ?? "").length >= 32, "needs at least 32 random characters");
await check("STRIPE_SECRET_KEY", () => /^(sk|rk)_live_/.test(env.STRIPE_SECRET_KEY ?? ""), "needs a live key (sk_live_ or rk_live_)");
await check("SITE_URL", () => env.SITE_URL?.replace(/\/$/, "") === site && site.startsWith("https://"), "must be this site's https address");
await check("BUSINESS_NAME and SUPPORT_EMAIL", () => !!env.BUSINESS_NAME && !!env.SUPPORT_EMAIL, "needed for the privacy and terms pages");
await check("STRIPE_WEBHOOK_SECRET", () => /^whsec_/.test(env.STRIPE_WEBHOOK_SECRET ?? ""), "comes from the webhook endpoint in Stripe");
await check("TEST_CHECKOUT", () => env.TEST_CHECKOUT !== "true", "remove it");

console.log("\nStripe");
// Made-up ids: "not found" proves the key was allowed to look, and nothing is changed.
const allowed = async (path) => (await stripe(path, { method: "POST", body: new URLSearchParams({ "metadata[check]": "1" }) })).status === 404;
await check("key can read checkouts", async () => (await stripe("checkout/sessions?limit=1")).ok, "allow Checkout Sessions: write");
await check("key can update subscriptions", () => allowed("subscriptions/sub_launchcheck000"), "allow Subscriptions: write, or buyers get locked out");
await check("key can update customers", () => allowed("customers/cus_launchcheck000"), "allow Customers: write");
await check("key can search subscriptions", async () => (await stripe(`subscriptions/search?limit=1&query=${encodeURIComponent('metadata["product"]:"autopilot30"')}`)).ok, "restore codes need it (search does not work for accounts in India)");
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
await check("portal is locked", async () => (await post("/api/portal")).status === 404, "opens without a subscription");
await check("quiz is locked", async () => [303, 307].includes((await get("/onboarding")).status), "opens without paying");
await check("plans are locked", async () => (await post("/api/plan")).status === 402, "can be made without paying");
await check("demo", async () => (await get("/api/demo?today=2027-01-01")).status === 200, "does not load");
await check("privacy and terms", async () => (await get("/privacy")).status === 200 && (await get("/terms")).status === 200, "set BUSINESS_NAME and SUPPORT_EMAIL on the host");
await check("checkout opens Stripe", async () => {
  const res = await post("/api/checkout");
  const { url = "" } = await res.json();
  if (res.status === 503) return "closed: check ACCESS_SECRET, STRIPE_SECRET_KEY, SITE_URL and both prices on the host, then redeploy";
  if (url.startsWith("/")) return "test purchases are on: remove TEST_CHECKOUT";
  return new URL(url).protocol === "https:";
}, "failed");

console.log(failed ? `\n${failed} to fix.` : "\nReady. Now subscribe once for real, restore it on a second device, cancel in the app, and refund yourself.");
process.exit(failed ? 1 : 0);
