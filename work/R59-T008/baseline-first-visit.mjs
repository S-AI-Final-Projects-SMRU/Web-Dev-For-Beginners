// Baseline aid: what happens when a brand-new browser registers. Run from the repository root:
// node work/R59-T008/baseline-first-visit.mjs
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';

const root = path.resolve(import.meta.dirname, '../..');
const appDir = path.join(root, '7-bank-project/solution');
const server = http.createServer(async (req, res) => {
	const pathname = new URL(req.url, 'http://localhost').pathname;
	try { res.end(await fs.readFile(path.join(appDir, path.extname(pathname) ? pathname : 'index.html'))); } catch { res.writeHead(404).end(); }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch();
try {
	const page = await browser.newPage();
	const pageErrors = [];
	page.on('pageerror', (error) => pageErrors.push(error.message));
	await page.goto(`http://127.0.0.1:${server.address().port}/index.html`);
	await page.waitForSelector('#registerForm');
	const accountsAfterLoad = await page.evaluate(() => localStorage.getItem('accounts'));
	await page.fill('#user', 'alex');
	await page.fill('#currency', 'INR');
	await page.fill('#description', 'Savings <img src=x onerror="window.__xss=1">');
	await page.click('#registerForm button[type="submit"]');
	await page.waitForTimeout(800);
	const result = {
		input: 'fresh browser; register alex / INR / description with an <img onerror> string',
		accountsAfterLoad,
		pathAfterRegister: await page.evaluate(() => location.pathname),
		accountsAfterRegister: await page.evaluate(() => localStorage.getItem('accounts')),
		pageErrors,
	};
	console.log(JSON.stringify(result, null, 2));
	await fs.writeFile(path.join(import.meta.dirname, `first-visit-${process.argv[2] ?? 'run'}.json`), JSON.stringify(result, null, 2) + '\n');
} finally {
	await browser.close();
	server.close();
}
