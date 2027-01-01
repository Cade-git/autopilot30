# EasyLean: guided iPhone “Add to Home Screen”

Implementation spec for Claude’s daily-habit work. Based on `mvp-app` at `0617bf1`. Use `APP_NAME` everywhere the app name appears below.

**Existing setup:** `app/layout.tsx` already has the 180px Apple icon, web-app metadata, default status bar and `viewport-fit=cover`. `public/manifest.json` has regular and maskable Clean 1 (Minimal Feather) icons. `components/pwa/{InstallProvider,InstallBanner,InstallGuideModal}.tsx` and `lib/pwa.ts` are the current, less targeted install flow. Replace that UI with one guided flow; retain Progress as a manual entry. There are no splash screens yet.

![Overview](mockups/overview.png)

## 0. What was built differently (January 2027)

These lines win over the sections below.

- **One card, one answer.** At most one automatic card, for one day. Closing it, or closing the guide opened from it, is final on that device. So is going through the guide to Done, or copying its link, wherever it was opened from; closing a guide opened from Settings or Progress early answers nothing, but no card follows it that day. The answer is not on the account: settings never sync (`lib/sync.ts`), and that would need a database change. A second phone or browser makes its own offer, and the card can come back after Safari clears the site's storage, which it may do after about a week away. An answer to the old banner counts too: no fresh offer. Settings and Progress always open the guide in a browser tab.
- **The shared `Sheet`** instead of a separate dialog, so its Close button says "Close" and Back sits beside Next.
- **No 2-second wait.** The card is inline, never over anything, and appears with the other Today cards, so nothing moves later. On Android the browser's install question comes a moment after the page, so the cards wait for it, at most 3 seconds from the start of the app; otherwise another card would take the day's one place every time.
- **More browsers.** Chrome and other browsers on iPhone and iPad have their own steps and get the card too: onboarding promises iPhone owners to show them how. Samsung Internet, other Android browsers and computers have steps from Settings and Progress.
- **Not built:** the first-launch toast, the on-device counters, and the manifest's `source=homescreen` and portrait lock.

## 1. When to show it

**Eligibility.** Check in this order, on the client after hydration; render nothing before then.

1. If `matchMedia("(display-mode: standalone)")` or `navigator.standalone === true`, never show install UI. Reuse and extend `lib/pwa.ts`; recheck on `pageshow`, `visibilitychange` and display-mode changes.
2. Detect in-app browsers **before** Safari, because many include “Safari”. Match Instagram, TikTok (`musical_ly`, `BytedanceWebview`, `TikTok`, `trill_`), Facebook (`FBAN`, `FBAV`, `FB_IAB`), Snapchat, LinkedIn, Pinterest, X/Twitter, Line, and iOS web views that lack the `Safari/` token. On iPhone, show “Open in Safari”.
3. iPhone Safari requires iPhone/iPod plus `Version/… Safari/`, excluding Chrome (`CriOS`), Firefox (`FxiOS`), Edge (`EdgiOS`), Opera (`OPiOS`) and other named browsers. Don’t branch instructions on iOS version; one robust guide covers all layouts.
4. Android/Chrome uses the native prompt below. Desktop, iPad and other iOS browsers get no automatic prompt.

**Timing.** Only on `/today`, viewing the current day, for a signed-in user with completed onboarding and consent. Eligible when `currentDay >= 2` (actual current plan day) **or** the existing `hasCompletedDay` is true. Wait until data is ready, the user is online and `app.syncPending` is false, so the latest plan has reached the account. Wait 2 seconds on a settled screen. Show a small inline card after Daily Checklist, replacing the existing banner lower on Today. The card never blocks the page; the sheet opens only after a tap.

Never show during onboarding, Finish Setup, plan reveal, mid-workout (`lib/review/workoutGate.ts`), `/demo`, `/film`, demo/filming/sample data, consent or keyboard-open states, or while another sheet, check-in, clipboard offer or update banner is active. If a workout starts or the user leaves Today, hide the install UI and close its sheet without counting a dismissal.

**Frequency.** Maximum **two automatic offers** per device.

