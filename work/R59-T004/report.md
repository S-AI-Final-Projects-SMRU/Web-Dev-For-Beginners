# R59-T004 Verification Report

- **Page**: `7-bank-project/solution/index.html`
- **Anchors**: `#app` (mount point), `#login` (login template, rendered into `#app`), `#loginTitle` (h1), `#loginHeading` (h2)
- **Linked files**: `app.js`, `styles.css`, `logo.svg`. `index.html` also links `assets/fontawesome/css/all.min.css`, which is not in the repository (404, icons do not render).
- **Scope**: routing links (login/register submit, Back, Forward, Logout), route changes and the unknown-route view.
- **Command**: `node tests/course/r59-t004.mjs`

## Baseline (before any change)

Recorded by [baseline.mjs](./baseline.mjs) into [baseline.json](./baseline.json), and by [baseline-unknown-route.mjs](./baseline-unknown-route.mjs) into [baseline-unknown-route.json](./baseline-unknown-route.json).

| Behavior | Baseline | Expected |
| --- | --- | --- |
| First render (`/login`) | one `#loginForm`, `#loginTitle`, `#loginHeading`; one child in `#app` | same |
| One login submit | `navigate` 2x, `updateRoute` 2x, `getAccount` 4x, 2 history entries added | `navigate` 1x, 1 history entry |
| One register submit (fresh storage) | 2 page errors, one per submit handler | one handler |
| Signed-out visit to an unknown route | `navigate` 3x, 3 history entries | login reached with 2 (`/missing`, then `/login`) |

## Changes (all in `7-bank-project/solution/app.js`)

The target behavior was **not** already correct, so three small fixes were made.

1. `attachAuthHandlers` added a second submit listener to the login and register forms that `attachGlobalHandlers` had already wired. It now uses the same `__wired` guard.
2. `refresh()` carried on to `updateDashboard()` after `updateAccountData()` had already logged out, so a signed-out visit to an unknown route redirected twice. It now stops when there is no account.
3. With the duplicate redirect gone, `updateRoute` overwrote the redirected route's title (`Login`) with `My Account`. The title is now set before `init()` runs.

## Results

| Run | Result |
| --- | --- |
| Check after the fixes ([results.json](./results.json): inputs, expected, actual, versions) | 31/31 pass, exit 0 |
| Same check against the original `app.js` ([original-code-run.txt](./original-code-run.txt)) | fails, exit 1: 2 submit listeners on `#loginForm` and `#registerForm` instead of 1 |
| `R59_T004_FORCE_FAIL=1` (wrong expected title; [forced-failure-run.txt](./forced-failure-run.txt)) | fails, exit 1 |

The check covers: first and second initialization (reload), three repeated `updateRoute()` calls, one login submit, one register submit, two rounds of login, Back, Forward and Logout, an unknown URL while signed out, and an unknown route while signed in. It asserts exactly one of each generated node, one distinct submit listener per form, one `popstate` and one `storage` listener, no pending timers, no intervals, one call per route change and one history entry per action. It also rejects page errors, external requests and any console error other than the known missing stylesheet.

## Limits

- Served by a small Node server that mimics `npx lite-server .` (history fallback); `lite-server` itself was not run.
- The API server in `7-bank-project/api` is not used; the app stores accounts in `localStorage`.
- Chromium only; no real-device results and no native features were involved, so nothing was stubbed.
- The test seeds one account in `localStorage` for login scenarios.
- **Not fixed (out of scope):** with empty storage, `getAccounts()` returns `null` instead of `[]` (`JSON.parse("null")` is valid), so the first register throws `Cannot read properties of null (reading 'find')`. The check avoids it by seeding accounts.
- **Observed, not changed:** there is no separate not-found view. An unknown route renders the dashboard, which redirects signed-out visitors to `/login`; a signed-in user stays on the dashboard at the unknown URL.
- Playwright is locked in `tests/course/package.json`, as in R59-T003.
