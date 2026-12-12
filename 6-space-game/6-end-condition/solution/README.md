# Space Game Part 6: End and Restart (solution)

## Run it

Entry point: `index.html`, which loads `app.js` and draws the whole game on `<canvas id="canvas">` (1024 x 768).

```bash
cd 6-space-game/6-end-condition/solution
npm start
```

Then open http://localhost:5000. (`npm start` runs `npx http-server -c-1 -p 5000`.)

Controls: arrow keys move the ship, Space fires, Enter starts a new game after the game ends.

## What to look for

- Lose all 3 lives: the canvas shows the red **You died !!! Press [Enter] to start a new game Captain Pew Pew**.
- Destroy every enemy: it shows the green **Victory!!! Pew Pew... - Press [Enter] to start a new game Captain Pew Pew**.
- Press Enter: a new game starts with 0 points, 3 lives and 25 enemies.

## Motion and focus

- **Motion:** the moving ships and lasers are the game itself, so they keep moving when the system setting "reduce motion" is on. There is no decorative animation to turn off. The end messages are still text and do not move.
- **Focus:** press Tab to focus the game. A blue outline shows around it.
- **Narrow screens:** the game shrinks to fit the screen width, so the whole end message stays visible.

## Test it

From the repository root:

```bash
npm install
npx playwright install chromium
node tests/course/r59-t009.mjs
```

The check runs at 1280 px and 320 px wide with reduced motion emulated. It covers the controls, losing, winning, restarting with Enter, the layout and the Tab focus outline. It exits with code 1 if any result is wrong or the page logs an error.
