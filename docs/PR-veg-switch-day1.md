# Switching to Vegetarian now changes Day 1 too, plus nine small live fixes

Branch `fix/veg-switch-day1` off `mvp-app`.

## The bug
A diet switch rebuilt Days 2 to 30, but Day 1 kept any meal the person had swapped in, whatever it was made of. So Chicken Tacos stayed on Day 1 and chicken stayed on the grocery list.

## The fix
- A diet switch replaces every meal still to come today that doesn't suit the new diet, swapped or not, including a planned restaurant order and the person's own recipes with meat.
- The grocery list follows, because it is built from the plan.
- Meals already eaten stay as they are: that is history, and nothing is bought for them.
- Undoing a swap or "I ate something else" can't bring meat back.
- Newly avoided foods get the same treatment. A disliked meal somebody chose on purpose stays through an ordinary rebuild.

## Small live fixes
- The support email link in running text has a 44px tap area, and so does the Privacy Policy link on My Recipes.
- Both egg bites recipes (el177, el247) show an egg, not a bagel. Needs migration `121`.
- "Last synced: Not yet" after a finished sync: entries the database can't take yet no longer count as unfinished.
- Password reset: a refusal by Supabase is logged (code and status, never the address), and the person is told no email was sent. One request a minute for each address is counted by us first, so the answer still doesn't show who has an account.
- "You can still import from…" names only what is on right now, on the server and on screen.
- The phone's share menu no longer offers videos. A phone with the older app installed is told videos can't be read.
- What the import screens say about video follows one value.
- `GET /meals/import/share?url=` fills in the link and waits for the person to tap before reading it.

## After the deploy
Run `121_egg_bites_emoji.sql`. It does not depend on 118 to 120.

## For Legal
No legal wording changed. New plain messages: the password reset problems and "We can't read videos right now. Choose another way below."

🤖 Generated with [Claude Code](https://claude.com/claude-code)
