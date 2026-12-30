# Add to Home Screen: the full iPhone guide

Branch `feat/a2hs-guide`, for `mvp-app`. It was asked for "after #86 lands". #86 hasn't been merged yet and this needs its prompt coordinator, so the branch starts from `ship/daily-habit`. **Merge #86 first**; until then the comparison also shows #86's changes.

Built to `docs/a2hs/SPEC.md`. It replaces the install card and guide from #86.

## What changed

- **A small card after the checklist on Today**, from day 2 or after the first finished day. It waits until the plan is saved, the phone is online and nothing else has been open for two seconds.
- **Three steps, one at a time**, for Safari on an iPhone: Share (or "•••", then Share, for iOS 26), Add to Home Screen, Add.
- **Inside Instagram, TikTok, Facebook and similar apps** it explains how to open Safari, with "Copy link". Only the address of Today is copied.
- **Android** gets the browser's own install question. Nothing appears by itself on an iPad, a computer, or Chrome on an iPhone. "Add to Home Screen" on Progress works on all of them, and is hidden once the app is installed.
- **Two offers at most, six days apart.** Whoever closed the old banner gets one offer of the new guide. Opening the guide from Progress or Settings is never limited.
- **One question a day.** The card, the welcome, the reminder card and the review question all go through `lib/ui/promptCoordinator.ts`. `lib/review/*` is unchanged.
- **"You're all set."** appears once, the first time the app is opened from its icon. People who have it installed already see it once too.
- **The app opens on `/today?source=homescreen`**, upright. Its identity and recipe sharing are unchanged.
- **Start pictures** for 13 iPhone sizes, plus the 8 iPad sizes from #86.
- **Counts stay on the phone** (`easylean:a2hs:events`): totals only. Nothing is sent. Nothing is counted in the demo or with Global Privacy Control.

## Where it differs from the spec

- **The "Add recipe from link?" row doesn't hold the card back.** On an iPhone that row is always there until somebody hides it, so most people would never have seen the card.
- **The iPad start pictures stay**, because #86 already has them.
- **Chrome and other browsers on an iPhone** get the "Open in Safari" sheet when somebody opens the guide from Progress. The spec left this open.
- **If the review question is due on the same day as the second offer**, the review goes first, as the spec says. The offer comes on a later day.

## For the Developer

- No migration, no new variable, no server change.
- `sharp` 0.35.6 is now a named dev dependency. It was already installed through Next.js. After changing the icon or adding a phone size, run `node scripts/generate-splash.mjs`.

## Checks

1,141 tests, tsc and eslint pass. Both builds pass (paywall on and off).
- Walked in Chrome at 390 and 320 px with an iPhone's, an iPad's and an Android phone's browser name, over several days: Safari, Instagram, TikTok with copying blocked, Android with and without the install question, opened from the icon, and somebody who had closed the old banner. Every button is at least 44 px. All three steps fit an iPhone SE (320 × 568) without scrolling.
- **Not checked:** a real iPhone or Android phone. Adding the icon, the start pictures, the welcome after a real installation, VoiceOver and 200% text need one. The list is in section 5 of the spec.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
