// Review aid only (not a check): the loss message at 320 px wide, with reduced motion.
// Run from the repository root: node work/R59-T009/screenshot-loss.mjs <name>
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';

const root = path.resolve(import.meta.dirname, '../..');
const appDir = path.join(root, '6-space-game/6-end-condition/solution');
const server = http.createServer(async (req, res) => {
	try { res.end(await fs.readFile(path.join(appDir, new URL(req.url, 'http://localhost').pathname))); } catch { res.writeHead(404).end(); }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch();
try {
	const page = await browser.newPage({ viewport: { width: 320, height: 640 }, reducedMotion: 'reduce' });
	await page.goto(`http://127.0.0.1:${server.address().port}/index.html`);
	await page.waitForFunction(() => typeof hero !== 'undefined' && hero);
	for (let i = 0; i < 120 && (await page.evaluate(() => hero.life)) > 0; i++) {
		await page.keyboard.press('ArrowUp');
		await page.waitForTimeout(110);
	}
	await page.waitForTimeout(500);
	await page.screenshot({ path: path.join(import.meta.dirname, `loss-320px-${process.argv[2] ?? 'run'}.png`) });
} finally {
	await browser.close();
	server.close();
}
