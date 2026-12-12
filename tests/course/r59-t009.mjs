// R59-T009: motion and focus preferences in the space game end condition (6-space-game/6-end-condition/solution).
// Runs at two widths with prefers-reduced-motion: reduce. It checks that the controls and the
// win, loss and restart messages stay usable and on screen, and that keyboard focus is visible.
// Run from the repository root: npm install && npx playwright install chromium && node tests/course/r59-t009.mjs
// R59_T009_FORCE_FAIL=1 expects the wrong loss message, to prove a failed assertion exits non-zero.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';

let chromium;
try {
	({ chromium } = await import('playwright'));
} catch {
	console.error('Playwright is missing. Run "npm install" and "npx playwright install chromium" in the repository root.');
	process.exit(1);
}

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, '../..');
const appDir = path.join(root, '6-space-game/6-end-condition/solution');
const forceFail = process.env.R59_T009_FORCE_FAIL === '1';
const LOSS = forceFail ? 'You lost (deliberately wrong)' : 'You died !!! Press [Enter] to start a new game Captain Pew Pew';
const WIN = 'Victory!!! Pew Pew... - Press [Enter] to start a new game Captain Pew Pew';
const WIDTHS = [
	{ name: 'desktop', width: 1280, height: 800 },
	{ name: 'narrow', width: 320, height: 640 }, // the WCAG reflow width
];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png' };

// Serves the solution folder like `npm start` (http-server) does, without downloading anything.
const server = http.createServer(async (req, res) => {
	const pathname = new URL(req.url, 'http://localhost').pathname;
	const file = path.join(appDir, pathname === '/' ? 'index.html' : pathname);
	try {
		const body = await fs.readFile(file);
		res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream' }).end(body);
	} catch {
		res.writeHead(404).end();
	}
});

// Every check is recorded. A failed check does not stop the run, so the evidence shows all
// results, but any failure makes the process exit with code 1.
const checks = [];
function check(name, input, expected, actual) {
	const entry = { name, input, expected, actual, passed: false };
	checks.push(entry);
	try {
		assert.deepStrictEqual(actual, expected, name);
		entry.passed = true;
	} catch (error) {
		entry.error = error.message;
	}
}

// Runs before the game: records the text drawn on the canvas in each frame.
function recordText() {
	const fillText = CanvasRenderingContext2D.prototype.fillText;
	window.__texts = [];
	CanvasRenderingContext2D.prototype.fillText = function (text, x, y, ...rest) {
		window.__texts.push({ text, x, y, font: this.font, fillStyle: this.fillStyle, textAlign: this.textAlign });
		return fillText.call(this, text, x, y, ...rest);
	};
}

const ready = (page) => page.waitForFunction(() => typeof hero !== 'undefined' && hero && window.__texts.length > 0);
const lastText = (page) => page.evaluate(() => window.__texts.at(-1));

// Where a drawn message ends up on screen, after the canvas is scaled by CSS.
const messageOnScreen = (page, text) => page.evaluate((message) => {
	const canvas = document.getElementById('canvas');
	const box = canvas.getBoundingClientRect();
	const context = canvas.getContext('2d');
	context.save();
	context.font = '30px Arial';
	const width = context.measureText(message).width;
	context.restore();
	const scale = box.width / canvas.width;
	const left = box.left + (canvas.width / 2 - width / 2) * scale;
	const right = box.left + (canvas.width / 2 + width / 2) * scale;
	return { insideCanvas: width <= canvas.width, insideViewport: left >= 0 && right <= innerWidth };
}, text);

// Reads one screen pixel (CSS px) from a real screenshot, decoded in the page.
async function screenPixel(page, x, y) {
	const png = await page.screenshot({ clip: { x: Math.round(x), y: Math.round(y), width: 1, height: 1 }, scale: 'css' });
	return page.evaluate(async (base64) => {
		const img = new Image();
		img.src = `data:image/png;base64,${base64}`;
		await img.decode();
		const c = document.createElement('canvas');
		c.width = 1;
		c.height = 1;
		const g = c.getContext('2d');
		g.drawImage(img, 0, 0);
		const [r, gr, b] = g.getImageData(0, 0, 1, 1).data;
		return `rgb(${r}, ${gr}, ${b})`;
	}, png.toString('base64'));
}

