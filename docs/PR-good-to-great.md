Fixes from the good-to-great audit: [GREAT-AUDIT.md](GREAT-AUDIT.md) (IDs below are from that file).

**Please don't merge or deploy until the Tester and Legal have reviewed it.**

## What's fixed
Every Must (M1 to M22) and every Should except S3, which Legal asked to leave as it is.

- **Canceling (M22):** a Subscription card on Settings and Account shows the plan, price and renewal date. Free accounts see "You're on the free plan. There's nothing to cancel." Paid ones cancel in two taps: Cancel subscription, then confirm. The confirm screen shows the date access ends. No survey, no save offer. After canceling it says "Ends on [date]" and offers Resubscribe. App store subscribers get a link to Apple's or Google Play's own settings, because only the store can cancel. "Request a refund" is always there. It all sits behind one interface, so a processor can be plugged in later: [billing.md](billing.md).

- **Quiz:** 5 steps instead of 7. Continue stays on screen and says what is missing. "Foods to avoid" comes first. Phone Back works. People who want to gain get their own words. "Change my answers" on the plan.
- **"I ate something else":** resizes the other meals first, trades a dish only when it must, and prefers similar cooking time and food at home. In 720 simulated cases on a 1,680 kcal plan, none was more than 15 minutes slower (the audit found 38% on a 1,610 kcal plan). Past days are only recorded.
- **Today:** Mark Eaten is on the first screen, a finished day gets a proper moment with Share, and streaks continue into month 2. A day counts with meals and steps; weighing in is optional.
- **Food:** real cooking times ("20 min hands-on, 8 hr slow cooker"), fast food respects every avoided food, hearts no longer rebuild the plan, groceries list only what is still to be cooked, 14 more vegetarian mains.
- **Speed (local build, slow 4G):** tabs open in 40 to 100 ms (was 250 to 1,200). Today is usable in 3.6 s (was 4.2). All tabs open offline.
- **Trust:** errors show inside sheets, Settings is tidied with Refunds, health data policy and a password link, real dialogs, better contrast, reminders that name the meal and skip what is done.
- **Sharing:** links now have a picture, and Today has one Share action.

## Checks
- 1,061 tests pass; tsc and eslint clean; builds pass with the paywall on and off. The 8 Safari-engine tests pass against a running server.
- Walked at 390 on a local production build with a fake database: landing, quiz, plan, sign-up, Today, something else, swap, eating out, groceries, offline, Settings, finishing a day, days 29 to 31. The Subscription card was walked at 390 in every state: free, paid, confirm, canceled, resubscribed, Apple, delete account and no connection. No sideways scroll at 320, 430 and 1440.
- **Not tested:** a real iPhone or Android, real push delivery, a real Google login, a real password email, signed-in use on the live site, or canceling against a real payment processor or app store (there is none yet).

## After merge: migrations
Run `supabase/migrations/114_vegetarian_meals.sql` once, **after** this code is live, so the stricter avoid rules are running first, and after confirming 113 is applied. It only adds rows and is safe to repeat. `select count(*) from public.meals where id between 'el225' and 'el238';` should return 14. Until then production keeps today's meals. Keep the gap short: if the database is down in between, a new plan could use meals the database doesn't have yet.

`supabase/migrations/115_billing_provider.sql` adds one empty column for app store subscribers. Nothing needs it until the app is sold in a store. The app works without it.

The 14 meals have no photos yet and show an emoji. Ids are in `MEAL_PHOTO_WANTED` (`lib/data/mealPhotoIds.ts`). Recipes were checked on paper, not cooked.

