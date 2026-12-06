// R59-T004: repeated initialization of the bank app's routing (7-bank-project/solution).
// Run: node tests/course/r59-t004.mjs
// R59_T004_FORCE_FAIL=1 expects the wrong page title, to prove a failed assertion exits non-zero.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { chromium } from 'playwright';

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, '../..');
const appDir = path.join(root, '7-bank-project/solution');
const forceFail = process.env.R59_T004_FORCE_FAIL === '1';
const LOGIN_TITLE = forceFail ? 'Sign in (deliberately wrong)' : 'Login';
const MISSING_CSS = '/assets/fontawesome/css/all.min.css'; // listed in index.html but not in the repository
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };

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

// Instrumentation that runs before the app: counts distinct listeners and tracks pending timers.
function instrument() {
	const registry = new WeakMap();
	const add = EventTarget.prototype.addEventListener;
	EventTarget.prototype.addEventListener = function (type, fn, options) {
		if (!registry.has(this)) registry.set(this, new Map());
		if (!registry.get(this).has(type)) registry.get(this).set(type, new Set());
		registry.get(this).get(type).add(fn);
		return add.call(this, type, fn, options);
	};
	window.__listeners = (target, type) => registry.get(target)?.get(type)?.size ?? 0;
	const pending = new Set();
	const setT = window.setTimeout;
	const clearT = window.clearTimeout;
	window.setTimeout = (fn, ms, ...args) => {
		const id = setT(() => { pending.delete(id); fn(...args); }, ms);
		pending.add(id);
		return id;
	};
	window.clearTimeout = (id) => { pending.delete(id); clearT(id); };
	window.__pendingTimers = () => pending.size;
	let intervals = 0;
	const setI = window.setInterval;
	window.setInterval = (...args) => { intervals++; return setI(...args); };
	window.__intervals = () => intervals;
}

// Seeds localStorage once per test context.
function seed({ saved }) {
	const accounts = [{ user: 'tester', description: 'check', balance: 10, currency: 'INR', transactions: [] }];
	if (!Array.isArray(JSON.parse(localStorage.getItem('accounts') || 'null'))) {
		localStorage.setItem('accounts', JSON.stringify(accounts));
		if (saved) localStorage.setItem('savedAccount', JSON.stringify(accounts[0]));
	}
}

const spy = (page) => page.evaluate(() => {
	window.__calls = {};
	for (const name of ['getAccount', 'createAccount', 'updateRoute', 'navigate']) {
		const original = window[name];
		window[name] = (...args) => { window.__calls[name] = (window.__calls[name] ?? 0) + 1; return original(...args); };
	}
});
const reset = (page) => page.evaluate(() => { window.__calls = {}; });
const calls = (page) => page.evaluate(() => ({ ...window.__calls }));
const historyLength = (page) => page.evaluate(() => history.length);
const settle = (page) => page.waitForTimeout(350); // longer than the app's 60-80 ms simulated latency
const arrive = async (page, pathname) => {
	await page.waitForFunction((p) => location.pathname === p, pathname);
	await settle(page);
};

// What is on screen, and how many of each generated node and listener exist.
const state = (page) => page.evaluate(() => {
	const count = (selector) => document.querySelectorAll(selector).length;
	const listeners = (selector, type) => window.__listeners(document.querySelector(selector), type);
	return {
		path: location.pathname,
		title: document.title,
		appChildren: document.getElementById('app').children.length,
		nodes: {
			loginForm: count('#loginForm'), loginTitle: count('#loginTitle'), loginHeading: count('#loginHeading'),
			registerForm: count('#registerForm'), balance: count('#balance'), transactionDialog: count('#transactionDialog'),
		},
		submitListeners: {
			loginForm: count('#loginForm') ? listeners('#loginForm', 'submit') : 0,
			registerForm: count('#registerForm') ? listeners('#registerForm', 'submit') : 0,
			transactionForm: count('#transactionForm') ? listeners('#transactionForm', 'submit') : 0,
		},
		windowListeners: { popstate: window.__listeners(window, 'popstate'), storage: window.__listeners(window, 'storage') },
		pendingTimers: window.__pendingTimers(),
		intervals: window.__intervals(),
	};
});
const LOGIN_VIEW = {
	appChildren: 1,
	nodes: { loginForm: 1, loginTitle: 1, loginHeading: 1, registerForm: 1, balance: 0, transactionDialog: 0 },
	submitListeners: { loginForm: 1, registerForm: 1, transactionForm: 0 },
	windowListeners: { popstate: 1, storage: 1 },
	pendingTimers: 0,
	intervals: 0,
};
const DASHBOARD_VIEW = {
	appChildren: 2, // the dashboard template holds the page section and the transaction dialog
	nodes: { loginForm: 0, loginTitle: 0, loginHeading: 0, registerForm: 0, balance: 1, transactionDialog: 1 },
	submitListeners: { loginForm: 0, registerForm: 0, transactionForm: 1 },
	windowListeners: { popstate: 1, storage: 1 },
	pendingTimers: 0,
	intervals: 0,
};
const view = ({ path: p, title, ...rest }) => rest; // structure only; path and title are checked separately

