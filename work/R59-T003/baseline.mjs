// Records popup behavior with the header image present, then missing. Asserts nothing.
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';

const dist = path.resolve(import.meta.dirname, '../../5-browser-extension/start/dist');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
const server = http.createServer(async (req, res) => {
	try {
		const file = path.join(dist, new URL(req.url, 'http://x').pathname);
		const body = await fs.readFile(file);
		res.writeHead(200, { 'Content-Type': types[path.extname(file)] }).end(body);
	} catch {
		res.writeHead(404).end();
	}
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
	browser = await chromium.launch();
	const results = [];
	for (const [state, scheme] of [['present', 'light'], ['missing', 'light'], ['missing', 'dark']]) {
		const context = await browser.newContext({ viewport: { width: 360, height: 600 }, colorScheme: scheme });
		const page = await context.newPage();
		const pageErrors = [];
		const consoleErrors = [];
		page.on('pageerror', (e) => pageErrors.push(e.message));
		page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()));
		if (state === 'missing') await page.route('**/plants-people.png', (r) => r.fulfill({ status: 404 }));
		await page.goto(`http://127.0.0.1:${server.address().port}/index.html`, { waitUntil: 'load' });
		const img = await page.locator('img').evaluate((el) => ({
			alt: el.alt, complete: el.complete, naturalWidth: el.naturalWidth,
			width: el.getBoundingClientRect().width, height: el.getBoundingClientRect().height,
			color: getComputedStyle(el).color,
		}));
		await page.screenshot({ path: path.join(import.meta.dirname, `baseline-${state}-${scheme}.png`) });
		results.push({ state, scheme, img, headingVisible: await page.locator('h1').isVisible(), pageErrors, consoleErrors });
		await context.close();
	}
	await fs.writeFile(path.join(import.meta.dirname, 'baseline.json'), JSON.stringify(results, null, 2) + '\n');
	console.log(JSON.stringify(results));
} finally {
	await browser?.close();
	server.close();
}
