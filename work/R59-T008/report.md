# R59-T008 evidence: saved account text stays text (7-bank-project, lesson 4 state management)

- Page: `7-bank-project/solution/index.html` plus `app.js`. Views render into `#app`. The login view has `#loginTitle` and `#loginHeading`.
- Setup command (README): `cd 7-bank-project/solution && npx lite-server .`, served on port 3000.
- Check: `node tests/course/r59-t008.mjs`. A built-in Node server starts on a free port, with extensionless paths falling back to `index.html` like lite-server. The check waits until `index.html` returns 200. Each scenario runs in a fresh browser context, and the browser and server are closed in `finally`.
- Tool versions: Node v26.14.0, Playwright 1.65.2, Chromium 159.0.8154.6, macOS arm64.
- No permissions or hardware are used, so nothing is stubbed.
- Test string: `<img src=x onerror="window.__xss=1">`.

## Where user text enters the page

| Text | Comes from | Shown by |
|---|---|---|
| Account description | register form, or `savedAccount` restored from `localStorage` | `setTextByAnyId`, which uses `textContent` |
| Transaction object | transaction dialog, or restored account | `td.textContent` |
| Error messages | fixed strings in `app.js` | `updateElement`, which uses `append(string)` (a text node) |

`innerHTML` is only used to clear `#app` and `#transactions`, with `''`. There is no intended rich HTML, so no separate HTML contract is needed.

## Assertions

For each scenario the check asserts:
- The element's `textContent` is exactly the typed or saved string.
- The element has 0 child elements and is visible (it has a box and is not hidden).
- A MutationObserver set up before the app loads records 0 added `<img>` elements other than the logo.
- There are 0 `img[src="x"]` elements, and `window.__xss` was never set.
- `localStorage` keeps the same text.
- There are no page errors, and no console errors except the known 404 for `assets/fontawesome/css/all.min.css`.

## Baseline (original app.js): 12 of 13 checks pass, exit code 1

- **Text safety was already correct.** Restore (first load and reload), adding a transaction and logout all passed. The string showed as text, nothing was injected and no handler ran.
- **First visit was broken.** On a brand-new browser, `migrateSchema()` calls `getAccounts()`. That runs `JSON.parse(localStorage.getItem('accounts'))`, which is `JSON.parse(null)`, which is `null`. The app then saved `"null"` as the account list. Registering then threw `Cannot read properties of null (reading 'find')`, twice, and stayed on `/login`. So a new user could not register, and the register path could not be checked at all.
- Evidence: `original-code-run.txt`, `baseline.json`, and `first-visit-before.json` (made by `baseline-first-visit.mjs`).

## Change

`getAccounts()` now always returns an array. A missing or invalid stored value gives `[]`, and an already-stored `"null"` is repaired the next time it is read. No rendering code changed.

## After the change: 17 of 17 checks pass, exit code 0

- The check passed 3 runs in a row (`fixed-code-run.txt`, `results.json`).
- `first-visit-after.json`: the first visit stores `[]`, register reaches `/dashboard`, and there are no page errors.

## The check fails when it should

- `R59_T008_FORCE_FAIL=1` expects the wrong description. The check exits 1 (`forced-failure-run.txt`).
- Real unsafe code is caught too. I temporarily changed `setTextByAnyId` to use `innerHTML`, which was not committed. The description became `Savings` plus a real `<img>` child, and the check exits 1 (`unsafe-innerhtml-run.txt`).

## Out of scope

- The register handler is attached twice, which is why the error appears twice. R59-T004 (PR #14) covers that.
- Where to document: the run and test section is in `7-bank-project/4-state-management/README.md`. R59-T004 already adds a section at the end of `solution/README.md`, so putting it there would make the two PRs conflict.

## Clean copy

A fresh clone of the branch, then `npm ci`, then the check: PASS 17/17, exit code 0 (`clean-install-run.txt`).
