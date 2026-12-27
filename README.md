# EasyLean

EasyLean is a mobile-first PWA. Next.js (App Router), TypeScript, Tailwind CSS. Accounts and everything people log are in Supabase; a copy on the device keeps the app fast and working offline. Stripe handles subscriptions. The package and storage keys stay `autopilot30` so existing installs keep their data.

## Run

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # production build (also type-checks)
npm test           # formulas, plan, swaps, streaks, groceries, paid access
```

The sales site (`/`) and the app are both responsive: a floating tab bar on phones and tablets, a side rail and two columns from 1024 px. The service worker only registers in production (`npm run build && npm start`).

## Sign-up, the app, and paid access

The sales site (`/`) sends people to **Log in** (`/signin`) or **Get Started** (`/onboarding`). Get Started opens the quiz, then a personalized Day-1 plan preview, then **Create Free Account** (`/signin?mode=signup`) while the paywall is off, or the Stripe paywall when `NEXT_PUBLIC_PAYWALL_ENABLED=true`. `/app` opens `/today`. `/login` still works and forwards to `/signin`, because checkout and Google return there.

The paywall is a feature flag. Leave `NEXT_PUBLIC_PAYWALL_ENABLED` unset (or anything other than `true`) and any signed-in account can use the full app. Set it to `true` to require a subscription again. Stripe routes, webhooks, and `/paywall` stay in the tree either way.

Everything personal needs an account. A subscription is required only while the paywall is on:

1. `POST /api/checkout` sends people without an account to `/login?next=yearly|monthly`, which carries on to Stripe Checkout after they sign up.
2. Stripe's webhooks and `GET /api/checkout/return` copy the subscription to the account. The copy is read again when it is older than 5 minutes, so a missed webhook heals itself.
3. `POST /api/plan` builds plans only for a subscribed account, 30 a month. The pre-paywall Day-1 preview is built on the device from the same formulas.

To test locally, copy `.env.example` to `.env.local`, fill in the three Supabase settings, and set `TEST_CHECKOUT=true`: subscribing is then free. That switch is ignored on Vercel and whenever a Stripe key is set. Use `http://localhost`, where browsers accept secure cookies.

## Accounts and syncing

Supabase Auth keeps the accounts and Postgres the data, through `@supabase/ssr` and `@supabase/supabase-js`. Both run on our server only. The sign-in is in HttpOnly cookies that page scripts cannot read, so the browser never talks to Supabase and the content policy in `proxy.ts` needs no exception for it. `proxy.ts` also renews the sign-in, which lasts an hour at a time.

| Table | What | Who may write |
| --- | --- | --- |
| `profiles` | Quiz answers, targets, the plan | its owner |
| `subscriptions` | Stripe ids, interval, status, period end | only our server, after asking Stripe |
| `daily_logs` | One row a day: meals eaten, swaps, steps, weight, water, workout | its owner |
| `grocery_checks` | One row a week | its owner |

Row level security (`auth.uid() = user_id`) shows a row to its owner and nobody else, and stops at once when that sign-in is ended. Daily data is saved as the signed-in person (`asPerson`), so those rules hold even if our own code has a mistake. The secret key (`asServer`) is for accounts and subscriptions; never give it a `NEXT_PUBLIC_` name.

Sign-up does not verify the email address. So the first "Continue with Google" on an address, and any password reset, retires the old password and signs out all other devices. Keep that if you change sign-in.

`lib/sync.ts` splits the app's state into small values (one meal, one day's water, one grocery check). Each syncs on its own: when two devices change the same value, the latest edit wins, whichever device syncs last, and everything else is kept. Recipes and reminder settings sync the same way. Devices sync when the app opens, comes back into view or goes online, and a second after each change. To save something new for each day, add it to `DailyLog`, `LOG_FIELDS`, `LOG_CHECKS`, and in a new migration to `daily_logs` and `sync_my_data_v2`.

Run `supabase/migrations/008_sync_everything.sql` **before** deploying this version. It only adds to the database, so the version already online keeps working. Until it has run, daily data still syncs, but recipes and reminder settings wait on the device.

`GET /api/export?format=json|csv` gives signed-in people everything the database holds about them. Grocery prices are in `lib/groceryPrices.ts` (typical US prices, an estimate). The goal date and pace badge are in `lib/progress.ts`.

