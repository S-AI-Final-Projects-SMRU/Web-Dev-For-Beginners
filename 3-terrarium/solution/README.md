# My Terrarium: A project to learn about HTML, CSS, and DOM manipulation using JavaScript 🌵🌱

A small drag and drop code-meditation. With a little HTML, JS and CSS, you can build a web interface, style it, and add an interaction.

![my terrarium](../images/screenshot_gray.png)

## Run and test

**Start the page:** open `index.html` in a browser, or serve this folder with any local server, for example `npx lite-server .` or the VS Code Live Server extension.

**Move plants with the keyboard:**

| Key | Action |
| --- | --- |
| Tab | Move focus to the next plant |
| Enter or Space | Pick up or drop the focused plant |
| Arrow keys | Move the picked-up plant (hold Shift for bigger steps) |
| Escape | Cancel the move and put the plant back |

Screen readers announce these instructions when a plant gets focus.

**Run the browser check** from the repository root. Playwright is a dev dependency in the root `package.json`, so `npm ci` installs it; if it is missing, the check prints these steps:

```bash
npm ci
npx playwright install chromium
node tests/course/r59-t001.mjs
```

[`tests/course/r59-t001.mjs`](../../tests/course/r59-t001.mjs) serves the repository from a temporary local server and drives this page in Chromium. A passing run prints `"status": "PASS"` with 13 checks and exits 0; any failed assertion exits 1.

## Credits

Written with ♥️  by [Jen Looper](https://www.twitter.com/jenlooper)

The terrarium created via CSS was inspired by Jakub Mandra's glass jar [codepen](https://codepen.io/Rotarepmi/pen/rjpNZY).

The artwork was hand drawn by [Jen Looper](http://jenlooper.com) using Procreate.

## Deploy your Terrarium

You can deploy, or publish your terrarium to the web using Azure Static Web Apps. 

1. Fork this repo

2. Press this button

[![Deploy to Azure button](https://aka.ms/deploytoazurebutton)](https://portal.azure.com/?feature.customportal=false&WT.mc_id=academic-77807-sagibbon#create/Microsoft.StaticApp)

3. Walk through the wizard creating your app. Make sure you set the app root to either be `/solution` or the root of your codebase. There's no API in this app, so don't worry about adding that. A .github folder will be created in your forked repo that will help Azure Static Web Apps' build service build and publish your app to a new URL.



