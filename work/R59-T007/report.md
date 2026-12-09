# R59-T007 evidence: score and lives in 6-space-game/5-keeping-score

- Page: `6-space-game/5-keeping-score/solution/index.html` loads `app.js`, which draws everything on `<canvas id="canvas">` (1024 x 768).
- Setup command (lesson): `cd 6-space-game/5-keeping-score/solution && npm start`, which serves on http://localhost:5000.
- Check: `node tests/course/r59-t007.mjs`. It starts a built-in Node static server on a free port and waits until `index.html` returns 200. Each scenario runs in a fresh browser context. The browser and server are closed in `finally`.
- Tool versions: Node v26.14.0, Playwright 1.65.2, Chromium 159.0.8154.6, macOS arm64.
- No permissions or hardware are needed (keyboard and canvas only), so nothing is stubbed.

## What the check reads

- **Game state:** `hero.points`, `hero.life`, the number of enemies and lasers in `gameObjects`, and `hero.x`.
- **What is drawn:** an init script wraps `fillText` and `drawImage` and records each frame. This gives the score text with its font, colour and position, and the number of `life.png` icons drawn.
- **Layout:** the canvas size and its rendered size, plus red pixels in the score area.
- **Errors:** any `pageerror` or `console.error` fails the scenario.

## Baseline (original app.js): 8 of 9 checks pass, exit code 1

| Input | Expected | Actual |
|---|---|---|
| Page load | 0 points, 3 lives, 3 icons, 25 enemies, "Points: 0" in red 30px Arial at (10, 748) | same |
| Space from the start (hero.x 467) | 100 points, 24 enemies, "Points: 100" | same |
| ArrowRight x47, then ArrowUp one step per frame until a crash | 2 lives, 2 icons, 24 enemies, 0 points | same |
| ArrowLeft x30 (hero.x 317), then Space: the laser covers x 362-371, across the edge at x 365 where two enemies touch | 100 points, 24 enemies | **200 points, 23 enemies** |

Cause: `updateGameObjects` tests each laser against every enemy in the same frame. `intersectRect` counts touching edges as a hit, and the enemies in a row touch each other. So one laser could destroy two enemies and score twice. See `original-code-run.txt` and `baseline.json`.

## Change

`solution/app.js` now skips a laser or an enemy that is already marked `dead` in this frame. So one laser hits one enemy, and one hit scores 100 points.

## After the change: 10 of 10 checks pass, exit code 0

See `fixed-code-run.txt` and `results.json`. The check passed 3 runs in a row.

## The check fails when it should

`R59_T007_FORCE_FAIL=1` expects 999 points per hit. The check fails at the first hit and exits with code 1 (`forced-failure-run.txt`).

## Note on the crash scenario

An earlier version of the test pressed ArrowUp as fast as possible. That moved the ship about 50 px between two collision checks (the loop runs every 100 ms), so the ship hit two enemies at once and lost 2 lives. A player can't press keys that fast, so the test now waits one frame after each press. The game code was not changed for this.

## Screenshots (review aid only)

`start.png` and `after-one-hit.png`, made by `screenshot.mjs`.

## Out of scope

The same laser loop is in `4-collision-detection` and `6-end-condition`. This task covers lesson 5 only, so those lessons are unchanged.

## Clean copy

A fresh clone of the branch, then `npm ci`, then the check: PASS 10/10, exit code 0 (`clean-install-run.txt`).