let browser;
let origin = '';
let fatal = null;

// A fresh context per scenario with reduced motion emulated. Page errors and console errors fail it.
async function scenario(label, size, run) {
	const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, reducedMotion: 'reduce' });
	await context.addInitScript(recordText);
	const page = await context.newPage();
	const errors = [];
	page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(`console: ${message.text()}`);
	});
	try {
		await page.goto(`${origin}/index.html`);
		await ready(page);
		await run(page);
	} catch (error) {
		check(`${size.name} ${label}: scenario finished`, 'whole scenario', 'finished', error.message.split('\n')[0]);
	} finally {
		check(`${size.name} ${label}: no page or console errors`, 'whole scenario', [], errors);
		await context.close();
	}
}

try {
	await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
	origin = `http://127.0.0.1:${server.address().port}`;
	assert.equal((await fetch(`${origin}/index.html`)).status, 200, 'local server is ready');
	await fs.mkdir(path.join(root, 'work/R59-T009'), { recursive: true });
	browser = await chromium.launch();

	for (const size of WIDTHS) {
		const at = `${size.name} (${size.width}px), reduced motion`;

		await scenario('controls and loss', size, async (page) => {
			check(`${size.name}: reduced motion is emulated`, at, true,
				await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches));
			const start = await page.evaluate(() => ({ x: hero.x, lasers: gameObjects.filter((g) => g.type === 'Laser').length }));
			await page.keyboard.press('ArrowLeft');
			await page.keyboard.press('Space');
			const after = await page.evaluate(() => ({ x: hero.x, lasers: gameObjects.filter((g) => g.type === 'Laser').length }));
			check(`${size.name}: ArrowLeft moves the ship 20 px and Space fires`, `${at}; ArrowLeft, Space`,
				{ moved: -20, lasers: start.lasers + 1 }, { moved: after.x - start.x, lasers: after.lasers });

			// Fly up into the enemies, one step per game frame, until all 3 lives are gone.
			for (let i = 0; i < 120 && (await page.evaluate(() => hero.life)) > 0; i++) {
				await page.keyboard.press('ArrowUp');
				await page.waitForTimeout(110);
			}
			await page.waitForFunction(() => window.__texts.at(-1)?.textAlign === 'center', null, { timeout: 3000 });
			const loss = await lastText(page);
			check(`${size.name}: losing shows the red loss message in the canvas centre`, `${at}; fly into enemies until life 0`,
				{ text: LOSS, fillStyle: '#ff0000', x: 512, y: 384, life: 0 },
				{ text: loss.text, fillStyle: loss.fillStyle, x: loss.x, y: loss.y, life: await page.evaluate(() => hero.life) });
			check(`${size.name}: the whole loss message is on screen`, at,
				{ insideCanvas: true, insideViewport: true }, await messageOnScreen(page, loss.text));

			await page.keyboard.press('Enter');
			await page.waitForTimeout(250);
			check(`${size.name}: Enter starts a new game`, `${at}; Enter after the loss`,
				{ points: 0, life: 3, enemies: 25, score: 'Points: 0' },
				await page.evaluate(() => ({
					points: hero.points, life: hero.life, enemies: gameObjects.filter((g) => g.type === 'Enemy').length,
					score: window.__texts.at(-1).text,
				})));
		});

		await scenario('win', size, async (page) => {
			// Set-up: keep only the enemy straight above the ship, then win with a real shot.
			await page.evaluate(() => {
				const laserLeft = hero.x + 45;
				gameObjects = gameObjects.filter((g) => g.type === 'Hero'
					|| (g.type === 'Enemy' && g.x <= laserLeft && g.x + g.width >= laserLeft + 9 && g.y === 200));
			});
			check(`${size.name}: set-up leaves one enemy`, 'win set-up', 1,
				await page.evaluate(() => gameObjects.filter((g) => g.type === 'Enemy').length));
			await page.keyboard.press('Space');
			await page.waitForFunction(() => window.__texts.at(-1)?.textAlign === 'center', null, { timeout: 5000 });
			const win = await lastText(page);
			check(`${size.name}: winning shows the green victory message in the canvas centre`, `${at}; shoot the last enemy`,
				{ text: WIN, fillStyle: '#008000', x: 512, y: 384 }, { text: win.text, fillStyle: win.fillStyle, x: win.x, y: win.y });
			check(`${size.name}: the whole victory message is on screen`, at,
				{ insideCanvas: true, insideViewport: true }, await messageOnScreen(page, win.text));
		});

		await scenario('layout and focus', size, async (page) => {
			const layout = await page.evaluate(() => {
				const canvas = document.getElementById('canvas');
				const box = canvas.getBoundingClientRect();
				return {
					drawingBuffer: `${canvas.width}x${canvas.height}`,
					fitsViewport: box.left >= 0 && box.right <= innerWidth,
					aspectRatio: Math.round((box.width / box.height) * 100) / 100,
					horizontalScroll: document.documentElement.scrollWidth > innerWidth,
				};
			});
			check(`${size.name}: the 1024x768 game fits the viewport at 4:3 with no sideways scrolling`, at,
				{ drawingBuffer: '1024x768', fitsViewport: true, aspectRatio: 1.33, horizontalScroll: false }, layout);

			const box = await page.locator('#canvas').boundingBox();
			const edge = { x: box.x - 6, y: box.y + box.height / 2 }; // inside a 4 px outline drawn 4 px outside the canvas
			const before = await screenPixel(page, edge.x, edge.y);
			await page.keyboard.press('Tab');
			const focus = await page.evaluate(() => {
				const el = document.activeElement;
				const style = getComputedStyle(el);
				return {
					focused: el.id || el.tagName,
					focusVisible: el.matches(':focus-visible'),
					outlineStyle: style.outlineStyle,
					outlineWidth: style.outlineWidth,
					name: el.getAttribute('aria-label') ? 'labelled' : 'no label',
				};
			});
			const afterPixel = await screenPixel(page, edge.x, edge.y);
			check(`${size.name}: Tab focuses the game and shows a visible outline`, `${at}; press Tab`,
				{ focused: 'canvas', focusVisible: true, outlineStyle: 'solid', outlineWidth: '4px', name: 'labelled', pixelBefore: 'rgb(255, 255, 255)', pixelAfter: 'rgb(0, 95, 204)' },
				{ ...focus, pixelBefore: before, pixelAfter: afterPixel });

			const x0 = await page.evaluate(() => hero.x);
			await page.keyboard.press('ArrowRight');
			check(`${size.name}: keys still control the ship while the game has focus`, `${at}; ArrowRight after Tab`,
				{ moved: 20, stillFocused: 'canvas' },
				{ moved: (await page.evaluate(() => hero.x)) - x0, stillFocused: await page.evaluate(() => document.activeElement.id || document.activeElement.tagName) });
			// Review aid only: the focused page at this width.
			if (!forceFail) await page.screenshot({ path: path.join(root, 'work/R59-T009', `focus-${size.name}.png`) });
		});
	}
} catch (error) {
	fatal = error;
} finally {
	const failed = checks.filter((c) => !c.passed);
	const status = fatal || failed.length ? 'FAIL' : 'PASS';
	const summary = {
		status,
		page: '6-space-game/6-end-condition/solution/index.html',
		widths: WIDTHS,
		reducedMotion: 'reduce',
		toolVersions: {
			node: process.version,
			playwright: require('playwright/package.json').version,
			chromium: browser?.version() ?? null,
			os: `${process.platform} ${process.arch}`,
		},
		checks,
		failure: fatal?.message ?? null,
	};
	await browser?.close();
	server.closeAllConnections();
	server.close();
	if (!forceFail) await fs.writeFile(path.join(root, 'work/R59-T009/results.json'), JSON.stringify(summary, null, 2) + '\n');
	console.log(`${status}: ${checks.length - failed.length}/${checks.length} checks`);
	for (const c of failed) console.error(`- ${c.name}\n${c.error.split('\n').slice(1).join('\n')}`);
	if (fatal) console.error(fatal.message);
	if (status === 'FAIL') process.exitCode = 1;
}