The demo is a sample to look around in. Taps show on screen but are saved nowhere, and nothing of it reaches the database.

`/demo` (and `/?demo=1`) opens a hidden quiz demo on question 1. Answers build a personal 30-day plan on this device, the paywall can be skipped, and nothing is written to Supabase. `/film` (and `/?film=1`) opens the hidden Creator / Filming Mode on Day 12. Neither path is linked from the sales site.

For components: `useApp()` has `setWater(date, bottles)` and `setWorkout(date, done)`, saved in `state.logs[date]`.

Hearting a meal re-weights tomorrow onward so favorites show up about 3×–4× more often. After Day 30, or anytime from Settings → **Review & Adapt Next Month**, EasyLean previews calorie, protein, and step changes and can start Month N+1. Apply `supabase/migrations/005_cycle_adaptation.sql` so `cycleNumber` and `cycleStartDate` follow the account.

## Where things are

| Path | What |
| --- | --- |
| `lib/config.ts` | App name, site URL, support email, yearly and monthly prices. The name is also in `public/manifest.json`. |
| `lib/flags.ts` | `isPaywallEnabled()`: Stripe gating, off unless `NEXT_PUBLIC_PAYWALL_ENABLED=true`. |
| `lib/calc.ts`, `lib/plan.ts`, `lib/portions.ts`, `lib/progress.ts`, `lib/groceries.ts`, `lib/checkin.ts`, `lib/logic/` | All formulas and rules, free of React |
| `lib/data/` | 68 meals, 10 fast-food orders |
| `/` | Sales site |
| `/signin` | Log in and sign up |
| `/app` | Opens `/today` |
| `components/site/` | The sales site |
| `lib/store.tsx` | `AppProvider` / `useApp()`: all state changes |
| `lib/server/`, `app/api/` | Accounts, subscriptions, Stripe, Supabase, request checks |
| `lib/sync.ts`, `supabase/migrations/` | What is saved to the account, and the database |
| `proxy.ts`, `next.config.ts` | Script policy and security headers |
| `lib/storage/` | `StorageAdapter` interface and implementations |

## Colors

60% light gray (`canvas`), 30% white surfaces with near-black text (`ink`), 10% blue (`action`, `brand`) for actions and progress. Tokens are in `tailwind.config.ts`.

## Plan check-ins

`lib/checkin.ts` compares this week's average weight with last week's, from Day 15 on, when each week has at least 4 weigh-ins. It proposes one change and nothing happens until the user approves it:

| Last two weeks | Proposal |
| --- | --- |
| Flat (under 0.2 kg lost), 80%+ of meals and 70%+ of step days done | 100 fewer calories a day |
| The same, but that would go below 1,350 (women) or 1,600 (men) kcal | 1,500 more steps, up to 12,000 |
| The same, with steps at 12,000 too | No change; suggests a doctor or dietitian |
| Flat, plan not followed | No change; suggests one good week first |
| Losing more than 1% of body weight a week | 100 more calories a day |
| At or below the goal weight | Up to maintenance calories, to hold steady |

An approved change starts the next day, resizes portions and groceries from then on, and pauses check-ins for two weeks. "Not now" asks again after a week. The check-in shows when the app is opened, not as a notification.

## Reminders

