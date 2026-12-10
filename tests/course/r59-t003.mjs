// R59-T003: popup initialization and the header image fallback.
// Run: node tests/course/r59-t003.mjs
// R59_T003_FORCE_FAIL=1 expects the wrong alt text, to prove a failed assertion exits non-zero.
// R59_T003_LOW_CONTRAST=1 gives the alt text the page's faint grey (--c2), to prove the contrast check fails.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';

// Playwright comes from the root package.json. Print the setup steps instead of a bare import error.
let chromium;
try {
	({ chromium } = await import('playwright'));
} catch {
	console.error('Playwright is not installed. From the repository root, run:\n  npm ci\n  npx playwright install chromium');
	process.exit(1);
}

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, '../..');
const dist = path.join(root, '5-browser-extension/start/dist');
const forceFail = process.env.R59_T003_FORCE_FAIL === '1';
const lowContrast = process.env.R59_T003_LOW_CONTRAST === '1';
const MIN_CONTRAST = 4.5; // WCAG 2.2 AA minimum for normal-size text
const ALT = forceFail ? 'deliberately wrong text' : 'plants and people';
const IMAGE = '**/images/plants-people.png'; // failed-asset fixture target
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };

const server = http.createServer(async (req, res) => {
	try {
		const file = path.join(dist, new URL(req.url, 'http://localhost').pathname);
		const body = await fs.readFile(file);
		res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] }).end(body);
	} catch {
		res.writeHead(404).end();
	}
});

const checks = [];
function check(name, input, expected, actual, measured) {
	const entry = { name, input, expected, actual, ...(measured && { measured }), passed: false };
	checks.push(entry);
	assert.deepStrictEqual(actual, expected, name);
	entry.passed = true;
}

const readState = (page) =>
	page.locator('img').evaluate((img) => {
		const box = img.getBoundingClientRect();
		const heading = document.querySelector('h1').getBoundingClientRect();
		return {
			loaded: img.complete && img.naturalWidth > 0,
			hasSize: box.width > 0 && box.height >= 16,
			insidePopup: box.left >= 0 && box.right <= innerWidth,
			aboveHeading: box.bottom <= heading.top,
		};
	});

// WCAG contrast ratio between the alt text colour and the first opaque background behind the image.
const altTextContrast = (page) =>
	page.locator('img').evaluate((img) => {
		const rgb = (value) => value.match(/[\d.]+/g).map(Number);
		let element = img;
		let background = rgb(getComputedStyle(element).backgroundColor);
		while ((background[3] ?? 1) === 0 && element.parentElement) {
			element = element.parentElement;
			background = rgb(getComputedStyle(element).backgroundColor);
		}
		const luminance = ([r, g, b]) => {
			const linear = (c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
			return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
		};
		const [light, dark] = [luminance(rgb(getComputedStyle(img).color)), luminance(background)].sort((a, b) => b - a);
		return {
			text: getComputedStyle(img).color,
			background: getComputedStyle(element).backgroundColor,
			ratio: Math.round(((light + 0.05) / (dark + 0.05)) * 100) / 100,
		};
	});

let browser;
let failure;
try {
	await new Promise((resolve, reject) => {
		server.once('error', reject);
		server.listen(0, '127.0.0.1', resolve);
	});
	const origin = `http://127.0.0.1:${server.address().port}`;
	const url = `${origin}/index.html`;
	assert.ok((await fetch(url)).ok, 'local server is not ready');
	browser = await chromium.launch();

	for (const colorScheme of ['light', 'dark']) {
		const context = await browser.newContext({ viewport: { width: 360, height: 600 }, colorScheme });
		const page = await context.newPage();
		const pageErrors = [];
		const consoleErrors = [];
		const externalRequests = [];
		page.on('pageerror', (error) => pageErrors.push(error.message));
		page.on('console', (message) => {
			if (message.type() === 'error') consoleErrors.push(new URL(message.location().url || url).pathname);
		});
		page.on('request', (request) => {
			if (!request.url().startsWith(origin)) externalRequests.push(request.url());
		});
		const named = () => page.getByRole('img', { name: ALT, exact: true }).count();
		const rendered = { hasSize: true, insidePopup: true, aboveHeading: true };

		await page.route(IMAGE, (route) => route.fulfill({ status: 404, body: '' }));
		await page.goto(url, { waitUntil: 'load' });
		if (lowContrast) await page.addStyleTag({ content: 'img { color: var(--c2); }' });
		check(`${colorScheme}: popup initializes without extension APIs`, 'plain web page, no chrome.runtime',
			{ extensionRuntime: false, heading: 'Welcome to Your Personal Carbon Trigger!' },
			{
				extensionRuntime: await page.evaluate(() => Boolean(globalThis.chrome?.runtime?.id)),
				heading: await page.locator('h1').innerText(),
			});
		check(`${colorScheme}: missing image keeps readable alt text`, 'header image answers 404',
			{ loaded: false, ...rendered, namedImages: 1 },
			{ ...(await readState(page)), namedImages: await named() });
		const contrast = await altTextContrast(page);
		check(`${colorScheme}: alt text contrast is at least ${MIN_CONTRAST}:1`, 'header image answers 404',
			{ meetsMinimum: true }, { meetsMinimum: contrast.ratio >= MIN_CONTRAST }, contrast);
		check(`${colorScheme}: only the fixture's 404 is logged`, 'header image answers 404',
			['/images/plants-people.png'], [...consoleErrors]);

		consoleErrors.length = 0;
		await page.unroute(IMAGE);
		await page.reload({ waitUntil: 'load' });
		check(`${colorScheme}: restored image recovers`, 'fixture removed, page reloaded',
			{ loaded: true, ...rendered, namedImages: 1 },
			{ ...(await readState(page)), namedImages: await named() });
		check(`${colorScheme}: no errors or external requests`, 'whole run',
			{ pageErrors: [], consoleErrors: [], externalRequests: [] },
			{ pageErrors, consoleErrors, externalRequests });
		await context.close();
	}
} catch (error) {
	failure = error;
	process.exitCode = 1;
} finally {
	const summary = {
		status: failure ? 'FAIL' : 'PASS',
		page: '5-browser-extension/start/dist/index.html',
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
	if (!forceFail && !lowContrast) {
		await fs.mkdir(path.join(root, 'work/R59-T003'), { recursive: true });
		await fs.writeFile(path.join(root, 'work/R59-T003/results.json'), JSON.stringify(summary, null, 2) + '\n');
	}
	console.log(`${summary.status}: ${checks.filter((c) => c.passed).length}/${checks.length} checks`);
	if (failure) console.error(failure.message);
}
