# Real user insights

Stacked on `ship/taste-learning` (#88). Merge #86, #87 and #88 first.

**Everything here is off until two things are true:** `NEXT_PUBLIC_INSIGHTS_ENABLED=true`, and Legal's notice is pasted into `lib/insights/notice.ts`. The live Privacy Policy says "we do not use third-party analytics services", so merging this starts no counting.

While it is off, none of the counting code is downloaded either.

## What changed

- **Asked first.** On the landing page, before sign-up, a card shows Legal's notice with "Don't allow" and "Allow", the same size. Nothing loads, is stored or is sent before "Allow". People who are signed in already are not asked; they can switch it on in Settings.
- **Change it any time.** "Allow usage counts" is in Settings, and at the end of the Privacy Policy and the Consumer Health Data Privacy Policy, so no account is needed. Off stops everything and deletes the stored steps, also those of the person's other phones. Given offline, the server is told on the next visit.
- **Global Privacy Control** is read by our server from the request as well as by the page. Those browsers are not asked, counted or reported.
- **Funnel steps are ours, not Vercel's.** Vercel can't delete one person's events, so the eleven steps go to our own table `usage_events`: a step's name, the day, a random device number, and the account once there is one. They are deleted with the account, are in the data download, and go after 90 days when no account was made. This also means the funnel doesn't need Vercel's paid plan.
  - Landing, Quiz Start, Quiz Step 1 to 5, First Plan, Sign Up, Day 1 Active, Day 7 Return.
- **Vercel Web Analytics and Speed Insights** get page visits and speed only. Vercel's own Next.js component sent the real address of an unknown page next to the cleaned one. It now gets the cleaned page name in every field.
- **Error reports to Sentry** through our server. A message is kept only when the whole sentence is one a browser writes itself, so nothing can hide behind a known beginning. Each report tells Sentry not to work out a network address.
- **The demo and filming** send nothing: no visits, steps or errors.
- **Sign-out** clears the steps, the device number and the choice from the browser.

## Before it is switched on

1. **Legal:** paste the notice from `household-legal/analytics-additions.md` into `lib/insights/notice.ts`, and the Privacy Policy text into `app/privacy/privacy.md` with a new `PRIVACY_VERSION`, in one release. I did not have that file, so I changed no legal wording. My own labels to check: "Allow", "Don't allow", "Allow usage counts", "What this means", and the line for Global Privacy Control.
2. **Legal should also know:** page visits at Vercel and error reports at Sentry hold no account or device number, so they can't be found or deleted for one person. Choices made without an account are kept, with the random number only.
3. **Developer:** apply `123_usage_events.sql` after 120. In Vercel, switch on Web Analytics and Speed Insights. Set `SENTRY_DSN` and `NEXT_PUBLIC_INSIGHTS_ENABLED=true`, then deploy again.
4. **Sentry:** switch on "Prevent Storing of IP Addresses" in the project's Security & Privacy settings. There is no Sentry project yet, so I could not do this.

No migration has been run on the live database.

## Caden decides

- **Sentry account.** Create a project and give its address (DSN) to the Developer. Until then no error reports are sent.

With both set, the build also publishes source maps so that Sentry can show the real line. The repository is already public.

## Good to know

- Steps are counted per browser, so one person on a phone and a laptop counts twice.
- If the paywall is switched on later, a new Google sign-up without a chosen plan goes straight to the prices and is not counted as Sign Up.
- Private windows that refuse storage are not counted in the funnel.

## Checks

All tests, tsc, eslint and the production build pass after the move to the current `mvp-app`. The walk below was done before that move, so repeat it before switching on.
- Walked in Chrome at 390px and 320px with counting on, stand-in notice text and stand-ins for Vercel's scripts. Nothing was sent or loaded before "Allow". All 11 steps then arrived in order. An address with an email in it arrived as `/other` in every field. After switching off, nothing more was sent. With Global Privacy Control, nothing was asked, loaded or sent.
- **Not checked:** the real Vercel scripts, a real Sentry project (both need the switches above), and counting a sign-up made with real Google sign-in.

Screenshots at 390px are in `docs/ui/job5/`. The screens look the same as before.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