- Record an offer when the card is ≥50% visible for 1 second. Keep that same offer for the current session; tab changes and reloads don’t create another offer.
- **Not now**, card X, sheet X, Escape, swipe-down or backdrop closes both card and sheet and counts as one dismissal. First dismissal: offer once more after **6 days (144 hours)**. Second dismissal: never again automatically.
- **Done** on step 3 also ends the current offer, with the same delay and limit; it is not proof of installation.
- If an ignored offer ends with its session, schedule the unused second offer 6 days after the first impression. If the second offer ends, stop.
- Manual **Add to Home Screen** on Progress still works for non-standalone users, including after automatic offers end. It doesn’t increase the automatic count.
- Previously dismissed users get **one fresh automatic offer** under the new rules (decision 12/29): if legacy `easyLean.installBannerDismissed` or `settings.installBannerDismissed` is set, treat the user as never offered by the new flow (dismiss count 0), so they get one automatic offer; if they dismiss it, stop automatic offers. Keep manual access from Progress. Stop writing the account-synced legacy setting.

**Installed.** Hide immediately on standalone detection or Android `appinstalled`. iOS Safari does not report a completed Add to Home Screen, and the installed app has separate local storage. Therefore Safari itself cannot reliably know about an iOS install; its prompts stop within the two-offer limit. Don’t mark installed when the user taps Next or Done.

**Review coordination.** Use a shared client coordinator, `lib/ui/promptCoordinator.ts`, claimed synchronously before either prompt renders.

- Allow only **one** of install, review, or first-launch welcome per session **and** per local calendar day. Once claimed, the slot stays claimed after dismissal.
- On a fresh eligible day, give the **first** install offer priority if both are due; defer the review to a later day. On later days, if the review is due, give the review priority and defer install. Manual install opening is unavailable while a review is visible; opening it manually claims the slot and defers review.
- A deferred offer doesn’t consume an attempt. Don’t change review eligibility, copy or submission rules.
- Update `components/review/ReviewPromptHost.tsx` to consult this coordinator in both directions. Hiding only the install card is insufficient because the current review host can open independently.

**Android/Chrome.** Keep the existing early `beforeinstallprompt` listener in `InstallProvider`: call `preventDefault()`, save the event, and apply the same timing and frequency rules. Card copy: title **Keep EasyLean close**, body **Add it to your Home Screen and open your plan in one tap.**, action **Install**. A tap calls the saved prompt once and clears it. On dismissal or native cancellation, apply the dismissal rules. With no saved event, show no automatic card; manual Progress access shows title **Add to Home Screen**, text **Open your browser menu and choose Install app or Add to Home screen.**, button **Got it**. Android in-app browsers with no native event: use the in-app variant with Safari replaced by **your browser**.

**Storage.** All device-only. Wrap access in try/catch with an in-memory fallback; sync across tabs with the `storage` event.

| Key | Contents |
|---|---|
| `easylean:a2hs:state` | localStorage: `{v:1, offers, dismissals, active, shownAt, retryAt, stopped }` |
| `easylean:a2hs:session` | sessionStorage: active offer identifier, so the same offer survives reloads |
| `easylean:a2hs:installed` | localStorage: first detected standalone/appinstalled timestamp |
| `easylean:a2hs:welcome` | localStorage: welcome toast displayed |
| `easylean:a2hs:events` | localStorage: capped device-only event counters (section 4) |
| `easylean:prompt-slot` | localStorage: `{kind, localDate, sessionId}`; also keep the session ID in `easylean:prompt-session` (sessionStorage) |

Treat an active stored offer whose session no longer matches as expired. The existing account-deletion wipe in `lib/wipeDevice.ts` clears local and session storage. Don’t sync these keys to the account.

## 2. Guided sheet and exact copy

![Entry on Today](mockups/01-entry.png)
![Step 1](mockups/02-step-1.png)
![Step 2](mockups/03-step-2.png)
![Step 3](mockups/04-step-3.png)

