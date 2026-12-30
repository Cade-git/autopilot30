# Real user insights

Stacked on `feat/taste-learning` (Job 4). Rebase once the jobs before it have landed.

**Everything here is off until `NEXT_PUBLIC_INSIGHTS_ENABLED=true`.** The live Privacy Policy says "we do not use third-party analytics services", so merging this must not start any counting. Turn it on only after Legal's new policy is live.

## What changed

- **Vercel Web Analytics and Speed Insights.** They load after the page is up. While switched off, none of their code is downloaded.
- **Addresses are cleaned.** Only the name of a known page is sent. Search words, invite codes, reset links and anything after `?` or `#` are dropped. An unknown address is sent as `/other`.
- **Eleven funnel steps**, each counted once per browser and sent as a name with nothing attached: Landing, Quiz Start, Quiz Step 1 to 5, First Plan, Sign Up, Day 1 Meal Eaten, Day 7 Return.
  - A quiz step counts when it is finished.
  - Day 7 Return counts the first visit from 7 to 13 days after the first plan.
  - Demo and filming sessions never send funnel steps, and neither does someone changing old answers.
- **Error reports to Sentry, without Sentry's own code in the browser.** The browser sends a small report to our server, which cleans it again and passes it on. It holds the kind of error, the browser's own wording for it, the page, the place in our code, the browser family and the system. It holds no account, network address, cookie, typed text, food or weight. Wording that could quote a person is left out.
- **Browsers that send Global Privacy Control are left out** of all of it.

## Legal must approve before it is switched on

1. **Privacy Policy, section 4.** "we do not use third-party analytics services" stops being true. Browser storage also gains one entry, `easylean:steps`, the list of steps already counted. It stays after signing out.
2. **Section 5, Vercel.** Add visit counts and page speed. According to Vercel's documentation it receives the page, the site someone came from, rough location (country, region, city), device type, system and browser. It uses no third-party cookies, tells visits apart with a scrambled code made from the request, and drops that after 24 hours. For speed it also receives the network speed and which part of the page was slow.
3. **Section 5, Sentry.** A new provider, for error reports as described above.
4. **Section 10.** Say that we honor Global Privacy Control for this. The Do Not Track sentence is still true.
5. **Consumer Health Data Policy.** Vercel would learn that some browser finished the quiz, made a plan and marked a first meal eaten, with no name or account. Legal should decide whether that counts as consumer health data in states such as Washington, and whether it needs consent. If it does, that step can be removed in one line.
6. Whether people should be told, or asked, before counting starts.

No legal wording was changed in this PR.

## Caden decides

- **Vercel plan.** The funnel steps need Vercel Pro. On the free plan, page visits (50,000 a month) and speed still work, but the funnel does not. On Pro, events cost $0.03 per 1,000.
- **Sentry account.** Create a project and give its address (DSN) to the Developer. Until then no error reports are sent.

## Developer, once Legal agrees

1. In the Vercel project, switch on Web Analytics and Speed Insights.
2. Set `SENTRY_DSN` and `NEXT_PUBLIC_INSIGHTS_ENABLED=true`, then deploy again.
3. In Sentry, switch on "Prevent Storing of IP Addresses" as a second lock.
4. On the preview, check that the Vercel scripts load. They come from our own address, so the content policy did not need to change.

With both set, the build also publishes source maps so that Sentry can show the real line. The repository is already public.

No migration.

## Good to know

- Steps are counted per browser, so one person on a phone and a laptop counts twice.
- If the paywall is switched on later, a new Google sign-up without a chosen plan goes straight to the prices and is not counted as Sign Up.
- Private windows that refuse storage are not counted in the funnel.

## Checks

- All 1,170 tests pass, types and eslint are clean, and both builds pass, paywall on and off.
- Walked at 390px and 320px with counting on and stand-ins for Vercel's scripts. All 11 steps arrived in order, only page names were sent, and nothing contained the email, weight or invite code used. With Global Privacy Control, nothing loaded and nothing was sent.
- **Not checked:** the real Vercel scripts, a real Sentry project (both need the switches above), and counting a sign-up made with real Google sign-in.

Screenshots at 390px are in `docs/ui/job5/`. The screens look the same as before.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
