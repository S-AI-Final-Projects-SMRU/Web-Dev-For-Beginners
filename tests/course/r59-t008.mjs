// R59-T008: saved account text stays text in the bank app (7-bank-project/solution).
// Lesson 7-4 (state management) saves the account in localStorage, restores it on reload
// and clears it on logout. This check sends an HTML string through each of those paths.
// Run from the repository root: npm install && npx playwright install chromium && node tests/course/r59-t008.mjs
// R59_T008_FORCE_FAIL=1 expects the wrong description, to prove a failed assertion exits non-zero.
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
const appDir = path.join(root, '7-bank-project/solution');
const forceFail = process.env.R59_T008_FORCE_FAIL === '1';
const MISSING_CSS = '/assets/fontawesome/css/all.min.css'; // listed in index.html but not in the repository
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };

// If this string were parsed as HTML, it would add an <img> whose onerror handler sets window.__xss.
const PAYLOAD = '<img src=x onerror="window.__xss=1">';
const DESCRIPTION = `Savings ${PAYLOAD}`;
const OBJECT = `Rent ${PAYLOAD}`.slice(0, 50); // the object field has maxlength 50
const EXPECTED_DESCRIPTION = forceFail ? 'Savings (deliberately wrong)' : DESCRIPTION;

// Like `npx lite-server .` from the app README: files are served, extensionless paths fall back to index.html.
const server = http.createServer(async (req, res) => {
	const pathname = new URL(req.url, 'http://localhost').pathname;
	const file = path.join(appDir, path.extname(pathname) ? pathname : 'index.html');
	try {
		const body = await fs.readFile(file);
		res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] }).end(body);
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

// Runs before the app: records every <img> added to the page after load, and every handler run.
function watchInjection() {
	window.__injected = [];
	new MutationObserver((records) => {
		for (const record of records) {
			for (const node of record.addedNodes) {
				if (node.nodeType !== 1) continue;
				for (const img of [node, ...node.querySelectorAll('*')].filter((el) => el.tagName === 'IMG')) {
					if (img.getAttribute('src') !== 'logo.svg') window.__injected.push(img.outerHTML);
				}
			}
		}
	}).observe(document, { childList: true, subtree: true });
}

// Seeds localStorage once per context, so a reload restores the same saved account.
function seed(account) {
	if (localStorage.getItem('accounts') === null) {
		localStorage.setItem('accounts', JSON.stringify([account]));
		localStorage.setItem('savedAccount', JSON.stringify(account));
	}
}

// Safety and layout facts about one element that shows saved text.
const shown = (page, selector) => page.evaluate((sel) => {
	const el = document.querySelector(sel);
	const box = el.getBoundingClientRect();
	return {
		text: el.textContent.trim(),
		childElements: el.children.length,
		visible: box.width > 0 && box.height > 0 && getComputedStyle(el).visibility !== 'hidden',
	};
}, selector);
const safety = (page) => page.evaluate(() => ({
	injectedImages: window.__injected,
	imgWithSrcX: document.querySelectorAll('img[src="x"]').length,
	handlerRan: window.__xss === 1,
}));
const SAFE = { injectedImages: [], imgWithSrcX: 0, handlerRan: false };
const settle = (page) => page.waitForTimeout(400); // longer than the app's 60-80 ms simulated latency
const arrive = (page, pathname) => page.waitForFunction((p) => location.pathname === p, pathname);
const saved = (page) => page.evaluate(() => localStorage.getItem('savedAccount'));

let browser;
let failure = null;
let origin = '';

