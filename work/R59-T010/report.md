# R59-T010 evidence: popup layout regression, 5-browser-extension (lesson 1, about browsers)

## Setup

- **Page:** `5-browser-extension/start/dist/index.html`, the `action.default_popup` in `dist/manifest.json` (manifest v3).
  - It loads `styles.css` and `main.js`. `main.js` is empty in the starter, because lesson 1 only builds the popup markup.
  - It shows `<img alt="plants and people" src="images/plants-people.png">` (800 x 487 px) and `<h1>Welcome to Your Personal Carbon Trigger!</h1>`.
- **Setup command (lesson):** `cd 5-browser-extension/start && npm install && npm run build`, then load `dist/` unpacked in the browser.
- **Check:** `node tests/course/r59-t010.mjs`.
  - It serves `dist/`, and a temporary fixture, from built-in Node static servers on free ports, and waits until each returns 200.
  - Each width runs in a fresh browser context.
  - The browser, the servers and the fixture folder are removed in `finally`.
- **Tool versions:** Node v26.14.0, Playwright 1.65.2, Chromium 159.0.8154.6, macOS arm64.
- **Browser context:** the popup page uses no extension APIs yet, and the check asserts `window.chrome?.runtime` is `undefined`, so nothing is stubbed. Loading the unpacked extension into a real browser is not part of the check, and there are no real-device results.

## Main visible behaviour (baseline): already correct

At 360 px (a narrow popup) and at 800 px (the widest an extension popup can be):
- the image loads (`naturalWidth` 800) and its computed `max-width` is `100%`
- the image fits inside the popup
- the heading is below the image and inside the popup
- there is no sideways scrolling
- there are no page or console errors

The app needed no change, so no source file is edited. See `baseline-run.txt` and `baseline.json`.

## Deliberate break (temporary fixture)

The check copies `dist/` to a temporary folder and removes only `max-width: 100%` from the `img, iframe` rule in `styles.css`. It also asserts that the copy differs from the real stylesheet by that rule alone.

| | Real popup | Fixture without `max-width` |
|---|---|---|
| Image computed `max-width` | `100%` | `none` |
| Image fits the popup (360 px and 800 px) | yes | **no**: the right edge is at 829 px |
| Sideways scrolling | no | **yes**: scroll width 834 px |
| Heading text and position, alt text, errors | correct | correct (unchanged) |

The same popup assertion that passes on the real page rejects the fixture. A second check confirms why: the image overflows and the page scrolls sideways, and nothing else differs. Screenshots (review aid only): `popup-360px-real.png` and `popup-360px-fixture-no-max-width.png`.

## The final application contains no mutation

- The check compares the SHA-256 of the real `dist/styles.css` before and after the run.
- `git status` shows `5-browser-extension/start/dist` unchanged.
- The fixture folder is deleted after the run, and none are left in the temp directory.

## The check fails when it should

- `R59_T010_FORCE_FAIL=1` expects the wrong heading, and the check exits 1 (`forced-failure-run.txt`).
- `real-css-broken-run.txt`: I temporarily removed the rule from the **real** `dist/styles.css` (not committed, restored straight after). The check exits 1 on the real popup with `fitsPopup: false`, `maxWidth: 'none'` and `horizontalScroll: true`. That is the intended behavioural reason.

## Results

12 of 12 checks pass, exit code 0, in several runs in a row (`results.json`).

## Note on the README

The run and test section is in `5-browser-extension/start/README.md`, next to the R59-T003 popup check. That is the README for the page this check opens. The lesson README, `1-about-browsers/README.md`, is the lesson text, so I didn't change it.

## Clean copy

A fresh clone of the branch, then `npm ci`, then the check: PASS 12/12, exit code 0 (`clean-install-run.txt`).
