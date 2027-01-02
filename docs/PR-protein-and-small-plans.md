# More protein for vegetarian and dairy-free plans, and smaller plans that land

Branch `fix/protein-and-small-plans`, on top of `feat/good-to-great` (#78). Merge #78 first; this then rebases onto `mvp-app`.

## What changed

- **17 new meals** (el239 to el255): 6 breakfasts, 5 snacks and 6 dinners, all vegetarian and dairy-free. The library had no breakfasts and only 2 snacks for somebody who eats that way, which is why their protein was low. Nutrition comes from USDA FoodData Central.
- **Smarter picks.** Vegetarian plans lean harder toward protein, and a day that is still short trades a meal with another day of the same week.
- **Soy stays with the people who want it.** Tofu, tempeh and soy meals stay off meat eaters' plans.
- **Small plans land.** After "I ate something else", the rest of the day may now go down to half servings, but only when it would otherwise miss.

## Protein (average grams a day, and days under 0.8 g/lb)

| Plan | Before | After |
|---|---|---|
| Woman 1,610 kcal, vegetarian | 131 g, 37% under | 144 g, none |
| Vegetarian and dairy-free | 107 g, 100% under | 144 g, about 1% |
| Vegetarian, no gluten | 129 g, 54% | 144 g, 1% |
| Vegetarian, no eggs | 124 g, 53% | 139 g, 1% |
| Vegetarian, no soy | 126 g, 54% | 139 g, 7% |
| 1,350 kcal, vegetarian | 111 g | 119 g, none |
| 1,350 kcal, vegetarian and dairy-free | 90 g | 119 g, none |
| Dairy-free, eats meat | 154 g | 157 g, none |

Every planned day is within ±75 kcal and above the floors, and no meal comes more than twice a week.

## Days that missed after eating something else (of 360 tries each)

| Plan | Before | After |
|---|---|---|
| 1,350 kcal | 60 | 0 |
| 1,380 kcal | 60 | 0 |
| 1,510 kcal | 16 | 0 |
| 1,350 kcal, vegetarian | 106 | 24 |

## What is left

- The 24 are one case: a 950 kcal restaurant plate eaten *as a snack* on top of three meals, on the smallest vegetarian plan. Nothing at half a serving or more can absorb it. The app says the day lands a bit over and that it's fine.
- A vegetarian who also avoids soy is slightly under on 7% of days (11% at 1,350 kcal).

## For the Developer

- Run `supabase/migrations/117_dairy_free_meals.sql` after 114 and after the deploy. It only adds rows and can be run twice.
- 17 meals need photos (el239 to el255). They show an emoji until then.
- `scripts/build-library.mjs` no longer rewrites 110 and 113, which are applied.

## Decision for Caden

- The recipes were checked on paper, not cooked. Somebody should cook a few before they are promoted.

## Checks

1,078 tests, tsc and eslint pass. Both builds pass (paywall on and off). Walked at 390 and 320 px. No new health, privacy or billing wording.

Screenshots: `docs/ui/job1/`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
