# Taste learning

Stacked on `ship/household` (#87). Merge #86 and #87 first.

## What changed

- **Thumbs up and down on each meal**, one tap, on Today and in the 30-day plan. The same thumb again takes it back.
- **"More like this" and "Less like this"** inside every recipe, in the library too. It is the same answer as the thumbs.
- After a thumbs down, the message offers "Swap this one" straight away. The message is at the top of the screen for 3.5 seconds, so it never covers Mark Eaten or Swap Meal.
- **The coming weeks follow.** About a second after a thumb, every week from the next one on is planned again. This week stays, and so does a week they already started shopping for, and any meal they swapped in, wrote, ate or were invited to.
- **What it learns.** Liked meals come up more. So do meals with the same protein, kind of dish or ingredients. Disliked meals only return when almost nothing else fits. A meal they swapped away counts a little against it.
- **Swap suggestions** put liked meals first and leave disliked ones for last.
- **Variety.** Nothing is planned more than twice a week. A hearted breakfast or snack can come three times.
- Runs on fixed rules, with no AI and no outside service. The same answers always give the same plan. One new plan takes about 15 ms on a laptop.

## Developer

After the deploy, apply `supabase/migrations/120_taste.sql`, after 119. Until then thumbs work and stay on the device. No migration has been run on the live database.

## Legal

New words: "More like this", "Less like this", "More like this from next week." and "Less like this from next week." Thumbs are saved with the account, like hearts. They are food preferences, not health data, and are deleted with the account.

## Good to know

- In a household, dinners follow the cook's thumbs. The others' foods to avoid still count.
- A person's own recipes have no thumbs. How often they come is set in the recipe settings.

## Checks

1,195 tests, tsc and eslint pass. Both builds pass (paywall on and off).
- New: more of what they liked and at least 90% fewer of what they didn't, for four eating styles; the weekly limits; this week, shopped weeks and chosen meals stay; every day within 75 kcal of target and above the floor for 30 mixes of thumbs across five kinds of people; next month remembers; damaged data is refused.
- Walked in Chrome at 390px and 320px: thumbs, message, recipe buttons, reload. The message was measured against Mark Eaten and Swap Meal and doesn't touch them. No sideways scrolling and no page errors.

Screenshots at 390px are in `docs/ui/job4/`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
