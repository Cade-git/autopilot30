# EasyLean: good to great

Audit of production (`mvp-app` 0617bf1) on Dec 29, 2026. Eight read-only lanes ran in parallel: landing, onboarding, daily use, visual polish, speed, food quality, trust and accessibility, retention.

**How it was tested.** Signed-out pages on easylean.app at 320, 360, 390, 430 and 1440. Everything behind sign-in ran on a local production build of the same commit with a fake database, using four test people (woman losing, man gaining, vegetarian, gluten-free with dislikes). No account was made on the live site and no user data was touched. Plan quality was checked by script over 6,600 days, about 15,500 off-plan events and 59,000 swap options.

**Not covered.** Vercel logs (no access), a real iPhone or Android, real push delivery, a real Google login, photo and video import (needs server keys), and signed-in speed on the live site. Drop-off risk is judgment: there is no funnel data.

Effort: S = under half a day, M = about a day, L = more. "Flag" = Legal or Caden decides, not changed by us.

## Top 10 by impact on conversion and retention

| # | Finding | Hurts | Effort |
|---|---|---|---|
| 1 | The last quiz step hides "See my plan" under 3,900 px of food chips (M1) | Signups | S/M |
| 2 | "I ate something else" trades dinner for a 150-minute dish you have no food for (M2) | Trust, daily use | M |
| 3 | A shared link has no picture (M3) | Word of mouth | S |
| 4 | Likes come before dislikes, so "Gluten" is easily saved as a favorite (M4) | Trust | S/M |
| 5 | Today's main button is below the fold on every phone (M5) | Daily use | S/M |
| 6 | Tapping a tab shows nothing until the server answers, 0.25 to 1.2 s (M6) | Daily use | S |
| 7 | Tapping a heart silently rebuilds the plan and undoes swaps (M7) | Trust | S |
| 8 | Finishing a day shows its message off-screen, and month 2 resets the streak (M8, M9) | Retention | S/M |
| 9 | Groceries don't open offline for new customers, which is where a shop has no signal (M10) | Trust | S |
| 10 | People who want to gain are told they get a "maintenance-style plan" (M11) | Signups | S |

## Must