**Entry card:** title **Keep EasyLean close**. Body **Add it to your Home Screen and open your plan in one tap.** Action **Show me how** (text button, leaving Today’s main task as the primary action). Dismiss: X.

**Sheet header, all steps:** title **Add to Home Screen**. Subtitle **Your day’s plan is one tap away.** Progress **Step 1 of 3**, **Step 2 of 3**, **Step 3 of 3**.

| Step | Heading | Instruction | Helper text | Illustration |
|---|---|---|---|---|
| 1 | **Open Share** | Tap **Share** in Safari’s toolbar. If you don’t see it, tap **•••**, then **Share**. | Toolbar hidden? Scroll up slightly to show it. | Share icon, or ••• → Share, covering iOS 26 compact and earlier layouts |
| 2 | **Choose Add to Home Screen** | Scroll down the Share menu and tap **Add to Home Screen**. | Don’t see it? Look under **View More**. | Simplified Share menu with Add to Home Screen highlighted |
| 3 | **Add EasyLean** | Tap **Add**, then open **EasyLean** from your Home Screen. | If you see **Open as Web App**, leave it on. | Simplified Add screen with the real EasyLean icon |

- **Primary:** **Next** on steps 1–2; **Done** on step 3. **Back** on steps 2–3 replaces the icon at the header’s left.
- **Dismiss:** **Not now** on every step, plus the header X. No automatic advancing.
- **Optional pointer:** step 1 only, below the controls: downward arrow and **Safari’s toolbar is usually at the bottom**. The text stays generic because users can place Safari’s tabs at the top. Drop this extra pointer first on very short screens.
- Use the same coordinator and timing for the in-app card, with card title **Open in Safari**, body **Open EasyLean in Safari to add it to your Home Screen.**, action **Show me how**.

![In-app browser](mockups/05-open-in-safari.png)

**In-app sheet:** title **Open in Safari**. Subtitle **Finish adding EasyLean from Safari.** Illustration: a generic browser menu. Instructions: **1.** **Open this app’s menu using ••• or Share.** **2.** **Choose Open in Safari or Open in browser.** Helper **Can’t find that option? Copy the link into Safari.** Primary **Copy link** → **Link copied**; dismiss **Not now** and X. Copy failure: **Couldn’t copy. Type easylean.app into Safari.** On a successful copy, keep the sheet open. Copy only the clean same-origin URL `/today` (resolved against `SITE_URL`) on a user tap; don’t copy tokens or private query parameters. No custom URL-scheme redirects.

**Visuals.** 24px side padding, 32px top sheet corners, 28px Fraunces 500 step headings, DM Sans 17px body. Use only the supplied tokens; white text goes on `--action`. Card and illustrations are solid; glass is for the floating sheet and nav, blur ≤16px. One filled button. Build a dedicated native `<dialog>` for this feature rather than changing shared `components/ui/*` defaults. At 320×568 and large text, let the sheet scroll inside `max-height: calc(100dvh - env(safe-area-inset-top) - 12px)`; keep every control reachable and nothing clipped. All targets ≥44×44px.

**Accessibility.**

- Dialog: `aria-labelledby` = sheet title, `aria-describedby` = subtitle and current instruction. Make background content inert and lock its scroll.
- Keep DOM order the same as visual order: **Back** (steps 2–3) → **Close** → step heading → **Next/Done** → **Not now**. On open and on every step change, focus the heading, whose text includes a visually hidden **Step N of 3.** Trap Tab and Shift-Tab.
- VoiceOver: card **Dismiss Home Screen suggestion**; card action **Show me how to add EasyLean to your Home Screen**; sheet X **Close Home Screen guide** (in-app: **Close Safari instructions**); Back **Previous step**. Illustrations, progress bars and pointer are `aria-hidden="true"`; keep text progress readable. Copy results use a polite live region.
- Escape closes; return focus to the opener, or to Today’s heading if the entry card has disappeared. Visible focus ring in `--link`.
- Motion: sheet enters with `translate3d(0, 24px, 0)` and opacity over 280ms; steps crossfade/slide 12px over 200ms; press uses scale .98. **Reduced motion:** no sliding, scaling or pulsing; show and close instantly or use a ≤100ms opacity fade. Illustrations are static.

