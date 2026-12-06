// R59-T004 baseline 2: what happens when a signed-out visitor is sent to an unknown route.
// Run: node work/R59-T004/baseline-unknown-route.mjs   (writes baseline-unknown-route.json)
// R59_T004_APP_DIR points at another copy of the app, e.g. to measure the code before a fix.
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { chromium } from '../../tests/course/node_modules/playwright/index.mjs';

const dir = process.env.R59_T004_APP_DIR ?? path.resolve(import.meta.dirname, '../../7-bank-project/solution');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const server = http.createServer(async (req, res) => {
	const pathname = new URL(req.url, 'http://localhost').pathname;
	const file = path.join(dir, path.extname(pathname) ? pathname : 'index.html');
	try {
		const body = await fs.readFile(file);
		res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] }).end(body);
	} catch { res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch();
const page = await (await browser.newContext()).newPage();
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(e.message));
await page.addInitScript(() => {
	if (!Array.isArray(JSON.parse(localStorage.getItem('accounts') || 'null'))) localStorage.setItem('accounts', '[]');
});
await page.goto(`http://127.0.0.1:${server.address().port}/index.html`);
await page.evaluate(() => {
	window.__calls = { navigate: 0, updateRoute: 0 };
	for (const name of Object.keys(window.__calls)) {
		const original = window[name];
		window[name] = (...args) => { window.__calls[name]++; return original(...args); };
	}
});
const before = await page.evaluate(() => history.length);
await page.evaluate(() => navigate('/missing')); // signed out, unknown route
await page.waitForTimeout(500);
const result = {
	appDir: path.relative(process.cwd(), dir) || '.',
	afterUnknownRoute: await page.evaluate((b) => ({
		path: location.pathname, title: document.title,
		callsToNavigate: window.__calls.navigate, callsToUpdateRoute: window.__calls.updateRoute,
		historyEntriesAdded: history.length - b,
	}), before),
	pageErrors,
	chromium: browser.version(),
};
await browser.close(); server.close();
await fs.writeFile(path.join(import.meta.dirname, 'baseline-unknown-route.json'), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result, null, 2));
