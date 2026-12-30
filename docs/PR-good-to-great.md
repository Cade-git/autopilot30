Fixes from the good-to-great audit: [GREAT-AUDIT.md](GREAT-AUDIT.md) (IDs below are from that file).

**Please don't merge or deploy until the Tester and Legal have reviewed it.**

## What's fixed
Musts M1 to M21 and every Should except S3. M22 and S3 are left for Legal and Caden, below.

- **Quiz:** 5 steps instead of 7. Continue stays on screen and says what is missing. "Foods to avoid" comes first. Phone Back works. People who want to gain get their own words. "Change my answers" on the plan.
- **"I ate something else":** resizes the other meals first, trades a dish only when it must, and prefers similar cooking time and food at home. In 720 simulated cases on a 1,680 kcal plan, none was more than 15 minutes slower (the audit found 38% on a 1,610 kcal plan). Past days are only recorded.
- **Today:** Mark Eaten is on the first screen, a finished day gets a proper moment with Share, and streaks continue into month 2. A day counts with meals and steps; weighing in is optional.
- **Food:** real cooking times ("20 min hands-on, 8 hr slow cooker"), fast food respects every avoided food, hearts no longer rebuild the plan, groceries list only what is still to be cooked, 14 more vegetarian mains.
- **Speed (local build, slow 4G):** tabs open in 40 to 100 ms (was 250 to 1,200). Today is usable in 3.6 s (was 4.2). All tabs open offline.
- **Trust:** errors show inside sheets, Settings is tidied with Refunds, health data policy and a password link, real dialogs, better contrast, reminders that name the meal and skip what is done.
- **Sharing:** links now have a picture, and Today has one Share action.

## Checks
- 1,038 tests pass; tsc and eslint clean; builds pass with the paywall on and off. The 8 Safari-engine tests pass against a running server.
- Walked at 390 on a local production build with a fake database: landing, quiz, plan, sign-up, Today, something else, swap, eating out, groceries, offline, Settings, finishing a day, days 29 to 31. No sideways scroll at 320, 430 and 1440.
- **Not tested:** a real iPhone or Android, real push delivery, a real Google login, a real password email, or signed-in use on the live site.

## After merge: one migration
Run `supabase/migrations/114_vegetarian_meals.sql` once, **after** this code is live, so the stricter avoid rules are running first, and after confirming 113 is applied. It only adds rows and is safe to repeat. `select count(*) from public.meals where id between 'el225' and 'el238';` should return 14. Until then production keeps today's meals. Keep the gap short: if the database is down in between, a new plan could use meals the database doesn't have yet.

The 14 meals have no photos yet and show an emoji. Ids are in `MEAL_PHOTO_WANTED` (`lib/data/mealPhotoIds.ts`). Recipes were checked on paper, not cooked.

## For Legal
1. Goal line for gaining: "We'll plan bigger portions to help you gain steadily." It replaces the "maintenance-style plan" line.
2. New FAQ: "Can it work around how I eat?" / "Yes. In the quiz you pick a style: eat everything, mostly beef, mostly chicken, or vegetarian. You can also list foods to avoid, like pork or mushrooms, and your plan leaves out meals made with them."
3. Hero: "EasyLean plans 30 days of meals for your goal, and you just follow along." New page title and description, a share picture, and "Paste a link or the text of a recipe you already love,".
4. Settings protein line: "Protein floor uses 0.85 g per lb of the lower of your start and goal weight. It is never under 90 g or over 210 g."
5. Punctuation only: "Logged. Daily jumps are normal: trust the 7-day trend.", "That's water/sodium, not fat. Trust the 7-day line.", "Log a glass whenever you want. There is no catch-up."
6. Refunds and Consumer Health Data Privacy Policy rows added to Settings (placement only).
7. Data handling: more reminders now carry meal names, including people's own recipe titles, through the push service.
8. Fast food is now filtered by what an order contains, and orders we haven't described are hidden from people avoiding gluten, dairy, eggs, soy, nuts, avocado or spicy food. "We never recommend foods you avoid" sits beside "not an allergy check"; wording unchanged.
9. Sunday prep tips now name the week's meals, for the first 3 days only.
10. Not changed: **M22**, the refunds page mentions a cancel button that isn't there while the paywall is off (no live subscriptions today); **S3**, FAQ order and the "Is it free?" title; notes that say "(on your dislikes)" where the quiz now says "Foods to avoid".

## For Caden
- M22: how should people cancel while the paywall is off?
- Photos for the 14 vegetarian meals, ideally before the migration.
- Reminders: "Turn on" enables only the morning message for new people. OK?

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

More in [audit/after](audit/after).

🤖 Generated with [Claude Code](https://claude.com/claude-code)
