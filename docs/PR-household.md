# Household mode

Stacked on `feat/daily-habit` (Job 2). Rebase onto `mvp-app` once #78 and Jobs 1 and 2 have landed.

## What changed

- **How many do you cook dinner for?** One tap (1 to 4) in the quiz, once on Today for people who already have a plan, and any time under Settings, Household. Dinners and the grocery list scale at once. Breakfast and lunch can be switched on for everyone.
- **Your plate, their plate.** The dinner card says who gets how much. The recipe opens at the amount for everybody, with "Just my plate" beside it. Your own calories never change.
- **What people avoid.** Shared dinners somebody avoids are replaced by ones everybody eats. A vegetarian at a table that eats meat gets a side swap with its own short recipe, and its food is on the list. Swaps leave out what anybody at the table avoids.
- **Invite by link.** The link works once, for 7 days, and can be cancelled. The person sees who invited them and what will be shared before joining. They see 14 days of dinners, their portion, recipes and one shared grocery list. A check by either person shows on both phones (within about 20 seconds while the list is open).
- **Their own plan is optional.** If they make one, the shared dinners are in it, sized to their own target, and are left off their own list. They can also show the groceries for their own breakfasts and lunches.
- Either side can end it: Remove for the cook, Leave for the other person. Their own dinners come back.

## Privacy and security

- New tables have row level security. The app can only read them; every change goes through a checked function on the server.
- Only a hash of the invitation is stored. The secret is after the `#` in the link, so it is not in server logs.
- The server sends dinners, portions, names, foods to avoid and groceries. It never sends weight, goal, calorie target, progress or email. Tests check this.

## Before this works live (Developer)

1. Merge and deploy.
2. Apply `118_daily_habit.sql` first (Job 2), then `supabase/migrations/119_household.sql`.

Until 119 is applied, household size, plates, side swaps and groceries work on the device, the setting waits to sync, and the invite button stays hidden. I have not run any migration on the live database.

## For Legal

New wording and new sharing between users. Please check:

- The join page: "What people in this household see about you" and "What they never see".
- "Cook 4 · save 1 for tomorrow": your approved sentence, with the real number of plates when a household is set. The storage and reheating sentences are untouched.
- "We pick dinners that fit everyone. When one can't, Sam gets a side swap." The existing allergy note is shown under it.
- **The Privacy Policy** has to say that members of a household see each other's first name, dinners, portion sizes, foods avoided, whether they eat vegetarian, and groceries. A cook can also type in a first name and foods to avoid for a person without an account, possibly a child. The app asks for no age and stores nothing else about them.
- Invited people make their own account and pass the same 18+ and consent step.

## For Caden

- With the paywall on, an invited person needs their own paid access, like everybody else. I did not change paywall logic. Should one subscription cover the household?

## Good to know

- A dinner the cook made from their own recipe shows on the Household page with the full recipe, but is not put into the other person's plan, because recipes are private to an account.
- A portion for somebody without an account comes from a plate size (small, regular, large), not from a calorie target.

## Checks

- 1,143 tests pass. New: household size, plates, side swaps, groceries, both phones settling on one plan, who may see and change what (run against real Postgres with the real migrations), and calorie-band cases for a cook with others' dislikes, for somebody eating a cook's dinners, and after leaving. Every one of those days is within 75 kcal of target and above the floor.
- Types and eslint clean. Both builds pass, paywall on and off.
- Walked at 390px and 320px with two people: quiz, invite, join, check off an item, own plan, leave, used link. No sideways scrolling and no page errors.
- Not checked: a real phone's share sheet.

Screenshots at 390px are in `docs/ui/job3/`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