## For Legal: canceling
A. **Refunds page, paywall off:** your exact text is in. It says a website subscription "would be canceled in EasyLean Settings or Account, **through Stripe's billing page**". The new flow cancels inside EasyLean and doesn't open Stripe's page. Nobody can subscribe today, so nothing is wrong yet, but one of the two should change before paid plans open.
B. **Refunds page, paywall off:** section 1 still says "The rest of this page is for anyone who has a paid subscription", which no longer fits section 2.
C. **Refunds page, paywall on:** "then confirm on Stripe's page" is now "then confirm", and one sentence is new: "A subscription bought in an app store is canceled in that store's subscription settings." The 14-day refund wording is unchanged.
D. **When the last payment failed:** canceling ends the subscription at once: "Your last payment failed, so your subscription ends now. You won't be charged again." Terms section 4 gives 7 days of access while a payment is retried. Is ending at once right when the person cancels?
E. **Deleting an account:** Terms section 9 says it "ends that subscription immediately". That can't be true for app store subscriptions. The sheet says "Deleting your account doesn't cancel your subscription. Cancel it in Apple's subscription settings first, or you'll keep being charged."
F. **New words on screen:** "You'll keep access until [date]. You won't be charged again."; "Your yearly plan will renew on [date] for $39.99 a year and keep renewing until you cancel." (Resubscribe); "You subscribed through Apple, so Apple handles your payments and canceling."
G. **Confirmation email:** the hook and text are in `lib/server/email.ts`, but no email service is connected, so nothing is sent and the screen doesn't claim it was. It has to be connected before the paywall is turned on.
H. **FAQ:** nothing changed. There is no question titled "Is it free?"; the answer that EasyLean is free is under "How does billing work?". "Who is it not for?" is still first.
I. **Older vegetarian recipes:** the 14 new meals now use "vegetarian hard cheese". Two older vegetarian meals, Pasta Primavera (el157) and Spinach Ricotta Egg Bake (el174), still list Parmesan. They are in migration 110, which is already live, so they need their own small migration.

## For Legal: the rest
1. Goal line for gaining: "We'll plan bigger portions for your goal to gain weight." (your wording).
2. New FAQ: "Can it work around how I eat?" / "Yes. In the quiz you pick a style: eat everything, mostly beef, mostly chicken, or vegetarian. You can also list foods to avoid, like pork or mushrooms, and your plan leaves out meals made with them."
3. Hero: "EasyLean plans 30 days of meals for your goal, and you just follow along." New page title and description, a share picture, and "Paste a link or the text of a recipe you already love,".
4. Settings protein line: "Protein floor uses 0.85 g per lb of the lower of your start and goal weight. It is never under 90 g or over 210 g."
5. Punctuation only: "Logged. Daily jumps are normal: trust the 7-day trend.", "That's water/sodium, not fat. Trust the 7-day line.", "Log a glass whenever you want. There is no catch-up."
6. Refunds and Consumer Health Data Privacy Policy rows added to Settings (placement only).
7. Data handling: more reminders now carry meal names, including people's own recipe titles, through the push service.
8. Fast food is now filtered by what an order contains, and orders we haven't described are hidden from people avoiding gluten, dairy, eggs, soy, nuts, avocado or spicy food. "We never recommend foods you avoid" sits beside "not an allergy check"; wording unchanged.
9. Sunday prep tips now name the week's meals, for the first 3 days only.
10. Notes now say "(in your foods to avoid)", like the quiz, instead of "(on your dislikes)".

## For Caden
- Photos for the 14 vegetarian meals, ideally before the migration.

## Known limits
- On the smallest plan (about 1,390 kcal), a large unplanned meal can't always be balanced: 80 of 720 simulated cases stay outside 75 kcal, because meals aren't cut below their minimum size. 21 bring a dish up to 20 minutes slower.
- Vegetarian and dairy-free still averages about 107 g protein, under the goal.

## After
| Quiz | Today | Day done | Something else |
|---|---|---|---|
| ![Quiz](audit/after/quiz-foods.png) | ![Today](audit/after/today.png) | ![Day done](audit/after/day-done.png) | ![Something else](audit/after/something-else.png) |

| Plan | Groceries, day 6 | Month 2 | Settings |
|---|---|---|---|
| ![Plan](audit/after/plan.png) | ![Groceries](audit/after/groceries-day-6.png) | ![Month 2](audit/after/month-2-streak.png) | ![Settings](audit/after/settings.png) |

| Free plan | Paid plan | Confirm | Canceled |
|---|---|---|---|
| ![Free](audit/after/subscription-free.png) | ![Paid](audit/after/subscription-paid.png) | ![Confirm](audit/after/subscription-confirm.png) | ![Canceled](audit/after/subscription-canceled.png) |

More in [audit/after](audit/after).

🤖 Generated with [Claude Code](https://claude.com/claude-code)
