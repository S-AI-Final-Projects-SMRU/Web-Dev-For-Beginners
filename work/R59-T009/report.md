# R59-T009 evidence: motion and focus preferences, 6-space-game/6-end-condition

- Page: `6-space-game/6-end-condition/solution/index.html` loads `app.js`, which draws the game on `<canvas id="canvas">` (1024 x 768). Lesson 6 adds the end condition:
  - losing shows a red "You died" message
  - winning shows a green "Victory" message
  - Enter restarts
- Setup command (lesson): `cd 6-space-game/6-end-condition/solution && npm start`, which serves http://localhost:5000.
- Check: `node tests/course/r59-t009.mjs`.
  - It starts a built-in Node static server on a free port and waits until `index.html` returns 200.
  - It runs at **1280 x 800** and **320 x 640** (the WCAG reflow width), with `reducedMotion: 'reduce'`, using a fresh browser context for each scenario.
  - The browser and server close in `finally`.
  - Every check is recorded. Any failed check, page error or console error makes it exit 1.
- Tool versions: Node v26.14.0, Playwright 1.65.2, Chromium 159.0.8154.6, macOS arm64.
- No permissions or hardware are used (keyboard and canvas only), so nothing is stubbed. There are no real-device results.

## Motion

The game animates with `setInterval`: the game loop every 100 ms, enemies every 300 ms and lasers every 100 ms. This motion is the game itself, so there is no decorative animation to reduce. The page does not read `prefers-reduced-motion`, and this change does not alter the motion. Under reduced motion the check confirms these all still work and are on screen:
- the controls
- the loss, victory and restart messages
- the score and lives

## Baseline (original index.html): 21 of 28 checks pass, exit code 1

| Check (both widths, reduced motion) | 1280 px | 320 px |
|---|---|---|
| ArrowLeft moves 20 px, Space fires | pass | pass |
| Loss shows the red message at the canvas centre (512, 384); Enter restarts with 0 points, 3 lives, 25 enemies | pass | pass |
| Win (set-up: one enemy left above the ship, then a real shot) shows the green message | pass | pass |
| Whole loss and victory messages on screen | pass | **fail**: the canvas stays 1024 px wide, so the messages run off the right edge |
| Game fits the viewport, no sideways scrolling | pass | **fail** |
| Tab focuses the game with a visible outline | **fail**: focus stays on `BODY`, no outline | **fail** |
| Keys still work while the game has focus | **fail**: nothing can be focused | **fail** |

Files: `original-code-run.txt`, `baseline.json`, `before-focus-*.png`, and `loss-320px-before.png` (the message is cut off: "You died !!! Press [En…").

## Change (index.html only, app.js untouched)

- The canvas gets `tabindex="0"`, `role="application"` and an `aria-label` that names the game and its keys.
- `canvas:focus-visible` gets `outline: 4px solid #005fcc; outline-offset: 4px`. The outline is drawn on the white page, outside the black canvas.
- `canvas { display: block; max-width: 100%; height: auto; }` makes CSS scale the canvas down to fit. The 1024 x 768 drawing buffer and all game coordinates stay the same.
- Adds `lang`, `charset`, a viewport `meta` and a `<title>`.

## After the change: 28 of 28 checks pass, exit code 0

- The check passed 3 runs in a row (`fixed-code-run.txt`, `results.json`).
- The focus check is pixel-based. It takes a real screenshot at a point 6 px left of the canvas. That pixel is white before Tab and `rgb(0, 95, 204)` after, at both widths.
- Screenshots: `focus-desktop.png`, `focus-narrow.png` and `loss-320px-after.png`. They are a review aid made by `screenshot-loss.mjs`, not part of the checks.

## The check fails when it should

`R59_T009_FORCE_FAIL=1` expects a wrong loss message. The check exits 1 (`forced-failure-run.txt`).

## Limits

- At 320 px the scaled canvas text is small, about 9 px. It is fully visible, but a larger, wrapped message would need changes to `app.js` drawing code, which is outside this task's static layout fix.
- The end message is drawn on the canvas only, so screen readers do not announce it. That is not changed here.

## Clean copy

A fresh clone of the branch, then `npm ci`, then the check: PASS 28/28, exit code 0 (`clean-install-run.txt`).
