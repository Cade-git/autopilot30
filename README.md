# EasyLean

EasyLean is a mobile-first PWA. Next.js (App Router), TypeScript, Tailwind CSS. Personal data stays in `localStorage`. The server checks who has paid and builds the plans; it stores nothing. The package and storage keys stay `autopilot30` so existing installs keep their data.

## Run

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # production build (also type-checks)
npm test           # formulas, plan, swaps, streaks, groceries, paid access
```

The sales site (`/`) and the app are both responsive: a floating tab bar on phones and tablets, a side rail and two columns from 1024 px. The service worker only registers in production (`npm run build && npm start`).

## Free demo and paid access

"Try the free demo" loads one sample user on Day 7 of 30, from `app/api/demo`. It cannot build a personal plan. At the bottom of Progress, "Preview a plan check-in" jumps the sample user to Day 16 with a flat weight, and "Reset demo data" starts over.

Everything personal needs a purchase:

1. `POST /api/checkout` opens Stripe Checkout and gives the browser a one-time code. Its hash travels with the purchase.
2. `GET /api/checkout/return` asks Stripe whether that purchase was paid and whether this browser made it, then sets a signed, HttpOnly access cookie.
3. `POST /api/plan` builds plans only for a browser holding that cookie. It is checked with Stripe again every hour, so a refund or dispute ends access. If Stripe is down, access holds for up to 7 days.

To test buying locally, copy `.env.example` to `.env.local`, set `ACCESS_SECRET`, and set `TEST_CHECKOUT=true`. That switch is ignored on Vercel and whenever a Stripe key is set. Use `http://localhost`, where browsers accept secure cookies.

## Where things are

| Path | What |
| --- | --- |
| `lib/config.ts` | App name, site URL, support email, price. The name is also in `public/manifest.json`. |
| `lib/calc.ts`, `lib/plan.ts`, `lib/portions.ts`, `lib/progress.ts`, `lib/groceries.ts`, `lib/checkin.ts` | All formulas and rules, free of React |
| `lib/data/` | 28 meals, 10 fast-food orders |
| `components/site/` | The sales site |
| `lib/store.tsx` | `AppProvider` / `useApp()`: all state changes |
| `lib/server/`, `app/api/` | Paid access, Stripe, request checks |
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

An approved change starts the next day, resizes portions and groceries from then on, and pauses check-ins for two weeks. "Not now" asks again after a week. The check-in shows when the app is opened; there are no push notifications.

## Going live with Stripe

Set `ACCESS_SECRET`, `STRIPE_SECRET_KEY` and `SITE_URL` on the host (see `.env.example`). Until all are set, the buy button says checkout isn't open and nobody is charged. Checkout charges `PRICE_USD` unless `STRIPE_PRICE_ID` is set.

- Run `npm run check:launch -- https://your-site.com` before selling. Put the host's settings in `.env.launch` (ignored by git). It checks the settings, Stripe and the live site without charging anyone.
- Every purchase gets a restore code. It is on Stripe's emailed receipt (turn on "Successful payments" under Stripe's customer email settings), on `/success`, and at `/restore`. It opens the purchase on up to 10 more devices. Plans and weigh-ins do not move between devices.
- With a restricted Stripe key, allow writing Checkout Sessions and PaymentIntents and reading Charges. Restore uses Stripe search, which is not offered to accounts in India.
- `/privacy` and `/terms` appear once `BUSINESS_NAME` and `SUPPORT_EMAIL` are set. They are drafts, not legal advice.
- `app/api/stripe/webhook/route.ts` verifies Stripe's signature but only acknowledges events. Record purchases there once there is a database.
- To change `ACCESS_SECRET`, put the old value in `ACCESS_SECRET_PREVIOUS` for a few weeks. If the old one leaked, leave that empty: buyers get back in with their restore code.
- Stripe test keys (`sk_test_`) are refused on the Vercel production site, because anyone can pay with a public test card. Use them on preview deployments, with a different `ACCESS_SECRET`.
- One purchase can make 30 plans. The count is kept in the payment's Stripe metadata, and refunds are checked on every new plan.
- A buyer who pays but closes the tab before returning gets access by pressing the buy button again in the same browser within 30 days. They are not charged twice.
- Rate limits need the visitor's address: automatic on Vercel, `CLIENT_IP_HEADER` elsewhere. They are per server instance. Add a firewall rule on the host for `/api/*`.

## Connecting Supabase (stubbed)

Implement `lib/storage/supabaseAdapter.ts` and change the `storage` constant in `lib/store.tsx`. The interface is synchronous, so keep `localStorage` as the cache and sync in the background.

## Differences from the blueprint

- **Egg McMuffin (f03) is flagged as pork.** It has Canadian bacon, so no-pork users don't see it.
- **Black Bean Burrito Bowl (m12) also fits dinner.** Otherwise vegetarians get the same dinner 30 days in a row with no swap.
- **Portions scale to the calorie target** (`lib/portions.ts`), in quarter servings, never landing below it. The blueprint used one serving of everything, which left many plans under the 1,350 / 1,600 kcal floor. A swapped meal is sized to the calories its slot was given. The ±75 kcal swap rule compares single servings.
- **Nobody gets a plan below a healthy weight** (BMI 18.5), and someone already at their goal gets maintenance calories instead of a deficit.
- **Every day meets the protein floor** (`lib/protein.ts`). Meals m25 to m28 were added because vegetarian plans could not reach it.
- The plan generator skips ahead when its rotation would put one meal twice on the same day.
- The goal line is drawn only when the goal is within 3 kg of the logged weights; otherwise it would flatten the trend. The goal is always in the legend.
- "Edit my stats" keeps the start date and past days, and re-plans from today on.
