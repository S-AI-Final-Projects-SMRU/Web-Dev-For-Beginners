# Bank app

> Example solution for the bank app project, built with vanilla HTML5, CSS and JavaScript (no frameworks or libraries used).

## Running the app

First make sure you have the [API server](../api/README.md) running.

Any web server can be used to run the app, but since you should have [Node.js](https://nodejs.org) installed anyway to run the API, you can:

1. Git clone this repo.
2. Open a terminal, navigate to this directory, then run `npx lite-server .`. It will start a development web server on port `3000`
3. Open `http://localhost:3000` in a browser to run the app.

## Browser check: repeated initialization and routing

[`tests/course/r59-t004.mjs`](../../tests/course/r59-t004.mjs) serves this folder from a temporary local server (extensionless paths fall back to `index.html`, like `lite-server`) and drives the app in Chromium. It initializes and re-renders the routes more than once and checks that each action runs once: one login or register submit, Back, Forward, Logout and an unknown route each cause a single route change, with one copy of each node and submit listener, no pending timers and no intervals.

From the repository root. Playwright is a dev dependency in the root `package.json`, so `npm ci` installs it where the check imports it from:

```
npm ci
npx playwright install chromium
node tests/course/r59-t004.mjs
```

A passing run ends with `PASS: 31/31 checks`. The only console error allowed is the 404 for `assets/fontawesome/css/all.min.css`, which `index.html` links but the repository does not contain. The check does not call the API server in `../api`.
