# Space Game Part 5: Scoring and Lives (solution)

## Run it

Entry point: `index.html`, which loads `app.js` and draws the whole game on `<canvas id="canvas">` (1024 x 768).

```bash
cd 6-space-game/5-keeping-score/solution
npm start
```

Then open http://localhost:5000. (`npm start` runs `npx http-server -c-1 -p 5000`.)

Controls: arrow keys move the ship, Space fires a laser.

## What to look for

- At the start the bottom left shows **Points: 0** in red, and the bottom right shows **3 ship icons** (lives).
- Press Space once without moving. The laser hits one enemy: the enemy disappears and the score becomes **Points: 100**.
- Move into an enemy. That enemy disappears and one life icon goes, leaving **2**.

## Test it

From the repository root:

```bash
npm install
npx playwright install chromium
node tests/course/r59-t007.mjs
```

The check starts its own local server, plays each step above in a fresh browser, and exits with code 1 if any result is wrong or the page logs an error. It also checks that one laser fired at the edge between two enemies scores 100 points, not 200.
