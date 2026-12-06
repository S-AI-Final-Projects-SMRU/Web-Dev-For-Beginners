// R59-T004 baseline: record how the bank app behaves BEFORE any edit.
// Run: node work/R59-T004/baseline.mjs   (writes work/R59-T004/baseline.json)
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { chromium } from '../../tests/course/node_modules/playwright/index.mjs';

const root = path.resolve(import.meta.dirname, '../..');
const dir = path.join(root, '7-bank-project/solution');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const server = http.createServer(async (req, res) => {
	const pathname = new URL(req.url, 'http://localhost').pathname;
	// like lite-server: extensionless paths fall back to index.html
	const file = path.join(dir, path.extname(pathname) ? pathname : 'index.html');
	try {
		const body = await fs.readFile(file);
		res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] }).end(body);
	} catch { res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 800 } });
const page = await context.newPage();
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(e.message));

// count calls to the app's own functions (global function declarations can be wrapped)
await page.addInitScript(() => {
	window.__calls = { getAccount: 0, updateRoute: 0, navigate: 0 };
	addEventListener('DOMContentLoaded', () => {
		for (const name of Object.keys(window.__calls)) {
			const original = window[name];
			window[name] = (...args) => { window.__calls[name]++; return original(...args); };
		}
	});
});
await page.goto(`${origin}/index.html`);
const baseline = { loginView: await page.evaluate(() => ({
	path: location.pathname, title: document.title,
	forms: document.querySelectorAll('#loginForm').length,
	titles: document.querySelectorAll('#loginTitle').length,
	headings: document.querySelectorAll('#loginHeading').length,
	appChildren: document.getElementById('app').children.length,
})) };

// 1. fresh storage: submit the register form once and count how many times the submit handler ran
await page.fill('#user', 'fresh'); await page.fill('#currency', 'INR');
await page.click('#registerForm button[type=submit]');
await page.waitForTimeout(500);
baseline.freshRegisterOneSubmit = { pageErrors: [...pageErrors], note: 'one error per submit handler that ran' };
pageErrors.length = 0;

// 2. seeded account: log in once and count the work done
await context.addInitScript(() => {
	if (!Array.isArray(JSON.parse(localStorage.getItem('accounts') || 'null'))) {
		localStorage.setItem('accounts', JSON.stringify([{ user: 'tester', description: '', balance: 0, currency: 'INR', transactions: [] }]));
	}
});
await page.goto(`${origin}/index.html`);
await page.evaluate(() => { window.__calls = { getAccount: 0, updateRoute: 0, navigate: 0 }; });
const historyBefore = await page.evaluate(() => history.length);
await page.fill('#username', 'tester');
await page.click('#loginForm button[type=submit]');
await page.waitForFunction(() => location.pathname === '/dashboard');
await page.waitForTimeout(400);
baseline.oneLoginSubmit = await page.evaluate((before) => ({
	callsDuringOneSubmit: { ...window.__calls },
	historyEntriesAdded: history.length - before,
}), historyBefore);
baseline.pageErrors = pageErrors;
baseline.node = process.version;
baseline.chromium = browser.version();
await browser.close(); server.close();
await fs.writeFile(path.join(import.meta.dirname, 'baseline.json'), JSON.stringify(baseline, null, 2) + '\n');
console.log(JSON.stringify(baseline, null, 2));
