# A daily habit with nothing to log

Branch `ship/daily-habit` (#86), up to date with `mvp-app`.

## What changed

- **"Tonight's dinner", 5 PM local time.** "Tonight: Honey Garlic Chicken, 25 min. You've got everything on your list." If one or two foods are missing it names them, and it says what to thaw for tomorrow. Dinners that cook for hours are announced at 9 AM instead, while there is time to start.
- **"Your week is ready", Sunday 6 PM, or the day and time they choose.** Names the first dinners, opens the week, and has a button to that week's grocery list.
- **"Here's today" in the morning**, off unless switched on.
- **People choose which and when**, at the end of the quiz and in Settings, along with quiet hours and a pause of one or two weeks. Breakfast and lunch have their own switches now. Settings says in words what will arrive.
- **One a day at most, plus the weekly one.** The app picks the one that matters most, and the database refuses a second. The weekly one goes out once in seven days, also when its day is changed.
- **One question at a time.** `lib/ui/promptCoordinator.ts` lets the Home Screen card, the reminder card and the review question ask once per session and per day between them. The Home Screen card goes first on its first day, then a due review. Whoever has to wait hasn't used up a try. `lib/review/*` is unchanged.
- **The card on Today is small and sits after the checklist**, with text buttons. It also replaces the old install banner on Android and desktop, and is hidden in the demo.
- **"Days followed"** replaces the streak. A day counts when at least half its meals were eaten. The number only goes up. The app no longer talks about keeping or breaking a streak.
- **iPhone:** after the first day, one card offers a three-step picture guide to the Home Screen. Start screens for 20 iPhone and iPad sizes.

## What existing users will notice

- Somebody who had meal reminders now gets "Tonight's dinner" in place of the dinner reminder. Breakfast and lunch reminders stay switched on, but with one a day only the first that applies arrives; Settings says which won't.
- The Sunday 10 AM grocery reminder becomes "Your week is ready" at 6 PM, for those who had it on.
- Reminders at a time somebody picked inside quiet hours keep coming until they set quiet hours themselves.

## For the Developer

- Run `supabase/migrations/118_daily_habit.sql` after 112 and after the deploy. It adds nullable columns, replaces `claim_push` and widens one check. It can be run twice. Until it runs, the choices it has no columns for wait on the device, and the app sends them again by itself once the columns are there. The server only acts on them from then on.
- Needs what push already needs: the VAPID keys, `CRON_SECRET`, and the notification job every few minutes. No new variables.
- After changing the icon, run `node scripts/build-splash.mjs`.

## For Legal

"One a day at most, plus your week on Sunday, and nothing to log. Change it anytime in Settings." is the line at the end of the quiz. New notification wording, none of it about health or billing: "Tonight's dinner", "Your week is ready", "Your next month is ready", "Here's today", and "move the … from the freezer to the fridge" (already in the app). Notifications show meal names on the lock screen, as they did before.

## Not checked

Real delivery to an iPhone. The guide and start screens were checked in Chrome with an iPhone's size and browser name, not on a phone.

## Checks

1,126 tests, tsc and eslint pass. Both builds pass (paywall on and off). Walked in Chrome at 390 and 320 px, with an iPhone's and an Android phone's browser name, over five days: one prompt a day, and the card is at most 159 px high at 320 px.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
