# EasyLean UI audit: instructions for the \`ui/great-polish\` pass

Screenshots are compressed to 256-color PNG, max width 1170px.

Prepared by EasyLean Website & App UI for ChatGPT Codex. Written spec only. No code was pushed and no PR was opened.

- **Baseline audited:** \`mvp-app\` at \`ca8bdc03\` (Merge PR #57, ui/keyboard-nav), live at https://easylean.app on Dec 28, 2026.
- **Branch:** create \`ui/great-polish\` from the latest \`mvp-app\`.
- **Screenshots:** \`docs/ui/ui-audit-shots/\`. Mobile shots are 390x844 at DPR 3 (1170x2532 px). Desktop shots are 1280x800 at DPR 1. The public pages were captured live. Signed-in screens (\`/today\`, \`/meals\`, \`/groceries\`, \`/progress\`, \`/settings\`, \`/account\`) and \`/agree\` (which redirects signed-out visitors to \`/signin\`) were audited from source, and file:line references point to \`ca8bdc03\`.
- **Why:** Caden's mom tested the app and said it is "good but not great." The target is a top App Store app at Cal AI's level of polish.

Screenshot index (all in [\`ui-audit-shots/\`](ui-audit-shots/)):

| File | What it shows |
|---|---|
| \`landing-m.png\`, \`landing-d.png\` | Landing hero, mobile and desktop |
| \`landing-full-m.png\` + \`landing-full-m-part0..11.png\` | Full mobile landing page, cut into readable slices |
| \`landing-full-d.png\` + \`landing-full-d-part0..9.png\` | Full desktop landing page, cut into slices |
| \`landing-scrolled-sticky-m.png\` | Mobile landing mid-scroll: the diet pill row is clipped, and the fixed nav covers content |
| \`signin-m.png\`, \`signin-d.png\` | Sign-in |
| \`signup-m.png\` | Sign-up with the clickwrap checkbox |
| \`terms-m.png\`, \`terms-d.png\` | Terms (legal page chrome) |
| \`agree-m.png\` | \`/agree\` redirects signed-out visitors to \`/signin\`, so this is the sign-in page |
| \`onboarding-1-m.png\`, \`onboarding-1-d.png\` | Quiz step 1, empty |
| \`onboarding-1-filled-m.png\` | Step 1 filled, with the weight field still focused |
| \`onboarding-1-blurred-m.png\` | Step 1 filled after blur: Continue is enabled and blue |
| \`onboarding-2-m.png\`, \`onboarding-2-filled-m.png\` | Step 2, goal weight |
| \`onboarding-3-3-m.png\`, \`onboarding-3-selected-m.png\` | Step 3, activity |
| \`onboarding-4-4-m.png\`, \`onboarding-4-selected-m.png\` | Step 4, gym access |
| \`onboarding-5-5-m.png\`, \`onboarding-5-selected-m.png\` | Step 5, food preference |
| \`onboarding-6-6-m.png\`, \`onboarding-6-selected-m.png\` | Step 6, meals per day |
| \`onboarding-7-7-m.png\`, \`onboarding-7-selected-m.png\` | Step 7, foods you like or avoid |
| \`after-quiz-m.png\` | \`/onboarding/plan\`, the Day-1 plan reveal (full page) |

Test values used in the quiz: Female, age 30, 5 ft 10 in, 200 lb, goal 180 lb, Lightly active, No gym, Standard, 3 meals + snack. No account was created and no sign-up was submitted.

---

## 1. Guardrails for Codex

These rules override anything later in this document. If an item below seems to need a forbidden change, do the visual part only and leave a note in the PR description.

1. **Do not modify** \`lib/calc.ts\`, \`lib/data/*\`, \`app/api/*\`, \`lib/server/*\`, \`proxy.ts\`, the logic in \`lib/store.tsx\`, any Supabase or Stripe code, legal text, or \`tests/*\`. The only exception for tests is keeping them passing. If a test asserts on a class name or DOM structure you changed for visual reasons, prefer adjusting the markup so the existing assertion still holds. If that is impossible, stop and report it. Do not rewrite the test.
2. **Keep these exactly as they are:**
   - \`APP_NAME\` from \`lib/config.ts\`. Always render the name through \`APP_NAME\` and never hard-code it.
   - The wellness disclaimer (\`components/ui/Disclaimer.tsx\`) and the clickwrap text (\`components/legal/Clickwrap.tsx\`, \`lib/clickwrap.ts\`), word for word.
   - The eligibility copy from \`ELIGIBILITY_NOTE\` ("For adults aged 18 to 80 only") and every "For adults 18 and older." / "For adults aged 18 to 80 only." string, word for word.
   - The refund line (\`REFUND_PROMISE\`), word for word, wherever it appears.
   - All other existing user-facing copy unless an item below explicitly allows a visual-only change. Do not add new claims.
3. **Tap targets stay 44x44 px or larger.** Visual size can be smaller only if the hit area is padded to 44 px.
4. **The bottom nav keeps exactly 4 tabs:** Today, Meals, Groceries, Progress (\`components/layout/BottomNav.tsx:16-21\`). Do not add, remove, rename or reorder tabs.
5. **The landing page keeps its Cal AI-style structure:** Log in and Get Started in the nav, exactly one hero CTA, and no pricing in the hero. \`#price\` keeps Yearly $39.99/yr as the default and Monthly $12.99/mo when the paywall is on. Do not change prices or price copy.
6. **The paywall flag stays off.** Do not change \`lib/flags.ts\` or set \`NEXT_PUBLIC_PAYWALL_ENABLED\`.
7. **Locked design system. Follow it, don't replace it:**
   - Apple Liquid Glass, light palette.
   - Tokens: \`--page #f5f5f7\`, \`--surface #fff\`, \`--ink #1d1d1f\`, \`--muted #606066\`, \`--detail #aaa\`, \`--line #dedee3\`, \`--inset #ededf1\`, \`--accent #007aff\`, \`--action #006be0\`, \`--link #0059bc\`, \`--pale #e6f1ff\`, \`--pill-fill #007aff20\`. Use existing semantic aliases (\`--streak\`, \`--disabled\`) only where they are already used.
   - Fonts: DM Sans and Fraunces through \`next/font\` only.
   - Framer Motion (the \`motion\` package) with \`layoutId\` or the existing \`useSlidingPill\` sliding pills.
   - Animate transforms and opacity only, for 60fps.
   - \`backdrop-filter\` blur capped at 16px.
8. **The strict CSP stays intact.** No external CDN URLs, fonts, images, Lottie/JSON animation files, or icon packs. Every visual must be CSS, inline SVG, or Framer Motion. Meal photos stay same-origin under \`/public/meals\`.
9. **Copy rules:** no unsourced stats, no fake reviews, ratings, user counts or testimonials. Do not turn on \`NEXT_PUBLIC_SHOW_REVIEWS\`.
10. **Keep behavior.** Do not change quiz validation, routing, gating, sync, plan generation, swap rules, or storage. Motion and layout changes must not change what gets saved.
11. **Before pushing:** \`npm test\` and \`npm run build\` must both pass. Include before/after screenshots at 390x844 and 1280x800 in the PR description.

---

## 2. Top 10 highest-impact changes, ranked

1. **Plan reveal "wow moment"** (\`components/onboarding/PlanReveal.tsx\`): add a short building-plan beat, numbers that count up, a projected weight curve drawn with SVG, staggered Day-1 meal cards, and a small celebration. Today the reveal is a static fade (\`after-quiz-m.png\`). **P0**
2. **One type scale everywhere:** quiz and app screen titles are 24px Fraunces while the reveal and sign-in use 32px, and the agree title is 32px extrabold DM Sans. Standardize on the scale in section 3. **P0**
3. **Today hierarchy:** the screen opens with a day switcher, a share button on its own row, and a pace card before the meal. Make the focused meal card the hero, fold Share into the header, and merge the duplicated "x of 3" pace card with the ring checklist. **P0**
4. **Onboarding polish:** add a leading icon tile to each option card, a big centered goal-weight entry on step 2, a visible reason when Continue is disabled, and a spring progress bar. **P0**
5. **Consistent radii, padding and elevation:** cards mix \`rounded-card\` (24px), \`rounded-[22px]\`, \`rounded-[18px]\` and \`rounded-[17px]\`. Normalize to the radius scale in section 3. **P1**
6. **Glass consistency:** content cards such as Today's totals use \`.glass\` (\`components/today/TodayMacros.tsx:27\`). Keep glass for floating chrome only (nav, tab bar, sheets, toasts, review prompt), per Apple's materials guidance. **P1**
7. **Progress chart:** draw the 7-day line in on first view, add a soft area fill, a labeled goal marker, and a glass tooltip. **P1**
8. **Landing page rhythm:** fix the clipped diet pill row ("Micr…", \`landing-scrolled-sticky-m.png\`), tighten the large empty gaps between sections, and make the sticky mobile CTA feel like the glass tab bar. **P1**
9. **Loading skeletons and empty states:** replace the generic pulse skeleton (\`components/layout/AppScreen.tsx:87-96\`) with screen-shaped shimmer skeletons, and give every empty state the shared pattern. **P1**
10. **Sheets, recipe view and review prompt:** add a spring sheet entrance with a grabber, turn the inline recipe into a proper recipe sheet with a photo header, and polish the review prompt stars. **P1**

---

## 3. Global system

Put these as CSS custom properties and utility classes in \`app/globals.css\` (and \`components/ui/glass.css\` for glass and press rules). Components then use the classes instead of one-off values.

### 3.1 Type scale

Fraunces is for display and titles only: hero, screen titles, card titles that name a meal or a section headline, and big numerals on the plan reveal. DM Sans is for everything else: body, labels, buttons, tabs, captions, inputs, and numerals inside lists and rows. All numerals use \`tabular-nums\` (already on \`body\`).

| Role | Font | Mobile (390) | Desktop (≥1024) | Weight | Line-height | Tracking | Class to add |
|---|---|---|---|---|---|---|---|
| Display (landing hero) | Fraunces | clamp(34px, 8.8vw, 40px) | clamp(52px, 5.2vw, 72px) | 500 | 1.02 | -0.045em | \`.display\` |
| Large title (plan reveal, sign-in, sign-up, agree) | Fraunces | 32px | 36px | 500 | 1.08 | -0.04em | \`.large-title\` |
| Screen title (quiz steps, Today, Meals, Groceries, Progress, Settings, Account) | Fraunces | 28px | 34px | 500 | 1.12 | -0.04em | \`.screen-title\` (today 24px/32px, \`globals.css\`) |
| Headline (meal name on the focused card) | Fraunces | 22px | 28px | 500 | 1.14 | -0.035em | existing in \`MealCard.tsx:76\` |
| Card title | DM Sans | 17px | 17px | 600 | 1.3 | -0.015em | \`.card-title\` (today 18px) |
| Body | DM Sans | 16px | 17px | 400 | 1.5 | 0 | default |
| Body small / secondary | DM Sans | 15px | 15px | 400 | 1.45 | 0 | |
| Label (field labels, buttons md) | DM Sans | 14px | 14px | 500–600 | 1.3 | 0 | |
| Caption | DM Sans | 13px | 13px | 500 | 1.35 | 0 | |
| Micro (tab labels, eyebrow) | DM Sans | 12px | 12px | 600 | 1.2 | 0.01em | never below 12px except the existing 11px Settings section labels, which may stay |
| Big numeral (reveal stats, progress tiles) | Fraunces | 32px | 36px | 500 | 1.0 | -0.03em | \`.numeral\` |

Rules:
- Remove \`font-extrabold\` and \`font-bold\` from headings. Headings are weight 500 Fraunces. \`components/account/AgreeForm.tsx:76\` is \`text-[32px] font-extrabold\` with no serif class, so it renders in DM Sans.
- Buttons: primary lg 17px/600, md 15px/600. Today primary is \`font-bold\` (\`Button.tsx:4\`).
- Eyebrow labels (for example the blue "EasyLean" above the hero) are DM Sans 13px/600, color \`--action\`, no uppercase except the existing Settings section labels.
- \`--detail\` (#aaa) is for placeholders and disabled decoration only, never for readable text. Readable secondary text uses \`--muted\`.

### 3.2 Spacing scale (4/8-based)

\`2, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80\`.

- Screen horizontal padding: 16px mobile (20px on landing sections, which already use \`px-5\`), 40px desktop.
- Gap between cards on app screens: 16px (keep \`space-y-4\` in \`AppScreen.tsx:80\`).
- Gap between a section heading and its content: 12px.
- Card inner padding: 16px standard, 20px for the hero meal card.
- Gap between stacked option cards: 12px.
- Quiz: 24px from the progress bar to the title, 20px from the title to the first control.
- Landing section vertical padding: 64px mobile, 96px desktop. Do not exceed 96px on mobile.

### 3.3 Radii

| Token | Value | Use |
|---|---|---|
| \`--r-xs\` | 10px | small thumbnails, checkbox squares |
| \`--r-control\` | 14px | inputs, small tiles (\`rounded-control\`) |
| \`--r-inner\` | 18px | rows inside sheets, nested tiles |
| \`--r-card\` | 24px | all content cards (\`rounded-card\`) |
| \`--r-sheet\` | 28px | sheets and dialogs (\`rounded-sheet\`) |
| pill | 999px | buttons, chips, tab bar, segmented controls |

Replace \`rounded-[22px]\` (25 uses) with \`rounded-card\`, and \`rounded-[17px]\` / \`rounded-[20px]\` with \`rounded-[18px]\`. Keep \`rounded-2xl\` (16px) on \`Dish\` photos.

### 3.4 Shadows and elevation

| Level | Value | Use |
|---|---|---|
| 0 | none, 1px \`--line\` border | inset rows, inputs |
| 1 (card) | \`0 1px 2px rgb(29 29 31 / 0.04), 0 8px 24px -12px rgb(29 29 31 / 0.10)\` | content cards (refine \`--card-shadow\`) |
| 2 (floating glass) | \`0 8px 24px rgb(15 23 42 / 0.10)\` plus rim highlights | tab bar, landing nav, toasts |
| 3 (sheet/modal) | \`0 24px 48px -20px rgb(29 29 31 / 0.28)\` | sheets, review prompt |
| Action glow | \`0 8px 18px rgb(0 107 224 / 0.28)\` | primary buttons (existing \`.btn-action\`) |

One shadow per element. Do not stack a border and a heavy shadow on the same card beyond level 1.

### 3.5 Glass recipe

Glass is for the **floating functional layer only**: landing nav, bottom tab bar, desktop rail is solid, sticky mobile landing CTA, toasts, sheets' top edge if needed, and the review prompt. Content cards stay solid \`--surface\`. Apple's materials guidance says Liquid Glass "forms a distinct functional layer for controls and navigation elements… that floats above the content layer" and "Don't use Liquid Glass in the content layer." ([Apple HIG: Materials](https://developer.apple.com/design/human-interface-guidelines/materials))

Floating glass (\`.glass-nav\`, \`.glass-strong\`):
\`\`\`css
background: rgb(255 255 255 / 0.72);
-webkit-backdrop-filter: blur(16px) saturate(160%);
backdrop-filter: blur(16px) saturate(160%);
border: 1px solid rgb(255 255 255 / 0.65);
box-shadow:
  inset 0 1px 0 rgb(255 255 255 / 0.90),   /* top inner highlight */
  inset 0 -1px 0 rgb(15 23 42 / 0.06),     /* bottom inner shade */
  0 8px 24px rgb(15 23 42 / 0.10);
\`\`\`
- Keep the existing touch fallback in \`globals.css\` that turns off live blur on \`(hover: none) and (pointer: coarse)\` and raises the fill to \`rgb(255 255 255 / 0.92)\`. Do not remove it. It exists because iOS Safari repaints backdrop-filter on every momentum-scroll frame.
- Keep \`prefers-reduced-transparency\` and \`prefers-contrast: more\` fallbacks.
- Blur never exceeds 16px anywhere.
- Active pill inside glass tracks keeps \`.nav-sled-pill\`: \`linear-gradient(156deg, #ffffff44, transparent 80%), #007aff20\`, \`inset 0 0 0 1px #007aff30\`, \`inset 0 1px 1px #ffffffd1\`.
- Specular edge: keep the existing \`.nav-rim\` SVG gradient on the tab bar. Apple describes Liquid Glass as reacting "to movement with specular highlights" ([Apple Newsroom, June 9, 2025](https://www.apple.com/newsroom/2025/06/apple-introduces-a-delightful-and-elegant-new-software-design/)). Do not add pointer-tracking highlights on touch devices.

### 3.6 Icon rules (lucide-react)

- Default stroke width **1.75** for UI icons. Active tab icons **2.25**. Check marks inside filled circles **2.75**.
- Sizes: 16px inline in md buttons and chips, 20px in card titles and list rows, 22px in nav and icon buttons, 24px in empty-state circles, 28px for the review stars.
- Icon color follows text color. Accent icons use \`--action\`. Decorative icons are \`aria-hidden\`.
- Today stroke widths vary (2, 2.25, 2.35, 2.5, 2.6, 2.75, 3, 5). Normalize to the four values above.
- Tab icons: Today \`CalendarCheck\`, Meals \`Utensils\`, Groceries \`ShoppingCart\`, Progress \`TrendingDown\` (keep these).

### 3.7 Motion tokens

Add to \`components/ui/springs.ts\` and reuse everywhere:

| Token | Value | Use |
|---|---|---|
| \`pillSpring\` | stiffness 420, damping 38, mass 0.8 | sliding pills, tab indicator (existing) |
| \`pressSpring\` | stiffness 500, damping 32, mass 0.6 | press and release |
| \`checkSpring\` | stiffness 500, damping 28 | check pops (existing) |
| \`softSpring\` | stiffness 240, damping 28, mass 0.9 | card entrances, sheet entrance |
| \`gentle\` | stiffness 180, damping 26, mass 1 | large surfaces, progress bar fill |
| \`revealSpring\` | stiffness 160, damping 22, mass 1 | plan reveal elements |

Durations (for opacity and color only): 120ms press-in, 180ms color/opacity, 240ms fades, 320ms sheet backdrop. Easing for non-spring tweens: \`cubic-bezier(0.2, 0.9, 0.25, 1)\`.

Transitions:
- **Step change in the quiz:** horizontal slide 18px + fade, \`pillSpring\`, direction-aware (forward enters from the right, back enters from the left).
- **Tab change:** content cross-fades with a 6px upward translate, 180ms. The tab pill slides with \`pillSpring\`. Do not slide whole pages sideways.
- **Sheet:** translateY from 100% to 0 with \`softSpring\`, backdrop opacity 0 to 1 over 240ms.
- **Lists (meal cards, grocery rows):** stagger 40ms per item, max 6 items staggered, \`softSpring\`, from opacity 0 and y 8.
- **Sliding pills:** keep \`useSlidingPill\` / \`layoutId\`. The active pill must physically slide, never teleport.

\`prefers-reduced-motion: reduce\`:
- Every Framer animation checks \`useReducedMotion()\` and renders the final state immediately, or uses opacity only with a duration of 120ms or less.
- Count-ups show the final number. SVG path drawing shows the full path. Confetti is not rendered.
- The global CSS rule in \`globals.css\` already collapses CSS animation and transition durations. Keep it.
- Apple's motion guidance: "Make motion optional", "Aim for brevity and precision in feedback animations", and avoid adding motion to interactions that happen frequently. ([Apple HIG: Motion](https://developer.apple.com/design/human-interface-guidelines/motion))

Performance: animate only \`transform\` and \`opacity\`. Do not animate \`height\`, \`width\`, \`top\`, \`box-shadow\` or \`filter\` on scroll. \`TodayMacros\` animates \`height: auto\` (\`components/today/TodayMacros.tsx:48-50\`). Replace that with the existing \`Collapse\` component or a grid-rows transition only if it does not drop frames. Otherwise leave it.

### 3.8 Haptic-style press states

The web cannot trigger the iPhone Taptic Engine reliably, so simulate the feel:
- Pressable elements scale to **0.97** on press within 80ms and spring back with \`pressSpring\`. Cards and option rows scale to **0.985**.
- Primary buttons also drop their glow on press: shadow opacity from 0.28 to 0.12 (via a pseudo-element opacity, not by animating box-shadow on the element itself, if profiling shows jank).
- Add \`.press\` to every button, option card, chip and list row that does not already have a press state. \`Button.tsx:12\` uses \`active:scale-[0.978]\` with a 150ms transition. Switch it to the \`.press\` class.
- Optional: call \`navigator.vibrate?.(8)\` on Mark Eaten and grocery check toggles only where supported. It is a no-op on iOS Safari, so it must never be required for feedback.

### 3.9 Skeleton and loading pattern

- Build skeletons that match the real layout of each screen (same card sizes and positions), so nothing shifts when data arrives.
- Color: base \`--inset\`, with a shimmer highlight \`linear-gradient(90deg, transparent, rgb(255 255 255 / 0.65), transparent)\` moving left to right via \`transform: translateX()\` over 1.4s, infinite. Under reduced motion, no shimmer; static \`--inset\`.
- \`role="status"\` and \`aria-label="Loading"\` stay.
- Show a skeleton only if loading takes longer than 150ms, to avoid a flash. If that needs logic changes in \`lib/store.tsx\`, skip the delay and just use the shaped skeleton.

### 3.10 Empty-state pattern

Extend \`components/ui/EmptyState.tsx\`:
- Container: solid card, \`rounded-card\`, padding 32px 20px, centered.
- Icon: 56px circle, \`--pale\` background, \`--action\` icon at 24px, stroke 1.75.
- Title: Fraunces 20px/500, \`--ink\`, margin-top 12px.
- Body: DM Sans 15px/1.45, \`--muted\`, max-width 30ch, margin-top 6px.
- Action: one outline md button, margin-top 16px, full width up to 280px.
- Entrance: opacity 0 to 1 and scale 0.98 to 1, \`softSpring\`.
- Keep existing empty-state copy.

---
## 4. Screen by screen

Format for each item: **priority**, the problem and where it was seen, then the spec (component and file, sizes, token colors, motion).

### 4.1 Landing page (\`/\`, \`components/site/*\`)

Keep the structure: glass nav with Log in and Get Started, one hero CTA, no pricing in the hero, \`#price\` section as it is today.

**L1. P1. The diet pill row in "Not in the mood? Tap once." is clipped on mobile.** Seen in \`landing-full-m-part4.png\` and \`landing-scrolled-sticky-m.png\`: the fourth option ("Microwave only", \`SwapDemo.tsx:19\`) shows only "Micr" at the right edge, with no fade or hint that the row scrolls. File: \`components/site/SwapDemo.tsx\`.
Spec: keep the horizontal scroll, but add a 24px fade mask on the right edge (\`mask-image: linear-gradient(90deg, #000 calc(100% - 24px), transparent)\`) that disappears when scrolled to the end (toggle a \`data-end\` attribute on scroll). Add 16px right padding inside the track so the last pill can scroll fully into view. On screens 390px and wider, if all four labels fit at 13px, let them fit: use \`text-[13px]\` and \`px-3\` on mobile. Each pill stays at least 44px tall. Apply the same treatment to the chain pill row in \`DriveThru.tsx\` if it clips.

**L2. P1. Large empty vertical gaps between sections on mobile.** Seen in \`landing-full-m-part1.png\` through \`part6.png\`: roughly 120–160px of blank space between the phone demo and "Calorie counting works", and between sections after that.
Spec: mobile section padding is 80px top and bottom today (\`WholeJob.tsx:17\`, \`SwapDemo.tsx:68\`, \`DriveThru.tsx:17\` use \`py-20\`; \`Problem.tsx:13\` ends with \`pb-[calc(7.5rem+...)]\`), so two neighbours add up to about 160px of blank space. Set mobile section padding to \`py-14\` (56px) in \`Problem.tsx\`, \`WholeJob.tsx\`, \`SwapDemo.tsx\` and \`DriveThru.tsx\`, and \`py-16\` (64px) for the dark \`StallDemo.tsx:31\` (now \`py-24\`). Desktop stays as it is.

**L3. P1. Hero headline wraps to 4 lines on mobile and the phone demo starts below the fold.** Seen in \`landing-m.png\`.
Spec: \`components/site/Hero.tsx:11\`. Mobile headline \`clamp(34px, 8.8vw, 40px)\`, line-height 1.02, tracking -0.045em, so it stays at 4 lines but larger and tighter. Reduce hero top padding from 84px to 76px. Keep the subhead at 17px/1.45 \`--muted\`. Keep one hero CTA. The phone caption "A live Today screen. Tap Mark Eaten." becomes DM Sans 13px/600 \`--muted\`.

**L4. P2. Hero entrance.** \`Hero.tsx\`.
Spec: on first load, eyebrow, headline, subhead and CTA fade in and rise 10px, staggered 60ms, \`softSpring\`, total under 600ms. The phone rises 16px and scales from 0.98 to 1 after the text, delay 200ms. Reduced motion: render the final state. Do not animate on repeat visits within the session (use a module-level flag, not storage).

**L5. P1. Sticky mobile CTA.** \`components/site/SiteNav.tsx:124-136\`.
Spec: put the sticky "Get Started" inside the same glass recipe as the tab bar (section 3.5), 64px tall pill, 12px side inset, bottom \`10px + safe-area\`. Show it with translateY from 100% to 0 plus opacity, \`softSpring\`, after the hero CTA scrolls out of view. Hide it while \`#price\` or the closing section is on screen so two CTAs never compete. Keep the existing free-account note text unchanged.

**L6. P2. Section reveals.** \`components/site/Reveal.tsx\`.
Spec: reveal once, opacity 0 to 1 and y 16 to 0, \`softSpring\`, threshold 0.2. Never re-hide on scroll up. Reduced motion: no transform.

**L7. P2. Problem cards.** \`landing-full-m-part2.png\`. The three cards (Weighing food, Scanning barcodes, Macro math) look fine but plain.
Spec: icon circle 44px, \`--pale\`, icon 20px \`--action\` stroke 1.75. Card \`rounded-card\`, padding 16px, level-1 shadow. Title DM Sans 17px/600.

**L8. P2. FAQ.** \`components/site/Close.tsx:40-52\`.
Spec: rows min-height 64px (already), question DM Sans 17px/600. Plus icon rotates 45° with \`pillSpring\` (already). Open answer fades in with the existing \`Collapse\`. Add \`active:bg-inset\` press feedback on the row with \`rounded-[14px]\`.

**L9. P2. Closing CTA on desktop is small.** \`landing-full-d-part8.png\`: the "Get Started" button in the dark closing section is much smaller than the mobile one.
Spec: \`CloseCtas\` in \`components/site/Ctas.tsx\`: desktop closing CTA min-height 56px, padding 0 32px, 17px/600. Mobile stays full width, 56px tall. Keep the label text.

**L10. P2. Legal pages chrome.** \`terms-m.png\`, \`terms-d.png\`. The Terms page is readable and consistent. Only align its header with the landing nav: same glass nav height and logo size. Do not change any legal text or legal page typography beyond that.

### 4.2 Sign-in, sign-up and agree (\`/signin\`, \`/agree\`)

**S1. P1. Large empty gap between the password field and the Sign in button.** \`signin-m.png\`: about 70px of blank space. Cause: the reserved error slot \`min-h-10\` plus margins (\`components/account/SignInForm.tsx:158\`).
Spec: keep the reserved slot so errors do not shift layout, but reduce it to \`min-h-6\` and set the gap above the button to 16px. The error text still fits on one or two lines; allow it to grow.

**S2. P1. Sign-in and sign-up titles.** \`SignInForm.tsx:96\` uses 32px Fraunces. Keep 32px and apply \`.large-title\`.

**S3. P1. Agree title is off-system.** \`components/account/AgreeForm.tsx:76\`: \`text-[32px] font-extrabold\`, which renders in DM Sans bold.
Spec: it is an \`h1\`, so the base rule in \`globals.css\` gives it Fraunces, but at weight 800. Change it to \`.large-title\` (Fraunces 32px/500, line-height 1.08, tracking -0.04em). Do not change the words.

**S4. P2. Desktop sign-in card.** \`signin-d.png\`: the card floats high-center with lots of empty page.
Spec: \`app/signin/page.tsx:39\`: keep \`max-w-[400px]\`, \`md:rounded-card\`, level-1 shadow. Vertically center it (already \`justify-center\`). Add a very soft radial tint behind it using only tokens: \`radial-gradient(60% 40% at 50% 0%, rgb(var(--pale) / 0.7), transparent 70%)\` on the \`main\`. No images.

**S5. P1. Clickwrap checkbox is visually 20px.** \`signup-m.png\`, \`components/legal/Clickwrap.tsx:35\` (\`size-5\`). The label row is min-h-11, which is fine for the tap target, but the box looks small.
Spec: make the box 24px (\`size-6\`), \`rounded-[7px]\`, accent \`--action\`. Keep the label's 44px minimum height. Do not change the clickwrap text.

**S6. P2. Google button.** \`signup-m.png\`: disabled Google button text is light gray.
Spec: keep disabled styling but ensure the label contrast stays readable: disabled label \`--muted\` at 70% opacity rather than \`--detail\`. Keep the Google "G" logo as is (it is a brand asset already in the repo).

**S7. P2. Mode switch (sign in / sign up / forgot).** \`SignInForm.tsx:166-169\`.
Spec: cross-fade the form body, opacity only, 180ms, when switching modes. No horizontal slide.

### 4.3 Onboarding quiz (\`/onboarding\`, \`components/onboarding/*\`)

Shared quiz chrome (\`components/onboarding/QuizStep.tsx\`):

**O1. P0. Step titles are 24px.** Measured on the live page: h1 is Fraunces 24px/500, line-height 32px (\`QuizStep.tsx:49\` uses \`.screen-title\`). \`onboarding-1-m.png\`.
Spec: apply the new \`.screen-title\` at 28px/1.12 on mobile, 34px on desktop.

**O2. P1. Progress bar.** \`QuizStep.tsx:39\`, \`components/ui/ProgressBar.tsx\`. The bar is a thin track under the header.
Spec: height 6px, track \`--inset\`, fill \`--accent\`, rounded full. Animate with \`scaleX\` using \`gentle\` so it glides between steps. Keep \`role="progressbar"\` values.

**O3. P1. Step transitions are not direction-aware.** \`QuizStep.tsx:40-51\` always enters from the right, including when going back.
Spec: track direction in local component state in \`QuizStep\` or \`Onboarding\` (UI state only). Forward: enter x +24, exit x -16. Back: enter x -24, exit x +16. Opacity 0 to 1. \`pillSpring\`. Reduced motion: opacity only, 120ms.

**O4. P0. Disabled Continue gives no hint.** \`onboarding-1-m.png\`: Continue is gray with no explanation of what is missing.
Spec: when Continue is disabled, show a caption directly above it: DM Sans 13px \`--muted\`, centered, for example "Fill in your stats to continue". Use neutral wording and do not change validation. Reserve 20px of height for this caption so the button does not move when it appears or disappears (opacity transition 180ms). Disabled button: background \`--disabled\`, label white, no shadow (already).

**O5. P1. Continue is not pinned consistently when the keyboard is open.** Keep the existing keyboard handling from PR #57 (\`data-keyboard-sticky\`, \`globals.css\`). Do not regress it. Make sure the Continue button stays at least 12px above the keyboard.

**O6. P1. Option cards have no icon.** \`onboarding-3-selected-m.png\` through \`onboarding-6-selected-m.png\`: text-only cards. File \`components/onboarding/OptionCard.tsx\`.
Spec: add an optional \`icon\` prop (lucide icon). Leading tile 40px square, \`rounded-[12px]\`, background \`--inset\`, icon 20px \`--muted\` stroke 1.75. When selected: tile background \`--surface\`, icon \`--action\`. Card min-height 68px, padding 12px 16px, \`rounded-card\`, 1.5px border \`--line\` unselected, 2px \`--accent\` plus \`--pale\` fill selected (keep current selected look). Label DM Sans 17px/600, description 14px \`--muted\`. Suggested icons: activity \`Armchair\`, \`Footprints\`, \`PersonStanding\`, \`Flame\`; gym \`House\`, \`Dumbbell\`; diet \`Utensils\`, \`Ban\`, \`Leaf\`, \`Microwave\`; meals \`Soup\`, \`Salad\`. Icons are decorative.

**O7. P1. Selected check appears without a container.** \`OptionCard.tsx:31-35\`.
Spec: put the check inside a 24px circle, background \`--action\`, check 14px white stroke 2.75. Pop with \`checkSpring\` from scale 0.6 to 1. Unselected cards show an empty 24px circle outline \`--line\` so selection does not shift layout.

**O8. P2. Sex choice on step 1.** \`onboarding-1-filled-m.png\`: Female/Male use OptionCard without descriptions, which is fine. Apply O7 to them too.

#### Step 1: Tell us your stats (\`onboarding-1-m.png\`, \`onboarding-1-filled-m.png\`)

**O9. P1. Inputs.** \`components/onboarding/NumberField.tsx:29\`: height 52px, \`rounded-control\`, border \`--line\`.
Spec: keep 52px. Add the same focus style as \`TextField\`: border \`--accent\` and \`0 0 0 3px rgb(var(--accent) / 0.22)\`, 150ms. Input text 17px tabular. Unit suffix 14px \`--muted\`.

**O10. P2. Units segmented control.** \`onboarding-1-m.png\`: the lb/ft vs kg/cm control is good. Keep the sliding white sled. Height 48px.

**O11. P1. Eligibility note.** Keep the text exactly. Style: 14px \`--muted\`, line-height 1.45.

#### Step 2: What's your goal weight? (\`onboarding-2-filled-m.png\`)

**O12. P0. The step is almost empty.** One small input at the top and a large blank area down to Continue.
Spec: \`Onboarding.tsx:269-276\`. Make the goal a hero entry:
- Centered block, margin-top 32px.
- Show the current weight above as a caption: "Current weight · 200 lb" (DM Sans 14px \`--muted\`), read from the draft. Display only.
- The goal input becomes a large centered number: Fraunces 56px/500 tabular, no visible box border, with a 2px \`--accent\` underline 160px wide. Keep the real \`<input>\` for accessibility and the numeric keyboard (\`inputMode="decimal"\`), styled transparently over the underline. Unit "lb"/"kg" to the right in DM Sans 20px \`--muted\`.
- Below, when both values are valid and the goal is lower, show a \`--pale\` pill: "−20 lb from today" computed in the component from the two typed values (display only, no changes to \`lib/calc.ts\`). If the goal is equal or higher, keep the existing maintenance note unchanged.
- Keep the existing error messages and their text.
- Desktop: same block, max-width 448px, centered.

#### Step 3: How active are you right now? (\`onboarding-3-selected-m.png\`)
**O13. P1.** Apply O6 and O7. Keep helper copy unchanged.

#### Step 4: Do you have gym access? (\`onboarding-4-selected-m.png\`)
**O14. P1.** Apply O6 and O7. Two options leave empty space below; that is acceptable. Do not stretch cards.

#### Step 5: Any food preferences? (\`onboarding-5-selected-m.png\`)
**O15. P1.** Apply O6 and O7. Keep labels unchanged, including "Super lazy / microwave-only".

#### Step 6: How many meals a day? (\`onboarding-6-selected-m.png\`)
**O16. P1.** Apply O6 and O7.

#### Step 7: Foods you like or avoid (\`onboarding-7-selected-m.png\`)
**O17. P1. Suggestion chips are cut off mid-row.** The screenshot shows one row of chips for loves and one for dislikes, with more hidden in a horizontal scroll.
Spec: \`components/food/FoodPrefEditor.tsx:149-173\`. Keep chips 44px tall, pill radius, unselected \`--surface\` with \`--line\` border. Keep the current selected styles and their meaning (\`FoodPrefEditor.tsx:161\`). If the suggestion list scrolls horizontally, add the same right-edge fade as L1. Alternatively wrap chips onto two rows with \`flex-wrap\` if the container is not \`scrollSuggestions\`; keep the existing scroll behavior if tests rely on it.
**O18. P2. Search field.** Keep the rounded search input. Add the focus ring from O9.
**O19. P2. "See my plan" button.** Keep the label. On tap, go to the building beat in 4.4.

### 4.4 Plan reveal: the wow moment (\`/onboarding/plan\`, \`components/onboarding/PlanReveal.tsx\`)

Seen in \`after-quiz-m.png\`: title, three pale tiles (1,900 calories, 155 g protein floor, 8,000 steps), a sentence, four small meal rows, CTA, share button, disclaimer. It appears with a plain \`animate-fade\` (\`PlanReveal.tsx:73\`). There is no sense that a plan was built for this person.

Cal AI frames the handoff as "Time to generate your custom plan" followed by "your custom plan is ready", so setup feels like it produced something ([ScreensDesign: Cal AI onboarding and paywall](https://screensdesign.com/articles/cal-ai-onboarding-paywall-analysis/)). Use that idea only. Do not copy Cal AI's screens or numbers.

Build everything with CSS, inline SVG and Framer Motion. No external assets. Do not change routing, CTA labels, CTA logic, the share button, or the disclaimer.

**R1. P0. Building beat (about 1.4s, skippable).** New component \`components/onboarding/PlanBuilding.tsx\`, rendered by \`PlanReveal\` before the reveal content, only on the first view of the reveal in this session (module-level flag).
- Full-screen \`--page\` background, centered.
- A 96px ring: track \`--inset\` 6px, progress \`--accent\` 6px, round caps, drawn with SVG \`stroke-dashoffset\` from full to 0 over 1.2s, ease \`cubic-bezier(0.2, 0.9, 0.25, 1)\`.
- Center of the ring: \`BrandMark\` 32px.
- Under it, three status lines that swap every 400ms with opacity and y 6: "Reading your stats", "Picking your meals", "Setting your step goal". DM Sans 15px \`--muted\`. These describe what the app does; no percentages or claims.
- Tap anywhere to skip.
- Reduced motion: skip the beat entirely.

**R2. P0. Title entrance.** \`PlanReveal.tsx:74-76\`.
Spec: title uses \`.large-title\`. Fade in and rise 12px, \`revealSpring\`, delay 0ms after the beat. Keep the title text exactly.

**R3. P0. Count-up stat tiles.** \`PlanReveal.tsx:77-84\`.
Spec:
- Three tiles in a row, gap 8px, \`rounded-card\`, background \`--surface\`, 1px \`--line\`, level-1 shadow (replace the flat \`bg-pale\`).
- Top of each tile: a 20px lucide icon above the number, \`--action\`, stroke 1.75: \`Flame\` for calories, \`Beef\` for protein, \`Footprints\` for steps.
- Number: \`.numeral\` Fraunces 32px/500 tabular, \`--ink\`.
- Label: DM Sans 12px/600 \`--muted\`.
- Count up from 0 to the target over 900ms with ease-out cubic, using \`animate()\` from \`motion/react\` on a motion value, writing \`textContent\` (no React re-render per frame). Stagger tiles by 80ms. Start 150ms after the title.
- Tiles enter with opacity 0 to 1, y 10 to 0, scale 0.96 to 1, \`revealSpring\`.
- Reduced motion: show final numbers immediately.

**R4. P0. Projected weight curve.** New component \`components/onboarding/ProjectedCurve.tsx\`, placed between the stat tiles and the "No counting needed" sentence.
- Card: solid \`--surface\`, \`rounded-card\`, padding 16px, level-1 shadow.
- Header row: left "Your path" (DM Sans 15px/600). Right: start weight and goal weight formatted with existing \`formatWeight\` from \`lib/units.ts\`, for example "200 lb → 180 lb", DM Sans 14px tabular \`--muted\`.
- SVG, width 100%, height 140px, viewBox 0 0 320 140.
- Curve: a smooth cubic path from (16, 28) to (304, 104) for weight loss. If goal is greater than or equal to start, draw a flat line at y 66 and label it with the existing maintenance note only if one is already shown elsewhere; otherwise no extra text.
- Stroke \`--accent\`, 3px, round caps. Draw it with Framer \`pathLength\` 0 to 1 over 1.1s, delay 500ms, ease-out.
- Area under the curve: same path closed to the bottom, fill \`linearGradient\` from \`rgb(0 122 255 / 0.18)\` to \`rgb(0 122 255 / 0)\`, fading in after the line finishes (opacity 0 to 1, 300ms).
- Start dot: 8px circle \`--surface\` fill, 3px \`--accent\` stroke. Goal dot: 10px \`--action\` fill with a 4px \`--pale\` halo. The goal dot pops with \`checkSpring\` when the line completes.
- X-axis labels: "Today" and "Day 30", DM Sans 12px \`--muted\`.
- Caption under the chart, DM Sans 12px \`--muted\`: "Illustration of your goal, not a prediction." This avoids implying a guaranteed result. Do not show weekly rates or dates of reaching the goal.
- Values come from \`profile.startWeightKg\` and \`profile.goalWeightKg\`, which are already passed to \`PlanReveal\`. Do not call or change \`lib/calc.ts\`.
- Reduced motion: render the full curve, area and dots with no drawing animation.

**R5. P1. Day-1 meal cards.** \`PlanReveal.tsx:91-105\`.
Spec: each row becomes a card with a 64px \`Dish\` photo (\`rounded-2xl\`), slot label DM Sans 12px/600 \`--action\`, meal name DM Sans 16px/600, meta "3 min · 1¼ servings" 13px \`--muted\`. Stagger in 60ms apart, opacity and y 8, \`softSpring\`, starting after the curve finishes (about 1.6s). Reduced motion: no stagger.

**R6. P1. Celebration beat.** When the goal dot lands, play a one-time celebration:
- 14 small confetti pieces (6x10px rounded rectangles) in \`--accent\`, \`--pale\`, \`--streak\` and \`--action\`, absolutely positioned around the goal dot, each animating translate from (0,0) to a random offset within ±60px x and -20 to 70px y, rotate 0 to 180deg, opacity 1 to 0, 900ms, ease-out. Use fixed offsets generated once (a constant array), not on every render.
- A soft ring pulse behind the goal dot: scale 1 to 1.8, opacity 0.35 to 0, 600ms.
- No sound. Not rendered under reduced motion. Pointer-events none.

**R7. P1. CTA entrance.** \`PlanReveal.tsx:106-119\`.
Spec: CTA and share button fade in and rise 8px after the meals, \`softSpring\`. Keep labels and logic exactly ("Create Free Account", "Start My Plan", etc.). Primary CTA 56px tall on this screen.

**R8. P2. Total time.** The whole sequence should finish within about 2.8s, and the CTA must be tappable as soon as it appears. Tapping anywhere during the reveal jumps to the final state.

### 4.5 Today (\`/today\`, \`components/today/*\`)

Audited from source.

**T1. P0. The share button takes its own row.** \`app/today/page.tsx:96-98\` renders \`ShareTodayButton\` right-aligned under the header, pushing content down.
Spec: move the share action into the top bar's right side on \`/today\` only, as a 44px icon button (\`Share\` icon 20px) placed left of Settings. If moving it requires changing \`TopBar.tsx\` props, pass an optional slot. Do not change share behavior.

**T2. P0. Two summaries of the same progress.** \`PaceCard\` shows "x of 3 core targets" with a bar (\`components/today/PaceCard.tsx:27-35\`), and \`DailyChecklist\` shows three rings for the same three targets (\`components/today/DailyChecklist.tsx:32\`).
Spec: combine them visually into one card: the three rings on top, and under them one line with the pace status (DM Sans 14px/600 \`--action\`) and the trend line (13px \`--muted\`). Keep all text content. Implement by rendering \`PaceCard\` content inside the checklist card through layout props, without changing either component's data logic. If that needs store changes, instead place \`PaceCard\` directly below the checklist with no gap duplication and reduce its padding.

**T3. P0. Day header.** \`components/today/StreakHeader.tsx:34\`: "Day X of 30" is 20px on mobile.
Spec: 28px Fraunces (\`.screen-title\`). Streak pill: keep \`--streak-tint\` background and \`--streak-dark\` text, height 32px, padding 0 12px, 13px/600. Day pills row: keep \`SlidingPills\` with \`layoutId="today-day-switch"\`. Progress bar under it: 6px.

**T4. P1. Focused meal card is the hero.** \`components/today/MealCard.tsx:73-83\`.
Spec: photo 120px mobile (now 112px), \`rounded-[20px]\`. Meal name Fraunces 24px mobile. "Mark Eaten" stays the primary full-width 52px button. Swap and Eating out stay secondary 44px. Add a subtle \`--pale\` slot chip behind the slot label: padding 2px 8px, pill, 12px/600 \`--action\`.

**T5. P1. Meal swap animation rotates the card.** \`MealCard.tsx:68-70\` uses \`rotate: -4\`.
Spec: replace rotation with opacity and scale 0.98 to 1 plus y 6 to 0, \`softSpring\`. Rotation on a content card feels playful but less premium, and Apple advises realistic, brief feedback motion.

**T6. P1. Other meal rows.** \`MealCard.tsx:115-131\`: rows sit in a plain divided list.
Spec: wrap the list in a solid card (\`surface-card rounded-card\`) with 4px vertical padding, rows 72px, dividers inset to start after the 56px photo. Eaten rows: name \`--muted\` with a check in \`--action\`.

**T7. P1. "Today's totals" uses glass in the content layer.** \`components/today/TodayMacros.tsx:27\` uses \`.glass\`.
Spec: change to \`surface-card rounded-card\`. Keep the collapse behavior.

**T8. P1. Day complete banner.** \`app/today/page.tsx:146-148\`.
Spec: card with \`--pale\` background, \`rounded-card\`, padding 20px, Fraunces 20px \`--action\`, a 28px check circle. On appear: scale 0.96 to 1 and opacity, \`checkSpring\`. Optional 8-piece confetti as in R6, once per day.

**T9. P2. Steps and weigh-in cards.** \`StepsCard.tsx\`, \`WeighInCard.tsx\`.
Spec: card title icon 20px \`--action\` (currently \`text-brand\`, same color). Steps progress bar 8px. Buttons full width 44px.

**T10. P2. Check-in card.** \`components/today/CheckInCard.tsx:56\`: dark \`bg-ink\` card.
Spec: keep the dark card as the one high-contrast moment. Radius \`rounded-card\`, padding 20px. Title Fraunces 22px. Buttons 44px.

**T11. P2. Target line.** \`app/today/page.tsx:189-191\`: 13px muted line.
Spec: show as three small inline chips on \`--inset\`, pill, 12px/600 \`--muted\`, gap 6px.

### 4.6 Meals (\`/meals\`, \`components/meals/*\`)

**M1. P1. Five mode pills scroll horizontally.** \`app/meals/page.tsx:53-70\`: "30-Day Plan", "Meal Library", "Food Search", "My Recipes", "Eating-Out Rescue".
Spec: keep all five and the sliding pill (\`layoutId="meals-mode-switch"\`). Add the right-edge fade from L1 when the row overflows. Pill text 14px/600 (now 13px on mobile).

**M2. P1. Screen title.** \`app/meals/page.tsx:50\`: apply the new \`.screen-title\` (28px).

**M3. P1. Library cards.** \`components/meals/MealLibraryCard.tsx:18\`: \`rounded-[22px]\`.
Spec: \`rounded-card\`. Photo 72px. Name DM Sans 17px/600. Meta 13px \`--muted\` on one line when it fits. Tags as 24px-tall pills on \`--inset\`, 12px/600.

**M4. P2. 30-day plan list.** \`components/meals/ThirtyDayPlan.tsx\`.
Spec: day selector uses \`SlidingPills\`. Each meal row: 56px photo, slot label 12px \`--muted\`, name 16px/600. Swap icon button 44px.

**M5. P2. Empty states.** \`app/meals/page.tsx:133-146\`: apply the empty-state pattern in 3.10.

**M6. P2. Swap sheet.** \`components/meals/SwapMealSheet.tsx:62-86\`: rows are \`rounded-[18px]\` with 48px photos.
Spec: rows min-height 64px, photo 52px, name 16px/600, meta 13px. Press scale 0.985. Empty "No close swap" message uses the empty-state pattern without a card border.

### 4.7 Recipe sheet (recipe details)

Today recipes expand inline: "How to make it" toggles \`Collapse\` inside the Today meal card (\`MealCard.tsx:84-90\`) and inside library cards (\`MealLibraryCard.tsx:38-43\`), rendering \`MealDetails\`.

**RS1. P1. Inline expansion pushes content and feels cramped.**
Spec: add a recipe sheet using the existing \`components/ui/Sheet.tsx\`. Tapping "How to make it" or a library card opens the sheet. Keep the inline version as a fallback only if removing it breaks tests.
- Sheet header: full-width photo, height 200px mobile, \`object-cover\`, top corners follow the sheet radius. If the meal has no photo, show the emoji fallback on \`--inset\`.
- Over the photo, top right: the close button, 44px circle, glass recipe (section 3.5) with the touch fallback.
- Grabber: 36x5px, \`--line\`, centered, 8px from top, over the photo.
- Below the photo, padding 20px: slot chip, meal name Fraunces 26px/500, meta line 14px \`--muted\` (prep time, kcal, protein).
- Macro row: four small tiles (kcal, protein, carbs, fat) on \`--inset\`, \`rounded-[14px]\`, number DM Sans 17px/600 tabular, label 12px \`--muted\`. Use existing macro helpers in \`components/meals/macroFormat.ts\`.
- Ingredients: list with 44px rows, dividers \`--line\`, quantity right-aligned tabular \`--muted\`.
- Steps: numbered with 24px circles, \`--pale\` background, \`--action\` number 12px/700, step text 15px/1.5.
- Sticky bottom action inside the sheet on Today: "Mark Eaten" primary 52px. In the library: "Use for today". Keep existing handlers.
- Motion: sheet slides up with \`softSpring\`; content fades in 120ms later.

**RS2. P2. Sheet component polish.** \`components/ui/Sheet.tsx:35-43\`.
Spec: the native \`<dialog>\` appears without an entrance animation. Add \`@starting-style\` plus \`transition: transform 320ms cubic-bezier(0.2,0.9,0.25,1), overlay 240ms, display 320ms allow-discrete\` so it slides up from the bottom and the backdrop fades in. Desktop: scale 0.96 to 1 and fade. Backdrop \`rgb(29 29 31 / 0.40)\`. Reduced motion: no transform. Title Fraunces 20px/500.

### 4.8 Groceries (\`/groceries\`)

**G1. P1. Header.** \`app/groceries/page.tsx:68-77\`: title uses \`.screen-title\`; apply 28px. Week arrows are 44px, keep.

**G2. P1. Week pills.** \`app/groceries/page.tsx:78-88\`: \`text-[12px]\` on mobile.
Spec: 13px/600 minimum. Keep the sliding pill.

**G3. P1. Progress and actions.** \`app/groceries/page.tsx:92-108\`.
Spec: "x of y items" 14px/600. Progress bar 6px, animate \`scaleX\` with \`gentle\`. "Copy / Share list" and "Hide checked" 44px pills.

**G4. P1. Aisle cards.** \`components/groceries/AisleGroup.tsx:45-49\`.
Spec: \`rounded-card\`, padding 16px. Aisle title DM Sans 17px/600, no icon. Count 13px \`--muted\`.

**G5. P1. Check animation.** \`components/groceries/GroceryRow.tsx:17-25\`: checkbox 28px visual inside a 48px hit area.
Spec: keep. On check: fill \`--action\`, check pops with \`checkSpring\`, item text transitions to \`--muted\` with line-through over 180ms. When all items in an aisle are checked, the aisle count shows a small check.

**G6. P2. Reset area.** \`app/groceries/page.tsx:126-137\`: "Reset / Regenerate Week" label 14px muted.
Spec: keep copy. Buttons 44px.

**G7. P2. Empty state.** \`app/groceries/page.tsx:141-145\`: apply 3.10.

### 4.9 Progress (\`/progress\`) and the chart

**P1. P1. Summary tiles.** \`app/progress/page.tsx:73-79\`: four tiles, value 24px bold DM Sans.
Spec: value uses \`.numeral\` Fraunces 28px/500 tabular. Label 13px \`--muted\`. Tile \`rounded-card\`, padding 16px. "Since start" stays \`--action\` when negative (loss).

**P2. P1. Chart styling.** \`components/progress/WeightChart.tsx:59-69\`.
Spec:
- Height 240px mobile (now 224px).
- Grid: horizontal only, \`--line\`, dashed 2 4, no vertical lines.
- Daily dots: r 3.5, \`--detail\`.
- 7-day average line: \`--accent\`, 3px, round caps.
- Area under the average line: gradient \`rgb(0 122 255 / 0.16)\` to transparent. Use Recharts \`Area\` with the same data, or a \`ComposedChart\`. Presentation only.
- Draw-in: on first mount, animate the average line with Recharts \`isAnimationActive\` and \`animationDuration={900}\`, \`animationEasing="ease-out"\`. Disable when \`prefers-reduced-motion\` is set (read with \`useReducedMotion\`).
- Goal: when \`goalNear\`, dashed line \`--streak\` (keep), plus a right-aligned label "Goal 180 lb" in 12px \`--streak-dark\` using Recharts \`ReferenceLine\` label. When the goal is far, the legend already writes it out (\`WeightChart.tsx:55-57\`); keep that.
- Axis ticks: 12px \`--muted\`.
- Tooltip: glass recipe, \`rounded-[14px]\`, padding 8px 12px, 12px text, replacing the solid dark tooltip (\`WeightChart.tsx:80\`).

**P3. P1. Chart empty state.** \`WeightChart.tsx:32-40\`: apply 3.10.

**P4. P2. 30-day dots grid.** \`components/progress/AdherenceSummary.tsx:35-47\`.
Spec: keep 44px tap areas and 36px dots. Today dot: 2px \`--ink\` ring. Legend 12px.

**P5. P2. Hydration bars.** \`components/progress/HydrationSummary.tsx:38-47\`: animate bar height. Prefer \`transform: scaleY\` from the bottom for 60fps.

**P6. P2. Footer links.** \`app/progress/page.tsx:120-143\`: muted underlined links. Keep. Disclaimer unchanged.

### 4.10 Settings (\`/settings\`)

**ST1. P1. Profile card.** \`app/settings/page.tsx:159-169\`.
Spec: avatar 48px \`--pale\`, \`rounded-card\`. Email 16px/600. Subline 14px \`--muted\`.

**ST2. P1. Grouped lists.** \`app/settings/page.tsx:42-44\`: groups use \`rounded-[22px]\`.
Spec: \`rounded-card\`. Rows min-height 52px (keep), label 16px, value 16px \`--muted\`, chevron 18px \`--muted\`. Pressed row background \`--inset\` (already on buttons).

**ST3. P1. Section labels.** 11px uppercase \`--muted\` (\`app/settings/page.tsx:42\`). Keep, but use tracking 0.06em.

**ST4. P2. Fold sections.** \`SettingsFold\` (\`app/settings/page.tsx:46-75\`): title plus summary with chevron.
Spec: title DM Sans 17px/600, summary 14px \`--muted\`. Chevron rotates with \`pillSpring\`.

**ST5. P2. Edit plan sheet.** \`app/settings/page.tsx:416-451\`: live preview box \`--pale\`. Keep copy. Apply RS2 sheet motion.

**ST6. P2. Danger zone.** \`components/account/AccountActions.tsx:54\` uses \`text-[#ff3b30]\`. Keep the color but move it to a token \`--danger: 255 59 48\` in \`globals.css\` and use the token. Visual only.

### 4.11 Account (\`/account\`)

**A1. P1. Page has no app chrome.** \`app/account/page.tsx:33\`: plain \`main\`, no back link to Settings.
Spec: add a 44px back button (lucide \`ChevronLeft\`, same style as the quiz back button \`btn-sheen\` circle) at the top left linking to \`/settings\`. Title \`.screen-title\` 28px.

**A2. P1. Cards.** \`app/account/page.tsx:39, 51\`: \`rounded-[22px]\`. Spec: \`rounded-card\`.

**A3. P2. Actions.** \`app/account/page.tsx:55-57\`: sign out and delete inside a padded box. Spec: make them full-width list rows, 52px, sign out \`--ink\` 600, delete the danger token. Keep confirmation sheets and copy.

### 4.12 Bottom nav and top bar

**N1. P1. Top bar.** \`components/layout/TopBar.tsx:18-27\`.
Spec: height 56px plus safe area. Background \`rgb(255 255 255 / 0.80)\` with blur 16px saturate 160% on desktop; on touch keep the existing 0.96 solid fallback. Bottom border \`--line\` at 60% opacity, only visible after scrolling 8px (toggle \`data-scrolled\` on the header from a passive scroll listener in \`TopBar\`; UI only). Brand 17px Fraunces.

**N2. P1. Tab bar.** \`components/layout/BottomNav.tsx:56-101\`.
Spec: keep 4 tabs, floating glass, 12px side inset, height about 64px (tabs min-h 54px plus 5px padding). Icons 22px, stroke 1.75 inactive, 2.25 active. Labels 12px/600. Active color \`--action\`. Keep the sliding sled (\`useSlidingPill\`). Keep keyboard hiding.

**N3. P2. Tab press.** Keep the existing press dip in \`glass.css\` (\`.nav-tab > span\`). Ensure reduced motion disables it (already handled).

**N4. P2. Desktop rail.** \`BottomNav.tsx:56\`: solid white rail, 240px. Active item: a \`--pill-fill\` background pill. The rail already shares the \`useSlidingPill\` sled (\`BottomNav.tsx:46\`); make sure it slides vertically between items instead of teleporting. If it does not, add a \`layoutId="rail-active"\` motion span behind the active item.

**N5. P2. Check-in dot.** \`BottomNav.tsx:93-97\`: 10px \`--streak\` dot. Add a one-time pulse on appear: scale 1 to 1.3 to 1, 600ms, not looping.

### 4.13 Review prompt

**RV1. P1. Stars.** \`components/review/ReviewPrompt.tsx:165-192\`: 44px star buttons, unselected \`text-line\`.
Spec: star icon 28px, stroke 1.75. Unselected \`--line\` fill \`--inset\`. Selected fill \`--streak\`, stroke \`--streak\`. On select: each star up to the chosen one pops in sequence, 30ms apart, scale 1 to 1.2 to 1, \`checkSpring\`. Reduced motion: no pop.

**RV2. P1. Card entrance.** \`ReviewPrompt.tsx:129-146\`.
Spec: mobile slides up from the bottom as a sheet (translateY 24px to 0 plus opacity), \`softSpring\`. Desktop scales 0.96 to 1. Keep the glass card and the readability fill in \`review-prompt.css\`.

**RV3. P2. Title.** 26px Fraunces. Spec: 26px is fine; use tracking -0.04em. Keep all copy.

**RV4. P2. Comment box.** \`ReviewPrompt.tsx:205\`: keep. Add focus ring from O9.

---

## 5. Acceptance checklist for the polished build

Viewports and layout
- [ ] 390x844 (DPR 3) and 1280x800: no horizontal scroll on any screen.
- [ ] No layout shift when skeletons swap to content, when the disabled-Continue caption appears, when errors appear on sign-in, or when sheets open (CLS under 0.02 on load).
- [ ] Safe areas respected: top bar, bottom tab bar, sticky landing CTA, sheets.
- [ ] Keyboard-open behavior from PR #57 still works on onboarding, Today steps/weigh-in, Settings edit sheet and the review prompt.

Targets and accessibility
- [ ] Every interactive element has a tap target of at least 44x44 px.
- [ ] Text contrast: body and secondary text use \`--ink\` or \`--muted\`; \`--detail\` only for placeholders and decoration.
- [ ] Focus-visible outline remains 3px \`--accent\`.
- [ ] Bottom nav has exactly Today, Meals, Groceries, Progress.

Motion
- [ ] Animations use transform and opacity only; scrolling stays at 60fps on a mid-range phone (check with Chrome performance panel, 4x CPU throttle: no frame over 32ms during scroll).
- [ ] Sliding pills slide with \`layoutId\`/\`useSlidingPill\`; none teleport.
- [ ] \`prefers-reduced-motion: reduce\`: no slides, count-ups, path drawing, confetti or shimmer; content appears in its final state.
- [ ] \`backdrop-filter\` blur is 16px or less everywhere; touch fallback still disables live blur.
- [ ] Plan reveal finishes within about 2.8s, is skippable by tap, and plays once per session.

Design system
- [ ] Only token colors are used; no new hex colors except the danger token.
- [ ] Radii follow 3.3; no remaining \`rounded-[22px]\` on cards.
- [ ] Headings use Fraunces 500; no \`font-extrabold\` headings.
- [ ] Glass appears only on floating chrome.
- [ ] No external URLs, fonts or assets added (CSP).

Locked content
- [ ] \`APP_NAME\` still comes from \`lib/config.ts\`.
- [ ] Wellness disclaimer, clickwrap text, eligibility copy and refund line are unchanged, word for word.
- [ ] Landing nav still has Log in and Get Started, one hero CTA, no pricing in the hero; \`#price\` unchanged.
- [ ] Paywall flag still off.
- [ ] No changes to \`lib/calc.ts\`, \`lib/data/*\`, \`app/api/*\`, \`lib/server/*\`, \`proxy.ts\`, \`lib/store.tsx\` logic, Supabase/Stripe code, legal text, or tests.

Build
- [ ] \`npm test\` passes.
- [ ] \`npm run build\` passes.
- [ ] Before/after screenshots at 390x844 and 1280x800 attached to the PR for: landing, sign-in, sign-up, each quiz step, plan reveal (building beat, mid-reveal, final), Today, Meals (plan, library, recipe sheet), Groceries, Progress, Settings, Account, review prompt.

---

## Research notes

- Cal AI's recorded onboarding opens by naming the core action, asks setup questions one at a time with large option rows and a Continue button, and frames plan generation as a separate beat ("Time to generate your custom plan" then "your custom plan is ready"). The plan is presented as editable. ([ScreensDesign: Cal AI onboarding and paywall](https://screensdesign.com/articles/cal-ai-onboarding-paywall-analysis/))
- A UI showcase describes Cal AI's onboarding as a quiz-style flow that builds a sense of personalization, and its dashboard as showing key metrics with clear data visualizations, plus a streak card and bottom navigation. ([ScreensDesign: Cal AI UI breakdown](https://screensdesign.com/showcase/cal-ai-calorie-tracker))
- Cal AI's App Store listing describes the flow as answering lifestyle questions to build a plan, then logging meals. ([App Store: Cal AI](https://apps.apple.com/us/app/cal-ai-calorie-tracker/id6480417616))
- Apple: Liquid Glass is a functional layer for controls and navigation floating above content; don't use it in the content layer; use it sparingly. ([Apple HIG: Materials](https://developer.apple.com/design/human-interface-guidelines/materials))
- Apple: Liquid Glass is translucent, reflects and refracts surroundings, and reacts to movement with specular highlights; controls and tab bars form a distinct layer that gives way to content. ([Apple Newsroom](https://www.apple.com/newsroom/2025/06/apple-introduces-a-delightful-and-elegant-new-software-design/))
- Apple motion: add motion purposefully, make it optional, keep feedback brief and precise, and avoid motion on frequent interactions. ([Apple HIG: Motion](https://developer.apple.com/design/human-interface-guidelines/motion))
