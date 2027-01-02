# Ideas for later

Ideas that were considered for EasyLean and not built yet, best first. An independent review scored each one on how it feels, how well it fits the promise ("we do the planning"), safety and effort.

**Size:** S is a day or less, M is a few days, L is more.

## Do next

1. **Quickest dinners first in the swap sheet (S).** Up to three of the fastest meals that fit go on top. It makes the reminder's "swap it for something quick" true. Needs one new word, "Fastest", for Legal. Touches `lib/kitchen.ts`, which held branches also edit.
2. **Share only what is left to buy (S).** Leave ticked food out of a shared grocery list, and start it with "Week N grocery list". This reverses an earlier choice to share the whole list, so it needs the founder's yes. No advertising line in the message.
3. **A "This week's dinners" picture to send (M).** Photos and names, no numbers. It replaces the calorie share that was on the plan reveal. New layout and three new lines of copy. For a shared household it must show that household's dinners.
4. **Peek at tomorrow (M).** Read only: a future day can't be ticked. Swapping on a future day has to be tested from start to finish first.

## Worth doing, with a condition

5. **Plan reveal opens on food (S).** The dinners move above the numbers, so the natural screenshot has no weight in it. The estimate card moves down, so Legal has to agree, and sign-ups should be compared before and after.
6. **Freeze tip out of the aisle (M).** Show it after the shop, not while ticking meat. The words stay the same but the timing of a food-safety line changes, so Legal comes first. It also has to reach people who never finish their list.
7. **Grocery progress that stays at the top (M).** The count and bar stick under the header. Design it at 320 x 568 first. Conflicts with `ship/household`.
8. **Week strip with weekday letters and done marks (M).** Seven pills on a 320 px screen, plus new screen reader labels.
9. **Pantry staples asked once (M).** Oil, salt and spices are not on the list every week. Changes the item counts and `lib/groceries.ts`, so only after `ship/household` lands.
10. **Aisles in walking order (S).** Produce first, frozen last. Stores differ, so the gain is uncertain.
11. **Send tonight's recipe (S).** For whoever is home first. Recipes imported from a link need Legal's view on passing them on.

## The big one

12. **Busy nights (L).** Pick the weekdays that are always hectic and those dinners become quick ones. This is the best "we do the planning" idea here and the riskiest: new saved data, changes to the planner, and conflicts with all three held branches. Start only after those land, with the planning rule and its tests first. It must never clear grocery ticks.

## Small cuts

13. **Finish the shop by itself** when the last item is ticked, without tapping "Done shopping". This changes when food counts as being at home, so it needs tests.
14. **Remove the two week arrows on Groceries.** The week buttons already do the same. Check with a screen reader first.

## Decided against

- **First name on the plan.** New personal data and changes to locked legal text.
- **A text size button on Groceries.** The phone's own text size setting should do this.
- **Copy one item at a time for pickup orders.** Unproven, and it crowds a row that has to stay simple.
- **Vibration on a tick.** iPhones ignore it on the web.
- **A share prompt after the first dinner.** Asking on day one is a nag.
