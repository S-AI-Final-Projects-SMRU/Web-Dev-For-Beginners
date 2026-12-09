// R59-T007: score and lives in the space game (6-space-game/5-keeping-score/solution).
// Run from the repository root: npm install && npx playwright install chromium && node tests/course/r59-t007.mjs
// R59_T007_FORCE_FAIL=1 expects the wrong score, to prove a failed assertion exits non-zero.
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
const appDir = path.join(root, '6-space-game/5-keeping-score/solution');
const forceFail = process.env.R59_T007_FORCE_FAIL === '1';
const POINTS_PER_HIT = forceFail ? 999 : 100;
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

const checks = [];
function check(name, input, expected, actual) {
	const entry = { name, input, expected, actual, passed: false };
	checks.push(entry);
	assert.deepStrictEqual(actual, expected, name);
	entry.passed = true;
}

// Runs before the game: records what each frame draws on the canvas (text and life icons).
function recordFrames() {
	const proto = CanvasRenderingContext2D.prototype;
	let current = { texts: [], lifeIcons: [] };
	window.__lastFrame = current;
	const clearRect = proto.clearRect;
	proto.clearRect = function (...args) {
		window.__lastFrame = current; // the frame that just finished
		current = { texts: [], lifeIcons: [] };
		return clearRect.apply(this, args);
	};
	const fillText = proto.fillText;
	proto.fillText = function (text, x, y, ...rest) {
		current.texts.push({ text, x, y, font: this.font, fillStyle: this.fillStyle });
		return fillText.call(this, text, x, y, ...rest);
	};
	const drawImage = proto.drawImage;
	proto.drawImage = function (img, ...args) {
		if (img?.src?.endsWith('/assets/life.png')) current.lifeIcons.push({ x: args[0], y: args[1] });
		return drawImage.call(this, img, ...args);
	};
}

// Score, lives and enemies from the game's own variables, plus what the last frame drew.
const state = (page) => page.evaluate(() => ({
	points: hero.points,
	life: hero.life,
	heroX: hero.x,
	enemies: gameObjects.filter((go) => go.type === 'Enemy').length,
	lasers: gameObjects.filter((go) => go.type === 'Laser').length,
}));
const hud = (page) => page.evaluate(() => ({
	texts: window.__lastFrame.texts.map((t) => t.text),
	lifeIcons: window.__lastFrame.lifeIcons.length,
}));
const nextFrames = (page) => page.waitForTimeout(250); // the game loop draws every 100 ms
const press = async (page, key, times) => {
	for (let i = 0; i < times; i++) await page.keyboard.press(key);
};
// Waits until every laser is gone, so a shot has finished hitting (or missing).
const shotFinished = (page) => page.waitForFunction(() => !gameObjects.some((go) => go.type === 'Laser'), null, { timeout: 10000 });

let browser;
let failure = null;
let origin = '';

// Each scenario gets a fresh browser context and fails on any page error or console error.
async function scenario(label, run) {
	const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
	await context.addInitScript(recordFrames);
	const page = await context.newPage();
	const pageErrors = [];
	page.on('pageerror', (error) => pageErrors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') pageErrors.push(message.text());
	});
	try {
		await page.goto(`${origin}/index.html`);
		await page.waitForFunction(() => typeof hero !== 'undefined' && window.__lastFrame.texts.length > 0);
		await run(page);
		check(`${label}: no page or console errors`, 'whole scenario', [], pageErrors);
	} finally {
		await context.close();
	}
}

