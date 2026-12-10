// Review aid only (not a check): screenshots of the canvas at the start and after one hit.
// Run from the repository root: node work/R59-T007/screenshot.mjs
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';

const root = path.resolve(import.meta.dirname, '../..');
const appDir = path.join(root, '6-space-game/5-keeping-score/solution');
const server = http.createServer(async (req, res) => {
	const file = path.join(appDir, new URL(req.url, 'http://localhost').pathname);
	try { res.end(await fs.readFile(file)); } catch { res.writeHead(404).end(); }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch();
try {
	const page = await browser.newPage({ viewport: { width: 1024, height: 768 } });
	await page.goto(`http://127.0.0.1:${server.address().port}/index.html`);
	await page.waitForFunction(() => typeof hero !== 'undefined');
	await page.waitForTimeout(300);
	await page.locator('#canvas').screenshot({ path: path.join(import.meta.dirname, 'start.png') });
	await page.keyboard.press('Space');
	await page.waitForFunction(() => hero.points === 100 && !gameObjects.some((go) => go.type === 'Laser'));
	await page.waitForTimeout(300);
	await page.locator('#canvas').screenshot({ path: path.join(import.meta.dirname, 'after-one-hit.png') });
} finally {
	await browser.close();
	server.close();
}
