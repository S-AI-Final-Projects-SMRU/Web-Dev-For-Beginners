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
| Check, light and dark ([results.json](./results.json): inputs, expected, actual, versions) | 12/12 pass, exit 0 |
| `R59_T003_FORCE_FAIL=1` (wrong expected alt text) | fails, exit 1 |
| `R59_T003_LOW_CONTRAST=1` (alt text in the page's faint grey) | contrast check fails, exit 1 |

The "changed behavior" is the same as the baseline.

## Limits

- The page is served over HTTP as a plain web page; the extension is not loaded into a browser, so the toolbar popup and manifest are not verified.
- The page calls no extension API, so nothing was stubbed. No real-device results.
- The 404 console message comes from the deliberate fixture and is the only console error allowed.
- Playwright 1.65.2 is locked in the root `package.json` and `package-lock.json`.

## Changes after review

- **Clean install:** the root `npm ci` failed with `EINTEGRITY` because `main`'s lockfile gave `got@11.8.5` the integrity hash of `got@9.6.0`. The lockfile now has the registry's hash for 11.8.5, an `overrides` entry keeps `got` at 11.8.5, and Playwright moved from `tests/course/` to the root. These `package.json` and `package-lock.json` changes are byte-identical to R59-T004's. If Playwright is missing, the check prints the install steps and exits 1.
- **Contrast:** the old check only confirmed that the alt text colour differs from the background. It now computes the WCAG contrast ratio against the first opaque background behind the image and requires at least 4.5:1. Measured: 21:1 in light mode, 16.51:1 in dark mode.
- **Re-run from a clean copy:** see [clean-install-run.txt](./clean-install-run.txt).