## 3. Installed app

![Splash](mockups/06-splash.png)
![Home Screen](mockups/07-home-screen.png)
![First launch](mockups/08-first-launch.png)

**Icons.** Reuse the existing opaque RGB `public/apple-touch-icon.png` (**180×180**, required), `/icons/icon-192.png`, `/icons/icon-512.png`, and separate maskable `/icons/icon-maskable-192.png` and `-512.png`. No extra Apple sizes are needed. Keep square, full-bleed source icons; iOS applies its own corner mask. Don’t redraw the feather.

**Manifest.** Change only the fields needed; preserve `id: "/today"`, description and the existing `share_target`.

```json
{
  "name": "EasyLean",
  "short_name": "EasyLean",
  "id": "/today",
  "start_url": "/today?source=homescreen",
  "scope": "/",
  "display": "standalone",
  "orientation": "portrait",
  "theme_color": "#f5f5f7",
  "background_color": "#f5f5f7"
}
```

Use `source=homescreen`, **not** `utm_source` or `ref`, so last-click attribution is unchanged. The existing service worker caches navigations by pathname, so the query parameter is compatible with its `/today` cache.

**Status bar: `default`.** Keep `appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: "default" }` and the legacy `apple-mobile-web-app-capable=yes`. Default keeps dark status-bar text readable on the light UI. `black-translucent` uses white status text and would reduce contrast. Set no dark-mode override.

**Safe areas.** Keep `width=device-width, initialScale=1, viewport-fit=cover`; don’t disable zoom. Keep html/body background `#f5f5f7`. Preserve TopBar’s top inset and the bottom nav’s bottom inset. Add scoped padding to left and right:
`padding-left: max(24px, env(safe-area-inset-left)); padding-right: max(24px, env(safe-area-inset-right)); padding-bottom: calc(16px + env(safe-area-inset-bottom));`
Apply bottom safe area once to the actual sheet. Mockup sheets end above the illustrated Safari toolbar; in the app, the sheet sits at the bottom of the web viewport.

**Splash.** Light only: centered existing EasyLean feather icon, 112 CSS px wide with rounded corners, on `#f5f5f7`, no text. Use the **same light image in dark mode**, with no `prefers-color-scheme` condition, because EasyLean itself is light.

| CSS size (portrait) | DPR | PNG pixels | Examples |
|---|---:|---|---|
| 320×568 | 2 | 640×1136 | iPhone SE (1st gen) |
| 375×667 | 2 | 750×1334 | SE (2nd/3rd gen), 8 |
| 414×736 | 3 | 1242×2208 | 8 Plus |
| 375×812 | 3 | 1125×2436 | X, 11 Pro, 12/13 mini |
| 414×896 | 2 | 828×1792 | XR, 11 |
| 414×896 | 3 | 1242×2688 | XS Max, 11 Pro Max |
| 390×844 | 3 | 1170×2532 | 12, 13, 14, 16e, 17e |
| 428×926 | 3 | 1284×2778 | 12/13 Pro Max, 14 Plus |
| 393×852 | 3 | 1179×2556 | 14 Pro, 15, 15 Pro, 16 |
| 430×932 | 3 | 1290×2796 | 14/15 Pro Max, 15/16 Plus |
| 402×874 | 3 | 1206×2622 | 16 Pro, 17, 17 Pro, 18 Pro |
| 420×912 | 3 | 1260×2736 | iPhone Air |
| 440×956 | 3 | 1320×2868 | 16/17/18 Pro Max |

Unknown devices, including foldables, use iOS’s default launch appearance.

**Generate and serve.** Keep one size table in `lib/ui/splashSizes.json`. Add `scripts/generate-splash.mjs`: read local `public/icons/icon-512.png`, mask its corners, composite onto `#f5f5f7`, and write opaque PNGs to `public/splash/apple-<W>x<H>.png`. Use Sharp as an explicit pinned **devDependency** for regenerating assets (it is currently only an indirect dependency). Commit the generated PNGs; normal builds and runtime need no generator, browser or network. If generating during every build is preferred instead, make Sharp a build-installed dependency and run the same script in `prebuild`; never generate in a request handler. Don’t precache all splashes or change the service worker.