| ID | What's wrong | Where | Why it matters | Fix | Effort |
|---|---|---|---|---|---|
| M1 | The final quiz step is 4,026 px tall at 390. The button sits at y=3,950, under 112 chips. Continue is also below the fold on short screens on steps 1 and 3. [before](docs/audit/before/quiz-foods.png) | `QuizStep.tsx`, `FoodPrefEditor.tsx` | It is the last step before the payoff | Keep the button on screen; show about 10 chips per list with "Show all" | S/M |
| M2 | After "I ate something else", 38% of events on the 1,610 plan (57% on 1,350) bring in a dish more than 15 minutes slower. 74% of traded meals need food not on that week's list. Protein alone triggers many trades. [before](docs/audit/before/off-plan-150-min.png) | `lib/rebalance.ts`, `lib/kitchen.ts` | The easy way out becomes 150 minutes of cooking | Resize first whatever the protein; trade only for a similar cooking time; prefer food at home; trade cook-twice meals last | M |
| M3 | No page has an `og:image`, and the title never says "meals" | `app/layout.tsx`, `lib/config.ts` | Every share looks like spam | A 1200×630 image, large card, a title that says what it is | S |
| M4 | The first "Gluten" chip is under Likes; Dislikes starts at y=2,073. Our own test script saved gluten and fish as favorites. No Pork or Mushrooms chip. Three dislike chips remove no meals | `FoodPrefEditor.tsx`, `lib/logic/foodPicker.ts` | People who avoid a food care most, and the failure is quiet | Foods to avoid first; right chips per list | S/M |
| M5 | "Mark Eaten" starts at y=826 of 844; the tab bar covers from 768. Progress shows three times above it. [before](docs/audit/before/today-fold.png) | `app/today/page.tsx` | The daily job needs a scroll, every day | Share moves to the top bar; pace joins the rings card (from #64) | S/M |
| M6 | Every tab tap asks the server again: 520 to 1,226 ms on slow 4G, 221 to 269 ms on repeats, and the highlight waits too | `BottomNav.tsx` | The most used gesture feels broken | Full prefetch of the four tabs; move the pill at once. Measured: 92 to 196 ms | S |
| M7 | One heart changed 15 days, undid the swap just hearted and changed a list already shopped. Nothing said so | `lib/store.tsx` | The friendliest tap undoes choices | The heart only saves the favorite; it counts at the next rebuild | S |
| M8 | The "Day complete" banner appears 462 px above the screen for whoever ends on steps or weigh-in. [before](docs/audit/before/day-complete.png) | `app/today/page.tsx` | The best moment of the day is missed | Toast with Share, banner at the top, a line about tomorrow | S |
| M9 | The streak goes to 0 on the first morning of month 2. [before](docs/audit/before/day31-streak-gone.png) | `lib/progress.ts` | It punishes the most loyal person | Carry the streak over | S/M |
| M10 | Offline, Groceries, Meals and Progress show the browser's error page for anyone whose service worker installed before sign-in: redirected copies were cached. [before](docs/audit/before/offline-groceries.png) | `public/sw.js` | Shops have no signal | Never store a redirect; fill the pages in after sign-in | S |
| M11 | Gaining (150→165 lb) reads "We'll set you up with a balanced maintenance-style plan"; the plan really adds about 230 kcal. The pace step then does nothing and shows a wrong message. [before](docs/audit/before/quiz-gainer.png) | `Onboarding.tsx`, `PacePicker.tsx` | It says the app won't do what they came for | A gain line; hide pace unless losing. **Flag: Legal reads the new line** | S |
| M12 | Phone Back or swipe-back leaves the quiz for the landing page | `Onboarding.tsx` | Looks like lost work | One history entry per step | M |
| M13 | On day 2, Settings opens "Month Complete", and one tap replaces the plan. No confirm, no undo. [before](docs/audit/before/day2-month-complete.png) | `app/settings/page.tsx` | False, and destroys a shopped plan | Show it only when the month is over; month 2 already starts by itself | S |
| M14 | Fast food ignores most avoided foods: avoiding gluten still shows 76 of 90 orders, burgers on buns included; avoiding beef shows a Dave's Single. [before](docs/audit/before/fast-food-avoided.png) | `lib/eatingOut.ts` | We promise "foods you avoid" stay out | Say what is in each order; unknown means hidden. Test every chip against all 90. **Flag: the promise sits next to "not an allergy check"** | M |
| M15 | Eight slow-cooker or braised dishes claim 15 to 30 minutes and take 3 to 8 hours | meal data, `MealCard.tsx` | Somebody starts "20 min" at 6 pm | Read the time from the steps: "20 min hands-on, 8 hr slow cooker" | S/M |
| M16 | Eating out can only be planned for the next uneaten meal, so dinner out can't be planned in the morning. [before](docs/audit/before/eating-out-breakfast-only.png) | `EatingOutRescue.tsx` | Dinner out is why people open it | Pick the meal | S |
| M17 | On day 6 the list still asks for all 55 items; 29 are still needed. The Sunday reminder opens a week with two days left. [before](docs/audit/before/day6-groceries.png) | `lib/groceries.ts`, `app/groceries/page.tsx` | Overbuying, and the next shop is missed | List only what is ahead; open next week near the end | S/M |
| M18 | Today downloads a 104 KB image library before it opens, used only for Share. [before](docs/audit/before/today-3s-slow-4g.png) | `lib/shareCard.ts` | A quarter of Today's code | Load it when needed. Measured: 4.17 → 3.62 s | S |
| M19 | Errors inside a sheet show behind it: a failed delete or plan edit looks like a dead button. [before](docs/audit/before/delete-failed-hidden.png) | `Toast.tsx`, `AccountActions.tsx`, `app/settings/page.tsx` | Worst possible place for silence | Say it inside the sheet | S |
| M20 | Back on Terms, Privacy and Refunds drops a signed-in person on the marketing page with "Log in". [before](docs/audit/before/legal-signed-in.png) | `LegalChrome.tsx` | Looks signed out; an installed iPhone app has no Back | Go back where they came from | S |
| M21 | Reminders ignore the day: "Your planned lunch is waiting" after lunch is eaten, a nudge on a finished day, up to 6 a day | `app/api/cron/notifications`, `pushSchedule.ts` | False pushes get turned off for good | Skip what is done; name the meal | M |
| M22 | With the paywall off, no cancel button exists while the refunds page says to use one | `app/account`, `app/settings` | Would strand a paying customer. **Nobody has a live subscription today** | **Flag: paywall logic and refund wording, Caden and Legal decide before charging anyone** | S |

## Should

| ID | What's wrong | Fix | Effort |
|---|---|---|---|
| S1 | The hero never says "30 days" | One clause in the line under the headline | S |
| S2 | No landing copy says it works for vegetarians or around dislikes; recipe import is sold as "paste" only | One FAQ; a fuller recipe line. **Flag: Legal reads it** | S |
| S3 | "Is it free?" is the last FAQ, titled "How does billing work?"; the first is "Who is it not for?" | Reorder and rename. **Flag: pricing and safety wording, not changed** | S |
| S4 | Landing footer has no Refunds and no contact | Add both | S |
| S5 | Signed-in visitors see "Log in" and "Get Started" on the landing page | One "Open my plan" button | S/M |
| S6 | The 404 page tells strangers "Your plan is still on Today". [before](docs/audit/before/404.png) | Neutral words, a link home | S |
| S7 | The sitemap lists blocked pages and omits legal ones; no canonical links | Fix both | S |
| S8 | The gym question takes a full step in a "No gym required" app; seven steps could be five | Drop it, merge meals a day. **Flag: Caden** | M |
| S9 | A grey Continue never says what is missing | Name it | S |
| S10 | Cancelling Google during sign-up shows "Welcome back" | Stay on sign-up, say it by the button | S |
| S11 | No way to fix an answer from the plan reveal | "Change my answers" | M |
| S12 | The food card has no side padding | Add it | S |
| S13 | Each quiz step takes about 0.7 s to become readable | Shorter motion | S |
| S14 | Sheets pop in without motion, and Close scrolls away in long ones. [before](docs/audit/before/swap-no-close.png) | Slide up (from #64), sticky header | S |
| S15 | Grocery cards run 8 px off the grid at 320 | Fix the grid | S |
| S16 | Settings looks unfinished: bare folds, double padding, email twice, "Danger Zone", "clamped 90–210 g", no headings, sign out hidden. [before](docs/audit/before/settings.png) | One set of grouped cards, plain words, direct sign out | M |
| S17 | One grey loading screen for every page; it jumps, and is misplaced on desktop | Shapes per page inside the real frame (from #64) | S/M |
| S18 | The swap sheet hides cooking time and ranks by protein only | Show minutes; similar time first | S |
| S19 | A deleted recipe is always replaced by the same 40-minute chili; replacing a disliked food is often slower | Similar time, variety, dislikes respected | S |
| S20 | A man gaining gets 1.6 g/lb of protein against a goal of 0.8 to 1.2 | Stop rewarding protein past the range for gainers | M |
| S21 | Sunday prep tips are the same every week; one suggests week-old chicken, one tofu we don't use | Name the first days' meals. **Flag: Legal reads the food-storage part** | S |
| S22 | Vegetarian months: 15 mains, 0.66 g/lb protein, the same soup 8 times | About 12 more vegetarian mains. **Flag: content and database** | L |
| S23 | Day 30 looks like any other day | One line and a share | S/M |
| S24 | Two shares compete, and the text one posts a calorie target beside "no calorie counting" | Keep the picture | S |
| S25 | Reminders are only offered deep in Settings | One quiet offer after the first finished day | S/M |
| S26 | The streak needs a weigh-in every day | Count meals and steps. **Flag: Caden** | S |
| S27 | A typo in a weigh-in is accepted and can't be removed; it drives targets | Ask when it is far off; Remove; Undo | S |
| S28 | "Regenerate Week" does what "Uncheck all" does | Keep one | S |
| S29 | Past days act like today: logging breakfast on day 3 re-plans that day's lunch | Record it, change nothing else | S |
| S30 | Undo can rewrite a meal already eaten | Keep what was eaten | S/M |
| S31 | Food search says "No foods matched" while loading or offline | Say which | S |
| S32 | Marking a meal eaten is silent and loses focus; so does closing any sheet | Announce it, keep the place | S |
| S33 | The workout player and share sheet aren't real dialogs. [before](docs/audit/before/workout.png) | Native dialogs | M |
| S34 | No way to change a password | A row that sends the existing link | S |
| S35 | Settings links neither Refunds nor the health data policy | Two rows. **Flag: placement only** | S |
| S36 | Contrast: future days 1.98, delete red 3.54, cook pill 4.4 (needs 4.5) | Darker tokens | S |
| S37 | Opening Meal Library freezes for 0.9 s: 220 cards at once | Draw as you scroll | S/M |
| S38 | On a connected but dead signal the app waits forever | Saved copy after 3 s | S |
| S39 | Progress loads a 116 KB chart library with nothing to chart | Load it with the chart (from #43) | S |
| S40 | The first quiz question waits for the meal library, forever if that call fails | Only the plan waits | M |

## Nice

- Landing: more food above the fold; the study sentence breaks as "week / 10."; "unlock your plan" on a free page. S
- Food reminder link reopens the swap sheet on reload. S
- "I ate something else" wraps to two lines at 390. S
- Em dashes in five app strings. S, three of them near health claims (**Flag**)
- 18 type styles and three corner radii on Today. M
- Day pills packed left. S
- My Recipes has five ways to add a recipe. S
- Meal photos re-checked with the server; the access call asks one thing at a time. S
- Recipe names that don't match (Thai curry paste missing from ingredients, edamame snack without edamame). S, database
- "3¾ eggs". M
- Deleting an account leaves an interrupted video upload for the daily clean-up. S (**Flag: data handling**)
- No main landmark in the quiz, headings skip a level, no message after a data download, cards 9 px too wide at 150% text. S
- The review prompt opens on arrival on day 3; after a finished day would land better. S (Caden)

## #64 (`ui/great-polish`)

Don't merge it: it forked 22 commits ago and a trial merge gives 21 conflicts, 6 in deleted files. Reused by hand: the sheet motion, per-page loading shapes, the share icon in the top bar, pace inside the rings card, the quicker quiz motion. Left out: tab swipes. They need all four screens mounted in inner scrolling panes, which risks tap-to-top, the iOS toolbar and the keyboard. Prefetching gives most of the speed. Swipes are an M/L project of their own with a real iPhone. Its `sw.js` is older than the live one. #43's chart split and lighter library card were also worth taking; #59's ideas are covered.

## Already good, leave alone

- Fresh plans: 0 of 6,600 days outside ±75 kcal, 0 under the floors. No meatless lunch or dinner and no disliked meal for anyone who eats meat, swaps included.
- Landing and sign-in: LCP 1.5 s and 1.0 s on slow 4G, almost no layout shift.
- Tap targets: none under 44 px on the main screens. No sideways scroll.
- Delete account works from end to end, and so does the data download.
- Undo on swaps, the picture share card, the automatic month 2.
