# Autopilot30

30-Day Lazy Fat-Loss Autopilot: a mobile-first PWA. Next.js (App Router), TypeScript, Tailwind CSS. All user data lives in `localStorage`; there is no backend yet.

## Run

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # production build (also type-checks)
npm test           # formulas, plan, swaps, streaks, groceries
```

Design for 390 × 844. Above 480 px wide the app sits in a centered 430 px column. The service worker only registers in production (`npm run build && npm start`).

## Demo mode

On by default. Set `NEXT_PUBLIC_DEMO_MODE=false` **at build time** to turn on the redirects that send visitors without access to `/`. "Try Interactive Demo" loads a sample user on Day 7 of 30; "Reset demo data" is at the bottom of Progress.

## Where things are

| Path | What |
| --- | --- |
| `lib/config.ts` | App name, price, demo flag. The name is also in `public/manifest.json`. |
| `lib/calc.ts`, `lib/plan.ts`, `lib/portions.ts`, `lib/progress.ts`, `lib/groceries.ts` | All formulas and rules, free of React |
| `lib/data/` | 24 meals, 10 fast-food orders |
| `lib/store.tsx` | `AppProvider` / `useApp()`: all state changes |
| `lib/storage/` | `StorageAdapter` interface and implementations |

## Connecting Stripe (stubbed)

1. `app/api/checkout/route.ts`: create a Checkout Session and return its `url`. The client already follows it.
2. `app/api/stripe/webhook/route.ts`: verify the signature, record the purchase.
3. `app/success/page.tsx`: **currently grants access to anyone who opens it.** Verify the session server-side before calling `setAccess("paid")`.
4. Decide what the "Try Interactive Demo" button does in production. It sets `access = "demo"`, which the blueprint lets through the paywall, so a visitor could build a real plan for free.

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
