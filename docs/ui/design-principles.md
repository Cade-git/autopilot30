# EasyLean premium-simple

EasyLean is about ease. The UI should look like a top App Store app and still feel quiet: one job per screen, one obvious next tap, and nothing extra competing for attention. Where this rulebook and `docs/ui/ui-audit.md` disagree, pick the simpler option. Never drop legal, disclaimer, eligibility, refund, checkout, demo, sign-in, or the four nav tabs.

## 1. Less on screen

**Do:** show the next action and the content it acts on. **Don't:** stack a second summary of the same fact.

Today currently repeats progress in a pace card and a ring checklist. Merge them. Recipes belong in a sheet, not an inline expand that shoves the rest of the day down. Progressive disclosure is the layout rule, not a decoration. Source: [Apple HIG Layout](https://developer.apple.com/design/human-interface-guidelines/layout).

## 2. One primary action per screen

**Do:** one filled button (Mark Eaten, Continue, Get Started, Sign in). **Don't:** give Share, Swap, or Eating out the same visual weight.

Secondary actions stay outline or text. Tertiary actions stay links. Source: [Refactoring UI, 7 Practical Tips](https://medium.com/refactoring-ui/7-practical-tips-for-cheating-at-design-40c736799886).

## 3. Generous whitespace

**Do:** 16px screen padding, 16px between cards, 12px between stacked choices, 16–20px inside cards. **Don't:** fill empty regions with extra labels or helper cards.

Onboarding step 2 is almost blank today; fill it with the goal itself, not more chrome. Landing sections should breathe without 160px dead gaps. Source: [Kevin Powell, designs don't suck](https://kevin-powell.kit.com/posts/how-to-make-sure-your-designs-don-t-suck) and [DesignCourse on whitespace](https://dev.to/designcourse/i-refactored-over-500-ui-designs-in-30-days-heres-what-people-get-wrong-the-most-546e).

## 4. Restrained palette

**Do:** existing tokens only (`--page`, `--surface`, `--ink`, `--muted`, `--accent`, `--action`, `--pale`, `--streak`). **Don't:** add new brand colors, or put glass on content cards.

Glass is for floating chrome: nav, tab bar, sheets, toasts, review prompt. Content stays solid `--surface`. `--detail` is for placeholders only. Source: [Apple HIG Materials](https://developer.apple.com/design/human-interface-guidelines/materials).

## 5. Perfect type rhythm

**Do:** Fraunces 500 for titles and big numbers; DM Sans for everything else; one scale (display, large title, screen title, card title, body, caption). **Don't:** `font-extrabold` headings, or a new size for every screen.

Hierarchy comes from weight and `--muted`, not from making every label louder. Keep body near 16–17px and never set readable text below 12px, except the existing 11px Settings section labels. Source: [Apple HIG Typography](https://developer.apple.com/design/human-interface-guidelines/typography) and [Refactoring UI labels](https://refactoringui.com/previews/labels-are-a-last-resort).

## 6. Buttery 60fps motion

**Do:** animate `transform` and `opacity` only; sliding pills with `layoutId`; honor `prefers-reduced-motion`. **Don't:** animate height, width, top, or box-shadow on frequent interactions, and don't rotate meal cards.

Quiz steps may slide a few pixels. Tab changes cross-fade. The plan reveal may play once, stay skippable, and finish quickly. Source: [Apple HIG Motion](https://developer.apple.com/design/human-interface-guidelines/motion).

## 7. Delightful micro-interactions

**Do:** press scale ~0.97, check pops, a short plan-building beat, count-up numbers. **Don't:** confetti on every tap, looping pulses, or motion that delays the primary button.

Cal AI's useful idea is the handoff from "building your plan" to "your plan is ready," not its paywall or claims. Headspace keeps Today to one-tap actions. Things 3 uses whitespace and one clear control. Source: [Cal AI onboarding analysis](https://screensdesign.com/articles/cal-ai-onboarding-paywall-analysis/), [Headspace behind the design](https://developer.apple.com/news/?id=fkfnhq8u), [Things 3 review](https://www.macstories.net/reviews/things-3-beauty-and-delight-in-a-task-manager/).

## 8. Empty and loading states

**Do:** screen-shaped skeletons and one shared empty card (icon, title, one line, one outline action). **Don't:** a generic pulse block, or an empty chart that looks like an error.

Airbnb lets photography lead and keeps chrome quiet; meal photos should do the same. Source: [Airbnb clarity and charm](https://design.google/library/airbnb-invites-you-in) and [Flux Academy layout principles](https://www.youtube.com/watch?v=_V7HAKjyYrw).

## App-specific cuts

- Today: Share moves into the top bar; pace + rings become one card; meal card is the hero.
- Onboarding: one Continue, a reserved hint when it is disabled, large goal-weight entry.
- Meals: keep five mode pills; open recipes in a sheet; keep "How to make it".
- Landing: one hero CTA; sticky CTA uses the same glass as the tab bar and hides when `#price` is on screen.
- Keep Jump to Demo, checkout/Get Started, Sign in, Log in, and Today / Meals / Groceries / Progress.