let browser;
let failure;
const origin = () => `http://127.0.0.1:${server.address().port}`;

// One fresh browser context per scenario, with error collection and cleanup.
async function scenario(label, { saved = false } = {}, run) {
	const context = await browser.newContext({ viewport: { width: 390, height: 800 } });
	await context.addInitScript(instrument);
	await context.addInitScript(seed, { saved });
	const page = await context.newPage();
	const pageErrors = [];
	const consoleErrors = [];
	const externalRequests = [];
	page.on('pageerror', (error) => pageErrors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error') consoleErrors.push(new URL(message.location().url || origin()).pathname);
	});
	page.on('request', (request) => {
		if (!request.url().startsWith(origin())) externalRequests.push(request.url());
	});
	try {
		await run(page);
		check(`${label}: no page errors or external requests`, 'whole scenario',
			{ pageErrors: [], externalRequests: [] }, { pageErrors, externalRequests });
		check(`${label}: the only console error is the missing font stylesheet`, 'whole scenario',
			[MISSING_CSS], [...new Set(consoleErrors)]);
	} finally {
		await context.close(); // drops this scenario's pages, listeners and timers
	}
}

try {
	await new Promise((resolve, reject) => {
		server.once('error', reject);
		server.listen(0, '127.0.0.1', resolve);
	});
	assert.ok((await fetch(`${origin()}/index.html`)).ok, 'local server is not ready');
	browser = await chromium.launch();

	await scenario('initialize twice', {}, async (page) => {
		await page.goto(`${origin()}/index.html`);
		await settle(page);
		let s = await state(page);
		check('first initialization shows the login view', 'open index.html', { path: '/login', title: LOGIN_TITLE }, { path: s.path, title: s.title });
		check('first initialization builds one of each node and handler', 'open index.html', LOGIN_VIEW, view(s));

		await page.reload();
		await settle(page);
		s = await state(page);
		check('second initialization (reload) is identical', 'reload the page', { path: '/login', title: 'Login', ...LOGIN_VIEW }, s);

		await spy(page);
		await page.evaluate(() => { updateRoute(); updateRoute(); updateRoute(); });
		await settle(page);
		s = await state(page);
		check('re-rendering the route three times creates no duplicates', 'updateRoute() x3', { path: '/login', title: 'Login', ...LOGIN_VIEW }, s);
		check('re-render ran exactly the three requested updates', 'updateRoute() x3', { updateRoute: 3 }, await calls(page));
	});

	await scenario('login', {}, async (page) => {
		await page.goto(`${origin()}/index.html`);
		await spy(page);
		const before = await historyLength(page);
		await page.fill('#username', 'tester');
		await page.click('#loginForm button[type=submit]');
		await arrive(page, '/dashboard');
		const s = await state(page);
		check('one login submit runs the work once', 'submit login for "tester" once',
			{ getAccount: 2, updateRoute: 1, navigate: 1, historyEntriesAdded: 1 },
			{ ...(await calls(page)), historyEntriesAdded: (await historyLength(page)) - before });
		check('dashboard route has one of each node and handler', 'after login',
			{ path: '/dashboard', title: 'My Account', ...DASHBOARD_VIEW }, s);
	});

	await scenario('register', {}, async (page) => {
		await page.goto(`${origin()}/index.html`);
		await spy(page);
		const before = await historyLength(page);
		await page.fill('#user', 'newuser');
		await page.fill('#currency', 'INR');
		await page.click('#registerForm button[type=submit]');
		await arrive(page, '/dashboard');
		check('one register submit creates one account and one route change', 'submit register for "newuser" once',
			{ createAccount: 1, getAccount: 1, navigate: 1, updateRoute: 1, historyEntriesAdded: 1, accounts: ['tester', 'newuser'] },
			{
				...(await calls(page)),
				historyEntriesAdded: (await historyLength(page)) - before,
				accounts: await page.evaluate(() => JSON.parse(localStorage.getItem('accounts')).map((a) => a.user)),
			});
	});

	await scenario('route links', {}, async (page) => {
		await page.goto(`${origin()}/index.html`);
		await spy(page);
		for (const round of [1, 2]) {
			await reset(page);
			await page.fill('#username', 'tester');
			await page.click('#loginForm button[type=submit]');
			await arrive(page, '/dashboard');
			check(`round ${round}: login renders the dashboard once`, 'login', { path: '/dashboard', ...DASHBOARD_VIEW, navigate: 1, updateRoute: 1 },
				{ path: (await state(page)).path, ...view(await state(page)), navigate: (await calls(page)).navigate, updateRoute: (await calls(page)).updateRoute });

			await reset(page);
			await page.goBack();
			await arrive(page, '/login');
			check(`round ${round}: Back renders the login view once`, 'history.back()', { path: '/login', ...LOGIN_VIEW, updateRoute: 1 },
				{ path: (await state(page)).path, ...view(await state(page)), updateRoute: (await calls(page)).updateRoute });

			await reset(page);
			await page.goForward();
			await arrive(page, '/dashboard');
			check(`round ${round}: Forward renders the dashboard once`, 'history.forward()', { path: '/dashboard', ...DASHBOARD_VIEW, updateRoute: 1 },
				{ path: (await state(page)).path, ...view(await state(page)), updateRoute: (await calls(page)).updateRoute });

			await reset(page);
			const before = await historyLength(page);
			await page.click('button[aria-label="Logout"]');
			await arrive(page, '/login');
			check(`round ${round}: Logout renders the login view once`, 'click Logout',
				{ path: '/login', ...LOGIN_VIEW, navigate: 1, updateRoute: 1, historyEntriesAdded: 1 },
				{ path: (await state(page)).path, ...view(await state(page)), ...(await calls(page)), historyEntriesAdded: (await historyLength(page)) - before });
		}
	});

	await scenario('not found, signed out', {}, async (page) => {
		await page.goto(`${origin()}/missing`);
		await settle(page);
		let s = await state(page);
		check('opening an unknown URL ends on the login view', 'GET /missing', { path: '/login', title: LOGIN_TITLE, ...LOGIN_VIEW }, s);

		await spy(page);
		const before = await historyLength(page);
		await page.evaluate(() => navigate('/missing'));
		await arrive(page, '/login');
		s = await state(page);
		check('navigating to an unknown route redirects to login once', 'navigate("/missing") while signed out',
			{ path: '/login', title: 'Login', ...LOGIN_VIEW, navigate: 2, updateRoute: 2, historyEntriesAdded: 2 },
			{ ...s, ...(await calls(page)), historyEntriesAdded: (await historyLength(page)) - before });
	});

	await scenario('not found, signed in', { saved: true }, async (page) => {
		await page.goto(`${origin()}/index.html`);
		await settle(page);
		await spy(page);
		await page.evaluate(() => navigate('/missing'));
		await arrive(page, '/missing');
		check('an unknown route falls back to the dashboard once', 'navigate("/missing") while signed in',
			{ path: '/missing', title: 'My Account', ...DASHBOARD_VIEW, getAccount: 1, navigate: 1, updateRoute: 1 },
			{ ...(await state(page)), ...(await calls(page)) });
	});
} catch (error) {
	failure = error;
	process.exitCode = 1;
} finally {
	const summary = {
		status: failure ? 'FAIL' : 'PASS',
		page: '7-bank-project/solution/index.html',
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
		await fs.mkdir(path.join(root, 'work/R59-T004'), { recursive: true });
		await fs.writeFile(path.join(root, 'work/R59-T004/results.json'), JSON.stringify(summary, null, 2) + '\n');
	}
	console.log(`${summary.status}: ${checks.filter((c) => c.passed).length}/${checks.length} checks`);
	if (failure) console.error(failure.message);
}