try {
	await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
	origin = `http://127.0.0.1:${server.address().port}`;
	const ready = await fetch(`${origin}/index.html`);
	assert.equal(ready.status, 200, 'local server is ready');
	browser = await chromium.launch();

	await scenario('start', async (page) => {
		const canvas = await page.evaluate(() => {
			const el = document.getElementById('canvas');
			const box = el.getBoundingClientRect();
			// Red text pixels in the bottom-left corner, where the score is drawn.
			const pixels = el.getContext('2d').getImageData(0, el.height - 50, 220, 50).data;
			let red = 0;
			for (let i = 0; i < pixels.length; i += 4) if (pixels[i] > 200 && pixels[i + 1] < 60 && pixels[i + 2] < 60) red++;
			return { width: el.width, height: el.height, cssWidth: box.width, cssHeight: box.height, redScorePixels: red > 0 };
		});
		check('the canvas is 1024 x 768 and shows red score text bottom left', 'page load',
			{ width: 1024, height: 768, cssWidth: 1024, cssHeight: 768, redScorePixels: true }, canvas);
		const frame = await page.evaluate(() => window.__lastFrame.texts[0]);
		check('the score is drawn as "Points: 0" in 30px Arial at the bottom left', 'page load',
			{ text: 'Points: 0', x: 10, y: 748, font: '30px Arial', fillStyle: '#ff0000' }, frame);
		const s = await state(page);
		check('the game starts with 0 points, 3 lives, 3 life icons and 25 enemies', 'page load',
			{ points: 0, life: 3, lifeIcons: 3, enemies: 25 },
			{ points: s.points, life: s.life, lifeIcons: (await hud(page)).lifeIcons, enemies: s.enemies });
	});

	await scenario('one hit', async (page) => {
		await page.keyboard.press('Space');
		await shotFinished(page);
		await nextFrames(page);
		const s = await state(page);
		const h = await hud(page);
		check('a laser that hits one enemy adds 100 points and removes that enemy', 'Space from the start position',
			{ points: POINTS_PER_HIT, enemies: 24, life: 3, score: `Points: ${POINTS_PER_HIT}`, lifeIcons: 3 },
			{ points: s.points, enemies: s.enemies, life: s.life, score: h.texts[0], lifeIcons: h.lifeIcons });
	});

	await scenario('crash', async (page) => {
		// At hero.x 702 the ship (99 px wide) overlaps only the right-hand column of enemies.
		await press(page, 'ArrowRight', 47);
		// One step per game frame (100 ms). Faster presses can jump the ship past one enemy
		// into the next between two collision checks, which no real player can do.
		for (let i = 0; i < 80 && (await state(page)).life === 3; i++) {
			await page.keyboard.press('ArrowUp');
			await page.waitForTimeout(110);
		}
		await nextFrames(page);
		const s = await state(page);
		const h = await hud(page);
		check('flying into one enemy loses 1 life, removes that enemy and draws 2 life icons', 'ArrowRight x47, then ArrowUp until a crash',
			{ heroX: 702, life: 2, enemies: 24, points: 0, lifeIcons: 2, score: 'Points: 0' },
			{ heroX: s.heroX, life: s.life, enemies: s.enemies, points: s.points, lifeIcons: h.lifeIcons, score: h.texts[0] });
	});
	await scenario('shot between two enemies', async (page) => {
		// The laser starts at hero.x + 45 and is 9 px wide. At hero.x 317 it covers x 362-371,
		// across the edge at x 365 where two enemies in the bottom row touch.
		await press(page, 'ArrowLeft', 30);
		const before = await state(page);
		await page.keyboard.press('Space');
		await shotFinished(page);
		await nextFrames(page);
		const s = await state(page);
		check('one laser on the edge between two enemies scores once', 'ArrowLeft x30 (hero.x 467 to 317), then Space',
			{ heroX: 317, points: POINTS_PER_HIT, enemies: 24, score: `Points: ${POINTS_PER_HIT}` },
			{ heroX: before.heroX, points: s.points, enemies: s.enemies, score: (await hud(page)).texts[0] });
	});
} catch (error) {
	failure = error;
	process.exitCode = 1;
} finally {
	const summary = {
		status: failure ? 'FAIL' : 'PASS',
		page: '6-space-game/5-keeping-score/solution/index.html',
		toolVersions: {
			node: process.version,
			playwright: require('playwright/package.json').version,
			chromium: browser?.version() ?? null,
			os: `${process.platform} ${process.arch}`,
		},
		checks,
		failure: failure?.message ?? null,
	};
	await browser?.close();
	server.closeAllConnections();
	server.close();
	if (!forceFail) {
		await fs.mkdir(path.join(root, 'work/R59-T007'), { recursive: true });
		await fs.writeFile(path.join(root, 'work/R59-T007/results.json'), JSON.stringify(summary, null, 2) + '\n');
	}
	console.log(`${summary.status}: ${checks.filter((c) => c.passed).length}/${checks.length} checks`);
	if (failure) console.error(failure.message);
}
