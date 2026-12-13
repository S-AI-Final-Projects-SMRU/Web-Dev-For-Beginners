// R59-T010: catch a plausible UI regression in the extension popup (5-browser-extension/start/dist).
// The popup shows an 800 px wide header image. The rule `img { max-width: 100%; }` in styles.css
// shrinks it to fit the popup. This check proves the real popup fits, then builds a temporary
// copy without that rule and proves the same assertions fail because the image overflows.
// Run from the repository root: npm install && npx playwright install chromium && node tests/course/r59-t010.mjs
// R59_T010_FORCE_FAIL=1 expects the wrong heading, to prove a failed assertion exits non-zero.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import { createRequire } from 'node:module';
import os from 'node:os';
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
const dist = path.join(root, '5-browser-extension/start/dist');
const forceFail = process.env.R59_T010_FORCE_FAIL === '1';
const HEADING = forceFail ? 'Welcome (deliberately wrong)' : 'Welcome to Your Personal Carbon Trigger!';
const WIDTHS = [360, 800]; // a narrow popup, and the widest a browser allows for an extension popup
const RULE = 'img,\niframe {\n\tborder: none;\n\tmax-width: 100%;\n}';
const MUTATED_RULE = 'img,\niframe {\n\tborder: none;\n}';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json' };

// Serves one folder as a static site, like opening dist/ from a local web server.
async function serve(folder) {
	const server = http.createServer(async (req, res) => {
		try {
			const file = path.join(folder, new URL(req.url, 'http://localhost').pathname);
			const body = await fs.readFile(file);
			res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream' }).end(body);
		} catch {
			res.writeHead(404).end();
		}
	});
	await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
	const origin = `http://127.0.0.1:${server.address().port}`;
	assert.equal((await fetch(`${origin}/index.html`)).status, 200, `server for ${folder} is ready`);
	return { origin, close: () => { server.closeAllConnections(); server.close(); } };
}

const checks = [];
function check(name, input, expected, actual) {
	const entry = { name, input, expected, actual, passed: false };
	checks.push(entry);
	assert.deepStrictEqual(actual, expected, name);
	entry.passed = true;
}

const sha256 = async (file) => createHash('sha256').update(await fs.readFile(file)).digest('hex');

// Opens the popup page in a fresh context at one width and reports what is rendered.
async function popup(browser, origin, width) {
	const context = await browser.newContext({ viewport: { width, height: 600 } });
	const page = await context.newPage();
	const errors = [];
	page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(`console: ${message.text()}`);
	});
	try {
		await page.goto(`${origin}/index.html`);
		await page.waitForFunction(() => document.querySelector('img').complete);
		const facts = await page.evaluate(() => {
			const img = document.querySelector('img');
			const h1 = document.querySelector('h1');
			const i = img.getBoundingClientRect();
			const h = h1.getBoundingClientRect();
			return {
				title: document.title,
				image: {
					alt: img.alt,
					loaded: img.complete && img.naturalWidth === 800,
					maxWidth: getComputedStyle(img).maxWidth,
					fitsPopup: i.left >= 0 && i.right <= innerWidth,
				},
				heading: { text: h1.textContent.trim(), belowImage: h.top >= i.bottom, insidePopup: h.left >= 0 && h.right <= innerWidth },
				horizontalScroll: document.documentElement.scrollWidth > innerWidth,
				extensionApis: typeof window.chrome?.runtime, // the popup must not depend on them yet
			};
		});
		return { facts, errors };
	} finally {
		await context.close();
	}
}

const CORRECT = (width) => ({
	title: 'My Carbon Trigger',
	image: { alt: 'plants and people', loaded: true, maxWidth: '100%', fitsPopup: true },
	heading: { text: HEADING, belowImage: true, insidePopup: true },
	horizontalScroll: false,
	extensionApis: 'undefined',
	width,
});

let browser;
let failure = null;
let fixtureDir = null;
const servers = [];

