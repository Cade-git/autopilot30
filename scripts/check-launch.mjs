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
await check("TEST_CHECKOUT", () => env.TEST_CHECKOUT !== "true", "remove it");

console.log("\nStripe");
await check("key can read checkouts", async () => (await stripe("checkout/sessions?limit=1")).ok, "allow Checkout Sessions: write");
// Made-up ids: "not found" proves the key was allowed to look, and nothing is changed.
await check("key can read charges", async () => (await stripe("charges/ch_launchcheck000")).status === 404, "allow Charges: read, or buyers get locked out");
await check("key can update payments", async () =>
  (await stripe("payment_intents/pi_launchcheck000", { method: "POST", body: new URLSearchParams({ "metadata[check]": "1" }) })).status === 404,
"allow PaymentIntents: write, or the sharing limits don't work");
await check("key can search payments", async () => (await stripe(`payment_intents/search?limit=1&query=${encodeURIComponent('metadata["product"]:"autopilot30"')}`)).ok, "allow PaymentIntents: write (search does not work for accounts in India)");
if (env.STRIPE_PRICE_ID) {
  await check("price", async () => {
    const p = await (await stripe(`prices/${env.STRIPE_PRICE_ID}`)).json();
    if (p.error) return "STRIPE_PRICE_ID was not found";
    return p.active && p.type === "one_time" && p.currency === "usd" && p.unit_amount === 2400 ? true : "should be active, one-time, 24.00 USD like the site says";
  }, "could not be read");
}

console.log("\nSite");
await check("home page", async () => (await get("/")).status === 200, "does not open");
await check("script policy", async () => (await get("/")).headers.get("content-security-policy")?.includes("nonce-") ?? false, "missing security headers");
await check("quiz is locked", async () => [303, 307].includes((await get("/onboarding")).status), "opens without paying");
await check("plans are locked", async () => (await post("/api/plan")).status === 402, "can be made without paying");
await check("demo", async () => (await get("/api/demo?today=2027-01-01")).status === 200, "does not load");
await check("privacy and terms", async () => (await get("/privacy")).status === 200 && (await get("/terms")).status === 200, "set BUSINESS_NAME and SUPPORT_EMAIL on the host");
await check("checkout opens Stripe", async () => {
  const res = await post("/api/checkout");
  const { url = "" } = await res.json();
  if (res.status === 503) return "closed: check ACCESS_SECRET, STRIPE_SECRET_KEY and SITE_URL on the host, then redeploy";
  if (url.startsWith("/")) return "test purchases are on: remove TEST_CHECKOUT";
  return new URL(url).protocol === "https:";
}, "failed");

console.log(failed ? `\n${failed} to fix.` : "\nReady. Now make one real purchase, restore it on a second device, and refund it.");
process.exit(failed ? 1 : 0);
