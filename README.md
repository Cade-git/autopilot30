# Autopilot30

30-Day Lazy Fat-Loss Autopilot: a mobile-first PWA. Next.js (App Router), TypeScript, Tailwind CSS. All user data lives in `localStorage`; there is no backend yet.

## Run

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # production build (also type-checks)
npm test           # formulas, plan, swaps, streaks, groceries
```

The sales site (`/`) and the app are both responsive: a floating tab bar on phones and tablets, a side rail and two columns from 1024 px. The service worker only registers in production (`npm run build && npm start`).

## Demo mode

On by default. Set `NEXT_PUBLIC_DEMO_MODE=false` **at build time** to turn on the redirects that send visitors without access to `/`. "Try the free demo" loads a sample user on Day 7 of 30. At the bottom of Progress, "Preview a plan check-in" jumps the sample user to Day 16 with a flat weight, and "Reset demo data" starts over.

## Where things are

| Path | What |
| --- | --- |
| `lib/config.ts` | App name, price, demo flag. The name is also in `public/manifest.json`. |
| `lib/calc.ts`, `lib/plan.ts`, `lib/portions.ts`, `lib/progress.ts`, `lib/groceries.ts`, `lib/checkin.ts` | All formulas and rules, free of React |
| `lib/data/` | 24 meals, 10 fast-food orders |
| `components/site/` | The sales site |
| `lib/store.tsx` | `AppProvider` / `useApp()`: all state changes |
| `lib/storage/` | `StorageAdapter` interface and implementations |

## Colors

60% calm neutral (`canvas`), 30% white surfaces with ink and `pine`, 10% emerald (`action`, `brand`) for actions and progress. Tokens are in `tailwind.config.ts`.

## Plan check-ins

`lib/checkin.ts` compares this week's average weight with last week's, from Day 15 on, when each week has at least 4 weigh-ins. It proposes one change and nothing happens until the user approves it:

| Last two weeks | Proposal |
| --- | --- |
| Flat (under 0.2 kg lost), 80%+ of meals and 70%+ of step days done | 100 fewer calories a day |
| The same, but that would go below 1,350 (women) or 1,600 (men) kcal | 1,500 more steps, up to 12,000 |
| The same, with steps at 12,000 too | No change; suggests a doctor or dietitian |
| Flat, plan not followed | No change; suggests one good week first |
| Losing more than 1% of body weight a week | 100 more calories a day |

An approved change starts the next day, resizes portions and groceries from then on, and pauses check-ins for two weeks. "Not now" asks again after a week. The check-in shows when the app is opened; there are no push notifications.

## Connecting Stripe (stubbed)

1. `app/api/checkout/route.ts`: create a Checkout Session and return its `url`. The client already follows it.
2. `app/api/stripe/webhook/route.ts`: verify the signature, record the purchase.
3. `app/success/page.tsx`: **currently grants access to anyone who opens it.** Verify the session server-side before calling `setAccess("paid")`.
4. Decide what the "Try the free demo" button does in production. It sets `access = "demo"`, which the blueprint lets through the paywall, so a visitor could build a real plan for free.

Access is stored in the browser, so it can be edited by the user. Enforcing it needs accounts or a server check.

## Connecting Supabase (stubbed)

Implement `lib/storage/supabaseAdapter.ts` and change the `storage` constant in `lib/store.tsx`. The interface is synchronous, so keep `localStorage` as the cache and sync in the background.

## Differences from the blueprint

- **Egg McMuffin (f03) is flagged as pork.** It has Canadian bacon, so no-pork users don't see it.
- **Black Bean Burrito Bowl (m12) also fits dinner.** Otherwise vegetarians get the same dinner 30 days in a row with no swap.
- **Portions scale to the calorie target** (`lib/portions.ts`), in quarter servings, never landing below it. The blueprint used one serving of everything, which left many plans under the 1,350 / 1,600 kcal floor. A swapped meal is sized to the calories its slot was given. The ±75 kcal swap rule compares single servings.
- The plan generator skips ahead when its rotation would put one meal twice on the same day.
- The goal line is drawn only when the goal is within 3 kg of the logged weights; otherwise it would flatten the trend. The goal is always in the legend.
- "Edit my stats" keeps the start date and past days, and re-plans from today on.