Emit links through existing metadata: `appleWebApp.startupImage`, each `{ url, media }`, for example:

```html
<link rel="apple-touch-startup-image" href="/splash/apple-1170x2532.png"
 media="(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)">
```

iOS may snapshot icons and splash screens when added; delete and re-add the app when verifying asset changes on a device.

**First launch.** After the first standalone launch reaches a ready Today, show **You’re all set.** using the existing toast once, for 4 seconds, above the four-tab nav, without moving focus. Use `role="status"` / polite live announcement. If consent, sign-in, workout or another prompt is blocking, wait; mark `easylean:a2hs:welcome` only when displayed. If the day’s prompt slot is already taken, postpone the toast to the next day. Existing installed users see it once after this release. Don’t request notification permission at the same time.

iOS keeps Home Screen app storage separate from Safari after copying sign-in cookies at installation (iOS 17.2+). Rely on existing account sync and verify sign-in on each iOS version.

## 4. Measurement

**No analytics module exists on this branch.** `app/privacy/privacy.md` says EasyLean uses no third-party analytics services. The closest existing measurement files are `lib/refHeadCapture.ts`, `components/share/RefCapture.tsx` and backend `lib/server/attribution.ts`; leave referral attribution unchanged.

Create `lib/ui/a2hsEvents.ts` for **device-local counters only** (decision 12/29: keep on-device for now; any future analytics is first-party only and comes later after Legal review). Claude/backend would own any future server-side collection; none is proposed here.

| Event | When |
|---|---|
| `a2hs_shown` | Entry card reaches the visibility threshold, once per offer; also once when the manual guide opens |
| `a2hs_steps_viewed` | Each guide step first appears during an opening; deduplicate Back/Next |
| `a2hs_dismissed` | Entry or guide dismissed; at most once per offer |
| `installed` | Once, on first detected standalone launch or `appinstalled`, whichever occurs first in that storage context |

Store only aggregate counts keyed by allowed enums: `platform: ios-safari | android-chrome | in-app`, `entry: auto | manual`, `step: 1 | 2 | 3`. No user ID, health data, raw user agent, URL or timestamped browsing history. Record nothing before consent or in demo/film, and never transmit events. Respect any existing consent gate; if `navigator.globalPrivacyControl` is enabled, skip optional event recording while keeping the functional frequency storage. Don’t add third-party SDKs or network calls.

These local counters won’t give the team conversion rates. Server reporting would require a separate backend change and Legal review, plus matching privacy-policy updates. Even then, iOS storage separation would prevent reliably joining a Safari dismissal to an installed launch.

## 5. Acceptance and QA

- [ ] Eligible only after day 1 completion or from day 2; no appearance in blocked contexts.
- [ ] Correct Safari, Android and in-app variants; standalone users never see install prompts.
- [ ] Dismissal retry occurs after 6 days; two dismissals stop automatic prompts; users with a legacy dismissal get exactly one new automatic offer.
- [ ] Install, review and welcome never stack, in either priority order, across tabs and reloads.
- [ ] Exact copy, three illustrated steps, 44px targets, no horizontal overflow, no covered content at 320–440px.
- [ ] Manifest preserves ID and sharing; launch opens `/today`; icons and matching splash render.
- [ ] Toast appears once; four bottom tabs and paywall-off behavior remain unchanged.
- [ ] No external requests; analytics remain local; existing attribution unchanged.
- [ ] `npm test`, lint, TypeScript and `npm run build` pass. Update existing tests in section 6.

