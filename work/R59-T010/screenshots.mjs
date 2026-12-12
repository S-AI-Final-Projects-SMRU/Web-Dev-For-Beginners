// Review aid only (not a check): the popup at 360 px, real and with the image rule removed.
// Run from the repository root: node work/R59-T010/screenshots.mjs
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';

const root = path.resolve(import.meta.dirname, '../..');
const dist = path.join(root, '5-browser-extension/start/dist');
const fixture = await fs.mkdtemp(path.join(os.tmpdir(), 'r59-t010-shot-'));
await fs.cp(dist, fixture, { recursive: true });
const css = await fs.readFile(path.join(dist, 'styles.css'), 'utf8');
await fs.writeFile(path.join(fixture, 'styles.css'), css.replace('\tborder: none;\n\tmax-width: 100%;', '\tborder: none;'));
const browser = await chromium.launch();
try {
	for (const [name, folder] of [['real', dist], ['fixture-no-max-width', fixture]]) {
		const server = http.createServer(async (req, res) => {
			try { res.end(await fs.readFile(path.join(folder, new URL(req.url, 'http://localhost').pathname))); } catch { res.writeHead(404).end(); }
		});
		await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
		const page = await browser.newPage({ viewport: { width: 360, height: 600 } });
		await page.goto(`http://127.0.0.1:${server.address().port}/index.html`);
		await page.waitForFunction(() => document.querySelector('img').complete);
		await page.screenshot({ path: path.join(import.meta.dirname, `popup-360px-${name}.png`) });
		await page.close();
		server.close();
	}
} finally {
	await browser.close();
	await fs.rm(fixture, { recursive: true, force: true });
}
