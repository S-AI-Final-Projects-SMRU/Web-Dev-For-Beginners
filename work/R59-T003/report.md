# R59-T003 Verification Report

- **Page**: `5-browser-extension/start/dist/index.html`
- **`img` anchor**: the decorative header illustration above the heading, not a control
- **Linked files**: `styles.css` and `main.js` (the starter script holds only comments)
- **Command**: `node tests/course/r59-t003.mjs`

## Baseline (before any change)

Recorded in [baseline.json](./baseline.json) by [baseline.mjs](./baseline.mjs).

| State | Result |
| --- | --- |
| Image present ([screenshot](./baseline-present-light.png)) | loads (natural width 800), no errors |
| Image missing, light ([screenshot](./baseline-missing-light.png)) | alt text "plants and people" shown, no page errors, one 404 console message |
| Image missing, dark ([screenshot](./baseline-missing-dark.png)) | same, with light text on the dark background |

## Outcome

The target behavior was already correct, so no HTML, script or style was changed. The contribution is a regression test and documentation.

| Run | Result |
| --- | --- |
| Check, light and dark ([results.json](./results.json): inputs, expected, actual, versions) | 10/10 pass, exit 0 |
| `R59_T003_FORCE_FAIL=1` (wrong expected alt text) | fails, exit 1 |

The "changed behavior" is the same as the baseline.

## Limits

- The page is served over HTTP as a plain web page; the extension is not loaded into a browser, so the toolbar popup and manifest are not verified.
- The page calls no extension API, so nothing was stubbed. No real-device results.
- The 404 console message comes from the deliberate fixture and is the only console error allowed.
- Playwright is locked in `tests/course/package.json`. Adding it to the root manifest failed with an `EINTEGRITY` error on an existing dependency (`got@11.8.5`).