| Device / OS | Browser | Cases |
|---|---|---|
| iPhone SE, 320×568 emulation | Safari | Smallest layout, internal scrolling, 200% text, matching splash |
| iPhone SE 2/3, 375×667, iOS 17 | Safari | Direct Share, Add, default status bar, sign-in persistence |
| iPhone 15, 393×852, iOS 18 | Safari | Bottom and top tab layouts, hidden toolbar, first-day completion and day 2 |
| iPhone 15, iOS 26 | Safari | Compact ••• → Share; Bottom/Top direct Share; Open as Web App on |
| iPhone 16 Pro Max, 440×956, iOS 26 | Safari and installed | Splash match, Home Screen icon, safe areas, one-time toast; remove and reinstall |
| iPhone 15 / SE, iOS 17, 18, 26 | Instagram and TikTok in-app | Open in Safari variant, copy success and clipboard failure, continue in Safari |
| Any of the above | Safari | Day 1 incomplete, onboarding, workout, /demo, /film, offline, pending sync |
| Any of the above | Safari and installed | Review due on day 3 and review retry; prompts never appear together |
| Any of the above | Safari | Mock clock: dismiss → before 6 days hidden → after 6 days shown → second dismiss never shown |
| iPhone 15 and SE 320 | Safari, reduced motion | Sheet, step changes and toast have no movement; all content remains readable |
| iPhone 15 and 16 Pro Max | Safari, VoiceOver | Read order, labels, focus trap, Escape/close, restored focus, toast and copy announcements |
| iPhone 15 | Safari, system dark mode | Light splash and app remain readable with default status bar |
| Android phone | Chrome | Native prompt, accept, cancel, no event fallback, appinstalled stops prompts |

Use real iPhones for installing and splash checks; emulation alone can’t verify iOS Home Screen behavior.

## 6. File plan

Ownership below follows the current UI/backend split; the repo has no CODEOWNERS file.

| File | Change | Owner |
|---|---|---|
| `components/install/AddToHomeSheet.tsx`, `InstallCard.tsx`, `InstallIllustrations.tsx`, `install.css` | **New.** Lazy-load sheet; local inline SVG illustrations | UI |
| `lib/ui/useInstallPrompt.ts` | **New.** Detection, eligibility, frequency and state | UI |
| `lib/ui/promptCoordinator.ts`, `lib/ui/a2hsEvents.ts` | **New.** Shared prompt slot and local counters | UI, coordinate with Claude |
| `components/install/FirstLaunchWelcome.tsx` | **New.** Standalone detection and one-time toast | UI |
| `components/pwa/InstallProvider.tsx`, `InstallBanner.tsx`, `InstallGuideModal.tsx`, `lib/pwa.ts` | Replace or adapt existing flow; preserve Progress manual entry and native event capture | UI |
| `app/today/page.tsx`, `app/progress/page.tsx` | Mount new card; route manual entry through the same variants | UI |
| `components/layout/AppShell.tsx` | Mount first-launch welcome inside ToastProvider | Shared UI |
| `components/review/ReviewPromptHost.tsx` | Add mutual exclusion only; leave `lib/review/*` unchanged | **Claude/backend** |
| `public/manifest.json` | Update manifest; preserve recipe sharing | **Claude** |
| `app/layout.tsx` | Add startup image metadata; retain existing Apple metadata | Shared; Claude coordinates |
| `lib/ui/splashSizes.json`, `scripts/generate-splash.mjs`, `public/splash/*` | **New.** Generate and commit splash assets | UI; Claude for any build change |
| `package.json`, lockfile | Add pinned Sharp dev dependency only if using the proposed generator | **Claude/backend** |
| `tests/*` | Update `tests/overnight-upgrade.test.ts`, `tests/launch.test.ts`; add flow tests. Keep `tests/push-notifications.test.ts` and share-target tests passing | **Claude/backend** |
| `public/sw.js`, `public/icons/*`, `lib/store.tsx`, `lib/sync.ts` | **No change.** Read existing state only | **Claude/backend** |

No changes to `app/api`, `lib/server`, `lib/calc`, `lib/data`, `proxy.ts`, Supabase, Stripe or onboarding logic.

**Mockup source:** [mockups/source.html](mockups/source.html), self-contained, using the repo’s built DM Sans and Fraunces files from an existing local Next.js build and the actual app icon. Browser frames are simplified illustrations. Rendered at 390×844, 3×.