// Each scenario gets a fresh browser context. Any page error, or any console error other
// than the known missing font stylesheet, fails it.
async function scenario(label, seedAccount, run) {
	const context = await browser.newContext();
	await context.addInitScript(watchInjection);
	if (seedAccount) await context.addInitScript(seed, seedAccount);
	const page = await context.newPage();
	const errors = [];
	page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
	page.on('console', (message) => {
		if (message.type() !== 'error') return;
		const where = new URL(message.location().url || origin).pathname;
		if (where !== MISSING_CSS) errors.push(`console: ${message.text()} (${where})`);
	});
	try {
		await run(page);
		check(`${label}: no unexpected page or console errors`, 'whole scenario', [], errors);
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

	const account = {
		user: 'sam', description: DESCRIPTION, balance: 100, currency: 'INR',
		transactions: [{ id: 'tx-1', date: '2026-01-15', object: OBJECT, amount: -40 }],
	};

	await scenario('restore', account, async (page) => {
		for (const load of ['first load', 'reload']) {
			if (load === 'first load') await page.goto(`${origin}/index.html`);
			else await page.reload();
			await arrive(page, '/dashboard');
			await page.waitForSelector('#transactions tr');
			await settle(page);
			const description = await shown(page, '#transactions-description');
			const object = await shown(page, '#transactions tr td:nth-child(2)');
			check(`restored text is shown as text (${load})`, 'savedAccount in localStorage holding the HTML string',
				{ path: '/dashboard', description: { text: DESCRIPTION, childElements: 0, visible: true }, object: { text: OBJECT, childElements: 0, visible: true } },
				{ path: new URL(page.url()).pathname, description, object });
			check(`restored text creates no element and runs no handler (${load})`, load, SAFE, await safety(page));
		}
	});

	await scenario('transaction', { ...account, transactions: [] }, async (page) => {
		await page.goto(`${origin}/index.html`);
		await arrive(page, '/dashboard');
		await settle(page);
		await page.click('button[onclick="addTransaction()"]');
		await page.fill('#object', OBJECT);
		await page.fill('#amount', '25');
		await page.click('#transactionForm button[type="submit"]');
		await page.waitForSelector('#transactions tr');
		await settle(page);
		check('a typed transaction name is shown as text', `add transaction with object ${JSON.stringify(OBJECT)}`,
			{ rows: 1, object: { text: OBJECT, childElements: 0, visible: true } },
			{ rows: await page.locator('#transactions tr').count(), object: await shown(page, '#transactions tr td:nth-child(2)') });
		check('the typed transaction name creates no element and runs no handler', 'after the transaction', SAFE, await safety(page));
		check('the saved transaction keeps the same text', 'localStorage savedAccount',
			[OBJECT], JSON.parse(await saved(page)).transactions.map((tx) => tx.object));
	});

	await scenario('logout', account, async (page) => {
		await page.goto(`${origin}/index.html`);
		await arrive(page, '/dashboard');
		await settle(page);
		await page.click('button[onclick="logout()"]');
		await arrive(page, '/login');
		const afterLogout = { path: new URL(page.url()).pathname, savedAccount: await saved(page) };
		await page.reload();
		await page.waitForSelector('#loginTitle');
		await settle(page);
		check('logout clears the saved session and a reload stays on login', 'click Logout, then reload',
			{ afterLogout: { path: '/login', savedAccount: 'null' }, afterReload: { path: '/login', title: 'Login', loginHeading: 1, payloadOnPage: false } },
			{
				afterLogout,
				afterReload: {
					path: new URL(page.url()).pathname,
					title: await page.title(),
					loginHeading: await page.locator('#app #loginHeading').count(),
					payloadOnPage: (await page.locator('#app').textContent()).includes(PAYLOAD),
				},
			});
		check('the login page has no injected element and ran no handler', 'after logout and reload', SAFE, await safety(page));
	});
	await scenario('first visit register', null, async (page) => {
		// A brand-new browser: nothing is saved in localStorage yet.
		await page.goto(`${origin}/index.html`);
		await page.waitForSelector('#registerForm');
		check('a first visit stores an empty account list', 'fresh browser, page load',
			{ accounts: '[]', savedAccount: null }, await page.evaluate(() => ({ accounts: localStorage.getItem('accounts'), savedAccount: localStorage.getItem('savedAccount') })));
		await page.fill('#user', 'alex');
		await page.fill('#currency', 'INR');
		await page.fill('#description', DESCRIPTION);
		await page.click('#registerForm button[type="submit"]');
		await arrive(page, '/dashboard');
		await settle(page);
		check('a typed description is shown as text on the dashboard', `register with description ${JSON.stringify(DESCRIPTION)}`,
			{ text: EXPECTED_DESCRIPTION, childElements: 0, visible: true }, await shown(page, '#transactions-description'));
		check('the typed description creates no element and runs no handler', 'after register', SAFE, await safety(page));
		check('the saved account keeps the same text', 'localStorage savedAccount',
			DESCRIPTION, JSON.parse(await saved(page)).description);
	});
} catch (error) {
	failure = error;
	process.exitCode = 1;
} finally {
	const summary = {
		status: failure ? 'FAIL' : 'PASS',
		page: '7-bank-project/solution/index.html',
		payload: PAYLOAD,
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
		await fs.mkdir(path.join(root, 'work/R59-T008'), { recursive: true });
		await fs.writeFile(path.join(root, 'work/R59-T008/results.json'), JSON.stringify(summary, null, 2) + '\n');
	}
	console.log(`${summary.status}: ${checks.filter((c) => c.passed).length}/${checks.length} checks`);
	if (failure) console.error(failure.message);
}