`/api/cron/notifications` sends the morning summary (today's meals, calories and steps) and the other reminders that are due, by each person's own clock and settings. The timezone follows the phone whenever the app is opened. Needs `supabase/migrations/013_push_cron.sql`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` (`npx web-push generate-vapid-keys`), and a long random `CRON_SECRET`, which Vercel sends along by itself.

`vercel.json` holds one daily job per hour, because Vercel's free plan refuses anything more frequent and starts each job anywhere within its hour. So reminders arrive up to two hours late there, usually within one. On the Pro plan, replace them with one job, `*/5 * * * *`; nothing else changes. Runs that repeat, overlap or go missing are fine: each reminder is claimed in `notification_sends` before it goes out. A meal that is already ticked off, or a day without a plan, gets none.

## Creator links and payouts

Give each creator `https://<site>/r/<code>` (or `https://<site>/?ref=<code>`). A code has 2 to 32 letters, digits, `-` or `_`; capitals don't matter. The code stays in the visitor's `el_ref` cookie for 30 days, and the first link wins. When somebody makes an account, free or paid, by email or Google, the code is saved with it in `signup_attributions` (`011_signup_attribution.sql`), so the credit survives a change of device; `creator_signups` counts them per month. At checkout the account's code, or else the cookie's, goes into the metadata of the Stripe session and subscription as `creator_code`.

Run `supabase/migrations/009_creator_attributions.sql` before deploying. No payout rate is set: `share_bps` is the setting, in hundredths of a percent, one per creator. When you have decided:

```sql
insert into creators (code, name, share_bps) values ('<code>', '<name>', <100 per percent>);
```

`creator_attributions` gets one line per payment, refund and lost dispute, keyed by Stripe's id, so nothing counts twice. The `creator_payouts` view adds them up per creator and month (real payments only, before Stripe's fees). A new share applies to payments from then on. Links work without a line in `creators`; `owed_cents` stays empty until there is one. Nobody is paid automatically. All of it is closed to the app's users: open it in the Supabase dashboard.

## Security checks

`tests/security.test.ts` fails when a table lacks row level security, when a view or function is open to the wrong people, when a table people can reach works with an ended sign-in, when one person can read or change another's row, when an export holds somebody else's data, or when any route under `app/api` has no rate limit. New tables and routes are picked up by themselves; a new table with a `user_id` needs a row in that test's `person()`. Limits on signing in are counted in the database, the others in each server's memory, so they slow abuse rather than stop a large attack: add a rule in Vercel's firewall for that.

## Beta funnel

`funnel_events` (`012_funnel_events.sql`) counts `quiz_complete`, `plan_viewed`, `signup`, `day1_active` (logged something on the day of sign-up), `day2_return` and `day7_return` (opened the app on that day) and `share_clicked`. Days 1, 2 and 7 go by the person's own timezone. No outside trackers, IP addresses or devices; the demo is left out. Quiz and plan views come before the account, so they count once per device. In Supabase's SQL editor:

```sql
select * from funnel_daily;         -- per day (UTC)
select * from funnel_daily_by_ref;  -- per day and link
```

## Food search

`GET /api/foods/search?q=` and `GET /api/foods/barcode/<8-14 digits>` ask USDA and Open Food Facts at most once a day per question: answers are shared by all servers in `food_cache` (`supabase/migrations/010_food_cache.sql`). Requests to each are counted over all servers and stay under its limit; past that, people get what the other one and our own list have. **Set `USDA_FDC_API_KEY`** (free): without it USDA allows only 30 searches an hour. Show Open Food Facts' attribution next to its foods.

## Eating out

One flow for every meal that isn't in the plan: the Eating-Out Rescue (Meals) and the meal card's **Eating out?** list matching orders, and **Ate something else?** takes rough numbers. Logging either one rebalances the day.

`lib/rebalance.ts` fits the rest of today around a meal that wasn't planned. Only sizes change, between half and one and a half times the plan, and other days never do. In components: `useApp().logAteOut(date, { calories, proteinG, slot })`; `removeLoggedFood` or `toggleEaten` takes it back. Pass `log.extraFoods` to `dayPortions` and `computeDayMacros` wherever a day's sizes are shown.

## Setting up Supabase

