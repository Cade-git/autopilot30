# Household mode

Stacked on `ship/daily-habit` (#86). Merge that one first.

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
- The server sends dinners, portions, names, foods to avoid and groceries. The cook's app also gets the joined person's dinners of the last 6 days, because this week's groceries still count them. It never sends weight, goal, calorie target, progress or email. Tests check this.

## Agreeing before anything is shared

- **Adding a person.** Name and foods to avoid are only kept after the box "I have permission to add this person's name and food preferences." is checked. It starts empty. Until then what is typed stays on that screen. Choosing "3 people" by itself stores a number of plates and nothing about anybody. An added person's plate is a standard size, never a calorie target.
- **Inviting.** The current Terms (only asked if they agreed to an older version), then the household notice with its own empty box. Once per notice version.
- **Joining.** The current Terms with the 18+ box, an age check for people without a plan (checked on the server, not stored), then a separate empty household box. The page says that sharing your own meals is on by default. The invitation never creates an account.
- **Record.** `household_consents` keeps the user, household, action, time, notice version `household-2026-12-30` with its full text, the Terms and Privacy versions, and when it ended. It is written in the same database step as the invitation or the joining.
- Browsers can't call `household_invite` or `household_join` any more. Only the server can, after these checks, and the database checks the Terms again.
- **Ending.** The cook has "End household", which keeps the account. When somebody leaves or is taken off, they go from the cook's table and the phone's storage too. Empty households and expired links are deleted. A kept invitation goes at sign-out and after 7 days.
- **Recipe import** has its own `RECIPE_IMPORT_CONSENT_VERSION`, so new Terms don't make everybody accept it again.
- People in the household no longer get whether the cook ate a dinner.
- Oils, sprays, extracts and spices are bought as a bottle, can or jar, never as teaspoons.

## Invitations are closed until Legal's words are in

I did not have `household-legal/opt-in-copy.md`, and I did not write legal text myself. Paste it, word for word, into `lib/householdNotice.ts`: the cook's text and box, the join text and box, and the notice for existing users. While any of the first four is empty, the invite button is hidden and the server refuses invitations and joining. Everything else works. The notice for existing users shows once on Today, only to people who agreed to earlier Terms, and asks for nothing.

The Terms and Privacy Policy pages are unchanged. When Legal's new versions go in, raise both numbers in `lib/legalVersions.ts` in the same release.

## Before this works live (Developer)

1. Merge and deploy.
2. Apply `118_daily_habit.sql` first (#86), then `supabase/migrations/119_household.sql`.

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

1,181 tests, tsc and eslint pass. Both builds pass (paywall on and off). New here: agreements and their records, permission, ending and cleaning up, expiry, recipe import consent, and oils and spices.
- Walked in Chrome at 390px and 320px with two people and stand-in notice text: quiz, adding a person with and without the box, inviting, joining at 17 (refused) and 44, checking off an item, own plan, leaving, used link, ending the household. No page errors besides the two refusals.
- Not checked: a real phone's share sheet.

Screenshots at 390px are in `docs/ui/job3/`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
