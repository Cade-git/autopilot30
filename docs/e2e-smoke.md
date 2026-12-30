# Signed-out smoke tests

Playwright checks the live EasyLean site after each successful Vercel preview and production deployment. The suite is **signed-out and read-only**. Preview deployments share the **production database**, so the smoke never signs up, signs in, or writes data.

## What it checks

- Landing (`/`): HTTP 200, no console errors, no failed same-origin requests except expected 401s, no non-GET page requests, no horizontal scroll at 320 px, the 18+ fine print exactly four times, the underweight disclaimer, every **Get Started** link into `/onboarding`, and CTA tap targets of at least 44 px.
- Quiz (`/onboarding`): age 17 shows the 18+ block; valid sample answers walk the 5-step quiz to the Day-1 preview and the sign-up screen **without submitting**.
- `/privacy`, `/terms`, and `/refunds` (when published) return 200 with a heading.
- `/manifest.json` is JSON with a name and icons; `/sw.js` returns 200 from a plain GET. The smoke browser blocks service workers, so the worker never registers and cannot POST.
- Meal photos `/meals/el001.webp` and `/meals/thumbs/el001.webp` return `image/webp`.
- `/api/library` returns 238 meals.
- `/api/version` returns JSON. When `EXPECTED_SHA` is set, `buildId` must equal that SHA.
- `/demo` is loaded when it is publicly reachable; otherwise the gated route is skipped.
- Signed-out `/today` and `/meals` redirect instead of returning 500.
- `/api/cron/notifications` without auth returns 401.

The suite runs on mobile Chromium at 390×844. Landing also runs on a 1440 px desktop project.

## Run locally

```bash
SMOKE_BASE_URL=https://easylean.app npm run smoke
```

`npm test` stays the Vitest unit suite and does not run Playwright.

## Preview bypass secret

Preview URLs (`*.vercel.app`) are protected by Vercel Authentication.

1. Vercel → Project Settings → Deployment Protection → **Protection Bypass for Automation**. Create a secret.
2. GitHub → repo Settings → Secrets and variables → Actions. Add `VERCEL_AUTOMATION_BYPASS_SECRET` with that value.

When the secret is set, those two headers are added only when the request URL's origin equals `SMOKE_BASE_URL`. The suite does not set them globally. Each redirect hop is intercepted on its own, so a hop to another host never inherits the header. Cross-origin requests never receive them. Traces, videos, and screenshots stay off while the secret is set, because this repository is public.

Every test installs a read-only guard. Page requests other than GET, HEAD, or OPTIONS are aborted. The `request` fixture, `page.request`, `context.request`, and `playwright.request.newContext()` all throw on `post`, `put`, `patch`, `delete`, and on `fetch` with any method other than GET or HEAD, and the test fails. `npm run check:smoke-requests` fails if a spec uses those request APIs directly. Service workers are blocked in the smoke config.

Local self-tests cover the cross-origin bypass rule, a page POST abort, an API POST rejection through the real `request` fixture, and service-worker blocking from the suite config. Those self-tests may use `127.0.0.1`; the live smoke run still refuses that host as `SMOKE_BASE_URL`.

Allowed smoke hosts: `easylean.app`, `www.easylean.app`, `*-cade-gits-projects.vercel.app`, and `autopilot30-*.vercel.app`. Any other host fails immediately.

If the secret is missing and the URL is an allowed preview host, the suite **skips** with a clear message instead of failing. Production `https://easylean.app` is public, so local prod smoke does not need the bypass secret.

## Never write data

Do not add sign-in, sign-up, checkout, sync, or other writes to this suite. Previews use the production database.

## CI triggers

`.github/workflows/smoke.yml` runs on:

- `deployment_status` when `state == success` (`SMOKE_BASE_URL` from `environment_url` or `target_url`, `EXPECTED_SHA` from `deployment.sha`)
- `workflow_dispatch` with a `url` input
- `repository_dispatch` type `prod-deployed` with `client_payload.url` and `client_payload.sha`

GitHub only starts `deployment_status` and `repository_dispatch` workflows from the repository **default branch**. This repo's default branch is `main`, so the workflow must land on `main` before automatic runs fire.

Vercel currently posts commit statuses for this project. The GitHub Deployments API for `Cade-git/autopilot30` was empty when this smoke was added, so `deployment_status` may not fire for Git or API (`gitSource`) production deploys. If that stays true, keep the `deployment_status` Events toggle on in Vercel Git settings, and/or send:

```bash
gh api repos/Cade-git/autopilot30/dispatches \
  -f event_type=prod-deployed \
  -f client_payload[url]=https://easylean.app \
  -f client_payload[sha]=<commit-sha>
```

The workflow also accepts Vercel's `vercel.deployment.success` and `vercel.deployment.promoted` repository dispatch events.