try {
	// The real popup is what the extension's manifest opens.
	const manifest = JSON.parse(await fs.readFile(path.join(dist, 'manifest.json'), 'utf8'));
	check('the manifest opens dist/index.html as the popup', 'dist/manifest.json',
		{ manifestVersion: 3, popup: 'index.html', popupExists: true },
		{
			manifestVersion: manifest.manifest_version,
			popup: manifest.action?.default_popup,
			popupExists: await fs.access(path.join(dist, manifest.action?.default_popup ?? 'missing')).then(() => true, () => false),
		});
	browser = await chromium.launch();
	const real = await serve(dist);
	servers.push(real);

	for (const width of WIDTHS) {
		const { facts, errors } = await popup(browser, real.origin, width);
		check(`real popup at ${width}px: image fits, heading below it, no sideways scroll`, `dist/index.html, viewport ${width}x600`,
			CORRECT(width), { ...facts, width });
		check(`real popup at ${width}px: no page or console errors`, `dist/index.html, viewport ${width}x600`, [], errors);
	}

	const realCss = await fs.readFile(path.join(dist, 'styles.css'), 'utf8');
	const cssHashBefore = await sha256(path.join(dist, 'styles.css'));
	check('the real stylesheet has the image rule the popup relies on', 'dist/styles.css', true, realCss.includes(RULE));

	// Temporary fixture: a copy of dist/ with only `max-width: 100%` removed from the image rule.
	fixtureDir = await fs.mkdtemp(path.join(os.tmpdir(), 'r59-t010-'));
	await fs.cp(dist, fixtureDir, { recursive: true });
	await fs.writeFile(path.join(fixtureDir, 'styles.css'), realCss.replace(RULE, MUTATED_RULE));
	check('the fixture differs from the real popup only by that one rule', 'fixture styles.css',
		{ ruleRemoved: true, sameOtherwise: true },
		{
			ruleRemoved: !(await fs.readFile(path.join(fixtureDir, 'styles.css'), 'utf8')).includes('max-width: 100%'),
			sameOtherwise: (await fs.readFile(path.join(fixtureDir, 'styles.css'), 'utf8')) === realCss.replace(RULE, MUTATED_RULE),
		});

	const broken = await serve(fixtureDir);
	servers.push(broken);

	for (const width of WIDTHS) {
		const { facts, errors } = await popup(browser, broken.origin, width);
		const correct = CORRECT(width);
		// The same assertion that passes on the real popup must reject the fixture.
		const rejected = (() => {
			try {
				assert.deepStrictEqual({ ...facts, width }, correct);
				return false;
			} catch {
				return true;
			}
		})();
		check(`fixture at ${width}px: the popup assertion rejects it`, `fixture without max-width, viewport ${width}x600`, true, rejected);
		check(`fixture at ${width}px: rejected because the image overflows the popup`, `fixture without max-width, viewport ${width}x600`,
			{ ...correct, image: { ...correct.image, maxWidth: 'none', fitsPopup: false }, horizontalScroll: true, errors: [] },
			{ ...facts, width, errors });
	}

	check('the real stylesheet is unchanged after the run', 'sha256 of dist/styles.css', cssHashBefore, await sha256(path.join(dist, 'styles.css')));
} catch (error) {
	failure = error;
	process.exitCode = 1;
} finally {
	const summary = {
		status: failure ? 'FAIL' : 'PASS',
		page: '5-browser-extension/start/dist/index.html',
		fixture: 'temporary copy of dist/ with `max-width: 100%` removed from the img rule in styles.css',
		toolVersions: {
			node: process.version,
			playwright: require('playwright/package.json').version,
			chromium: browser?.version() ?? null,
			os: `${process.platform} ${process.arch}`,
		},
		checks,
		failure: failure?.message ?? null,
	};
	for (const server of servers) server.close();
	await browser?.close();
	if (fixtureDir) await fs.rm(fixtureDir, { recursive: true, force: true });
	if (!forceFail) {
		await fs.mkdir(path.join(root, 'work/R59-T010'), { recursive: true });
		await fs.writeFile(path.join(root, 'work/R59-T010/results.json'), JSON.stringify(summary, null, 2) + '\n');
	}
	console.log(`${summary.status}: ${checks.filter((c) => c.passed).length}/${checks.length} checks`);
	if (failure) console.error(failure.message);
}
