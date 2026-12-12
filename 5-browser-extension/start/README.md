# Carbon Trigger Browser Extension: Starter Code

Using tmrow's C02 Signal API to track electricity usage, build a browser extension so that you can have a reminder right in your browser about how heavy your region's electricity usage is. Using this extension ad hoc will help you to make judgement calls on your activities based on this information.

![extension screenshot](../extension-screenshot.png)

## Getting Started

You will need to have [npm](https://npmjs.com) installed. Download a copy of this code to a folder on your computer.

Install all the required packages:

```
npm install
```

Build the extension from webpack

```
npm run build
```

To install on Edge, use the 'three dot' menu on the top right corner of the browser to find the Extensions panel. From there, select 'Load Unpacked' to load a new extension. Open the 'dist' folder at the prompt and the extension will load. To use it, you will need an API key for CO2 Signal's API ([get one here via email](https://www.co2signal.com/) - enter your email in the box on this page) and the [code for your region](http://api.electricitymap.org/v3/zones) corresponding to the [Electricity Map](https://www.electricitymap.org/map) (in Boston, for example, I use 'US-NEISO').

![installing](../install-on-edge.png)

Once the API key and region is input into the extension interface, the colored dot in the browser extension bar should change to reflect your region's energy usage and give you a pointer on what energy-heavy activities would be appropriate for you to perform. The concept behind this 'dot' system was given to me by the [Energy Lollipop extension](https://energylollipop.com/) for California emissions.

## Browser check: missing header image

[`tests/course/r59-t003.mjs`](../../tests/course/r59-t003.mjs) serves `dist/` from a temporary local server and opens the popup page as a plain web page, without extension APIs. It checks that a missing header image leaves its alt text, "plants and people", in place with a contrast ratio of at least 4.5:1 (WCAG AA) and that the image returns after a reload.

From the repository root. Playwright is a dev dependency in the root `package.json`, so `npm ci` installs it; if it is missing, the check prints these steps:

```
npm ci
npx playwright install chromium
node tests/course/r59-t003.mjs
```

A passing run ends with `PASS: 12/12 checks`. This check does not load the extension into Edge or Chrome, so it does not verify the toolbar popup or the manifest.

## Browser check: popup layout regression

The popup page is `dist/index.html`, the `default_popup` in `dist/manifest.json`. It shows the header image (`<img alt="plants and people">`, 800 px wide) and the heading "Welcome to Your Personal Carbon Trigger!". The rule `img { max-width: 100%; }` in `dist/styles.css` shrinks the image to fit the popup.

[`tests/course/r59-t010.mjs`](../../tests/course/r59-t010.mjs) opens the popup at 360 px and 800 px wide. It checks that the image loads and fits, the heading sits below it, nothing scrolls sideways, and there are no errors. The page needs no extension APIs yet, so nothing is stubbed.

The check then makes a temporary copy of `dist/` with only `max-width: 100%` removed. It runs the same assertion on the copy, which must reject it because the image overflows the popup. The copy is deleted afterwards, and the check confirms the real `styles.css` is unchanged.

Run it from the repository root:

```
npm ci
npx playwright install chromium
node tests/course/r59-t010.mjs
```

A passing run ends with `PASS: 12/12 checks`. Like the check above, it opens the popup as a plain web page and does not load the extension into a browser.
