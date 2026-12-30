# A daily habit with nothing to log

Branch `feat/daily-habit`, on top of `fix/protein-and-small-plans` (which is on top of #78). Merge those first; this then rebases onto `mvp-app`.

## What changed

- **"Tonight's dinner", 4:30 PM local time.** "Tonight: Honey Garlic Chicken, 25 min. You've got everything on your list." If one or two foods are missing it names them, and it says what to thaw for tomorrow. Dinners that cook for hours are announced at 9 AM instead, while there is time to start.
- **"Your week is ready", Sunday 6 PM.** Names the first dinners, opens the week, and has a button to that week's grocery list.
- **"Here's today" in the morning**, off unless switched on.
- **People choose which and when**, at the end of the quiz and in Settings, along with quiet hours. Settings says in words what will arrive.
- **Never more than two a day.** The app picks the two that matter most, and the database refuses a third.
- **"Days followed"** replaces the streak. A day counts when at least half its meals were eaten. The number only goes up. The app no longer talks about keeping or breaking a streak.
- **iPhone:** after the first day, one card offers a three-step picture guide to the Home Screen. Start screens for 20 iPhone and iPad sizes.

## What existing users will notice

- Somebody who had meal reminders now gets "Tonight's dinner" in place of the dinner reminder. Breakfast and lunch reminders stay on, but may not fit in the two a day; Settings says so.
- The Sunday 10 AM grocery reminder becomes "Your week is ready" at 6 PM, for those who had it on.
- Reminders at a time somebody picked inside quiet hours keep coming until they set quiet hours themselves.

## For the Developer

- Run `supabase/migrations/118_daily_habit.sql` after 112 and after the deploy. It adds nullable columns, replaces `claim_push` and widens one check. It can be run twice. Until it runs the app works, but times for the new reminders and quiet hours are not saved.
- Needs what push already needs: the VAPID keys, `CRON_SECRET`, and the notification job every few minutes. No new variables.
- After changing the icon, run `node scripts/build-splash.mjs`.

## For Legal

New notification wording, none of it about health or billing: "Tonight's dinner", "Your week is ready", "Your next month is ready", "Here's today", and "move the … from the freezer to the fridge" (already in the app). Notifications show meal names on the lock screen, as they did before.

## Not checked

Real delivery to an iPhone. The guide and start screens were checked in Chrome with an iPhone's size and browser name, not on a phone.

## Checks

1,105 tests, tsc and eslint pass. Both builds pass (paywall on and off). Walked at 390 and 320 px: no overflow, no console errors.

Screenshots: `docs/ui/job2/`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