1. Create a project just for this app and run `supabase/migrations/001_easylean_init.sql` in its SQL editor. It can also be added next to the tables of the first version (`accounts`, `entries`). Once the new version is live, those are unused and can be dropped with their functions.
2. Set `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_`) and `SUPABASE_SECRET_KEY` (`sb_secret_`) on the host. The usual `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` work too. Do the database first: without it nobody can sign in.
3. Authentication > URL Configuration: set the Site URL to the site's address, and add `<site>/api/auth/callback` to the redirect URLs, for the preview site too.
4. Authentication > Rate Limits: turn on IP address forwarding. Without it, all visitors share one limit and a busy hour locks people out.
5. Google: in Google Cloud, create an OAuth client with the callback address Supabase shows, and put its id and secret under Authentication > Providers > Google. The "Continue with Google" button appears by itself within a minute.
6. Password reset emails: set up your own email provider under Authentication > SMTP (Supabase's own only mails your team). In the "Reset password" template, make the link `{{ .SiteURL }}/reset?token={{ .TokenHash }}`.

Nobody has to confirm an email address, whatever that setting says.

## Going live with Stripe

1. In Stripe, create two recurring prices: $39.99 every year and $12.99 every month. Set `STRIPE_PRICE_YEARLY` and `STRIPE_PRICE_MONTHLY`.
2. Set `STRIPE_SECRET_KEY` and `SITE_URL` (see `.env.example`). Until all are set, the buy button says checkout isn't open and nobody is charged.
3. In Stripe's customer portal settings, turn on cancelling (at the end of the billing period) and updating the payment method, then save. The portal does not open until it has been saved once.
4. In Stripe's subscription settings, keep retries of failed payments to 2 weeks at most, cancel the subscription when all retries of a failed payment fail, and when a payment is disputed. In its email settings, turn on emails for successful payments, renewals and failed payments.
5. Add a webhook endpoint at `/api/stripe/webhook` for `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.payment_failed`, `invoice.paid`, `charge.refunded` and `charge.dispute.closed`, and set `STRIPE_WEBHOOK_SECRET`. The last three keep the creator ledger right.
6. On a preview deployment with Stripe test keys and test prices, sign up, subscribe with a test card (4242 4242 4242 4242), sign in on a second device, and cancel. Set `SITE_URL` to the preview's address there. Test keys are refused on the live site. The tests here use a stand-in for Stripe, which cannot notice everything the real one refuses.
7. Put the same settings in `.env.launch` (ignored by git) and run `npm run check:launch -- https://your-site.com`. It charges nobody.

| Endpoint | Body | Answer |
| --- | --- | --- |
| `POST /api/checkout` | `{ "interval": "yearly" }` or `{ "interval": "monthly" }`; yearly if empty | `{ url }` to send the buyer to |
| `POST /api/portal` | nothing, or `{ "cancel": true }` to open right on the cancel step | `{ url }` of Stripe's portal |

- Stripe decides who is subscribed. Its webhooks update the account at once; `refreshBilling` in `lib/server/billing.ts` also re-reads it when the copy is older than 5 minutes.
- A cancelled subscription keeps access until the paid period ends. A failed renewal keeps it for 7 days. A refund alone does not end a subscription: cancel it in Stripe too.
- People manage everything at `/account`: card, invoices, cancelling, signing out and deleting the account. Deleting ends the subscription first.
- With a restricted Stripe key, allow writing Checkout Sessions, Customers, Subscriptions and Customer portal, and reading Invoices, Charges and Refunds, and Disputes.
- `/privacy` and `/terms` appear once `BUSINESS_NAME` and `SUPPORT_EMAIL` are set. They are drafts, not legal advice.
- Stripe test keys (`sk_test_`) are refused on the Vercel production site, because anyone can pay with a public test card. Use them on preview deployments.
- One account can make 30 plans a month.
- Someone who pays but closes the tab before returning has access as soon as the webhook arrives, or when they next open the app. Pressing the buy button again does not charge them twice.
- Rate limits need the visitor's address: automatic on Vercel, `CLIENT_IP_HEADER` elsewhere. They are per server instance. Add a firewall rule on the host for `/api/*`.

## Differences from the blueprint

- **Egg McMuffin (f03) is flagged as pork.** It has Canadian bacon, so no-pork users don't see it.
- **Black Bean Burrito Bowl (m12) also fits dinner.** Otherwise vegetarians get the same dinner 30 days in a row with no swap.
- **Portions scale to the calorie target** (`lib/portions.ts`), in quarter servings, never landing below it. The blueprint used one serving of everything, which left many plans under the 1,350 / 1,600 kcal floor. A swapped meal is sized to the calories its slot was given. The ±75 kcal swap rule compares single servings.
- **Nobody gets a plan below a healthy weight** (BMI 18.5), and someone already at their goal gets maintenance calories instead of a deficit.
- **Every day meets the protein floor** (`lib/protein.ts`). Meals m25 to m28 were added because vegetarian plans could not reach it.
- The plan generator skips ahead when its rotation would put one meal twice on the same day.
- The goal line is drawn only when the goal is within 3 kg of the logged weights; otherwise it would flatten the trend. The goal is always in the legend.
- "Edit my stats" keeps the start date and past days, and re-plans from today on.
