# Billing: how it fits together, and how to plug in a processor

Nothing outside `lib/server/` knows who takes the payments. Settings, Account, canceling, access and account deletion all go through one interface.

| File | What it does |
|---|---|
| `lib/server/billingProvider.ts` | `BillingProvider`, the interface, and `billingProvider(account)`, which picks the right one |
| `lib/server/subscription.ts` | Reads, cancels and resubscribes, saves the result, sends the confirmation email |
| `app/api/subscription/route.ts` | `GET` the subscription, `POST { "action": "cancel" \| "resume" }` |
| `lib/subscription.ts` | What the screen gets, and every sentence about canceling |
| `components/account/SubscriptionCard.tsx` | The card on Settings and Account |
| `lib/server/email.ts` | The email hook |

## Providers today

- **pretend**: the stand-in. Used with `TEST_CHECKOUT=true` on a developer's computer. It charges nobody and is off on Vercel.
- **stripe**: the Stripe calls the app already had. Asleep until `STRIPE_SECRET_KEY` is set.
- **appStore**: Apple and Google Play. It can't cancel, on purpose: people get a link to the store's own settings.

## Adding a processor

1. Write an object with the `BillingProvider` functions. `cancel` must stop all future charges, be safe to repeat, and throw if it didn't work.
2. Return it from `billingProvider(account)`.
3. Starting a purchase is still Stripe's (`app/api/checkout/route.ts`), and so are the webhook and the `stripe_…` columns. A different processor needs its own version of those.

## Adding an app store

1. Run `supabase/migrations/115_billing_provider.sql`. Without it nobody counts as a store subscriber, and everything else works.
2. The store's server notifications have to write `billing_provider`, `status`, `plan_interval`, the period dates, `cancels_at` and `checked_at`. A copy older than 7 days stops counting, so write `checked_at` at least that often.
3. Clear `billing_provider` when the store subscription is over, so the person can subscribe on the website.

## Connecting email

Set `mailer.send` in `lib/server/email.ts`. Until then no confirmation email goes out, and the screen doesn't say that one did. **Connect it before turning the paywall on.**

## Rules the flow keeps

- Two taps from Settings: **Cancel subscription**, then confirm. No call, chat, survey or save offer.
- The confirm screen shows the date access ends.
- Access ends on that date even if no webhook arrives.
- If the last payment failed, there is no paid time left, so canceling ends the subscription at once and stops the open bill.
