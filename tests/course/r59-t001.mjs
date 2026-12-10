import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);

// Playwright comes from the root package.json. Print the setup steps instead of a bare import error.
let chromium;
try {
	({ chromium } = await import('playwright'));
} catch {
	console.error('Playwright is not installed. From the repository root, run:\n  npm ci\n  npx playwright install chromium');
	process.exit(1);
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..', '..');

const MIME_TYPES = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'application/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.jpeg': 'image/jpeg',
	'.svg': 'image/svg+xml',
	'.ico': 'image/x-icon',
};

function startStaticServer(rootDir) {
	const server = http.createServer(async (req, res) => {
		try {
			const rawPath = decodeURIComponent((req.url || '/').split('?')[0]);
			const normalized = path.normalize(rawPath).replace(/^(\.\.[/\\])+/, '');
			let targetPath = path.join(rootDir, normalized);
			const stat = await fs.stat(targetPath);
			if (stat.isDirectory()) {
				targetPath = path.join(targetPath, 'index.html');
			}
			const ext = path.extname(targetPath).toLowerCase();
			const content = await fs.readFile(targetPath);
			res.writeHead(200, {
				'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
			});
			res.end(content);
		} catch {
			res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
			res.end('Not found');
		}
	});

	return new Promise((resolve, reject) => {
		server.on('error', reject);
		server.listen(0, '127.0.0.1', () => {
			const address = server.address();
			resolve({ server, port: address.port });
		});
	});
}

async function waitForServerReady(url) {
	for (let attempt = 0; attempt < 20; attempt++) {
		try {
			const response = await fetch(url);
			if (response.ok) {
				return;
			}
		} catch {
			// Retry shortly until server is accepting connections
		}
		await new Promise((r) => setTimeout(r, 100));
	}
	throw new Error(`Local server did not become ready at ${url}`);
}

async function run() {
	let server;
	let browser;
	let context;
	const checks = [];

	function recordCheck(name, input, expected, actual) {
		checks.push({ name, input, expected, actual, passed: true });
	}

	try {
		const started = await startStaticServer(repoRoot);
		server = started.server;
		const targetUrl = `http://127.0.0.1:${started.port}/3-terrarium/solution/index.html`;
		await waitForServerReady(targetUrl);

		browser = await chromium.launch({ headless: true });
		context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
		const page = await context.newPage();

		const pageErrors = [];
		const consoleErrors = [];
		page.on('pageerror', (err) => pageErrors.push(err.message));
		page.on('console', (msg) => {
			if (msg.type() === 'error') {
				const locUrl = msg.location()?.url || '';
				// Ignore third-party CDN stylesheet errors when running offline
				if (!locUrl.startsWith('https://cdnjs.cloudflare.com/')) {
					consoleErrors.push(msg.text());
				}
			}
		});

		await page.goto(targetUrl, { waitUntil: 'domcontentloaded' });
		await page.waitForSelector('#plant1');

		// 1. Verify source anchors and absence of positive tabindex
		const structure = await page.evaluate(() => {
			const anchors = ['page', 'plant-selection', 'left-container', 'plant1'].map((id) => {
				const el = document.getElementById(id);
				const rect = el ? el.getBoundingClientRect() : null;
				return {
					id,
					exists: Boolean(el),
					width: rect ? rect.width : 0,
					height: rect ? rect.height : 0,
				};
			});
			const positiveTabIndexCount = Array.from(document.querySelectorAll('[tabindex]')).filter(
				(el) => Number.parseInt(el.getAttribute('tabindex') || '0', 10) > 0
			).length;
			return { anchors, positiveTabIndexCount };
		});

		for (const anchor of structure.anchors) {
			assert.equal(anchor.exists, true, `Expected #${anchor.id} to exist`);
		}
		assert.ok(structure.anchors.find((a) => a.id === 'left-container').height > 0);
		assert.ok(structure.anchors.find((a) => a.id === 'plant1').width > 0);
		assert.equal(structure.positiveTabIndexCount, 0, 'No positive tabindex may be present');
		recordCheck(
			'source_anchors_and_tabindex',
			'Inspect #page, #plant-selection, #left-container, #plant1 and [tabindex]',
			{ allAnchorsPresent: true, positiveTabIndexCount: 0 },
			structure
		);

		// 2. Verify Tab traversal reaches #plant1 through #plant14 with visible focus
		const visitedPlantIds = [];
		for (let i = 0; i < 30; i++) {
			await page.keyboard.press('Tab');
			const active = await page.evaluate(() => {
				const el = document.activeElement;
				if (!el) return null;
				const cs = getComputedStyle(el);
				return {
					id: el.id || null,
					className: el.className || '',
					tabIndex: el.tabIndex,
					role: el.getAttribute('role'),
					ariaPressed: el.getAttribute('aria-pressed'),
					outlineStyle: cs.outlineStyle,
					outlineWidth: cs.outlineWidth,
				};
			});
			if (active && active.id && active.id.startsWith('plant')) {
				visitedPlantIds.push(active.id);
				if (active.id === 'plant1') {
					assert.equal(active.tabIndex, 0, '#plant1 must have tabIndex 0');
					assert.equal(active.role, 'button', '#plant1 must expose button role');
					assert.equal(active.ariaPressed, 'false', '#plant1 must start ungrabbed');
					assert.notEqual(active.outlineStyle, 'none', '#plant1 must show visible focus outline');
					assert.ok(parseFloat(active.outlineWidth) > 0, '#plant1 focus outline width must be > 0');
					recordCheck(
						'plant1_tab_focus_visible',
						'Tab to #plant1',
						{ id: 'plant1', tabIndex: 0, visibleOutline: true },
						active
					);
				}
			}
			if (visitedPlantIds.length === 14) {
				break;
			}
		}

		assert.deepEqual(
			visitedPlantIds,
			Array.from({ length: 14 }, (_, idx) => `plant${idx + 1}`),
			'Tab traversal must reach all 14 plants in DOM order'
		);
		recordCheck('tab_traversal_all_plants', 'Sequential Tab key presses across page', 14, visitedPlantIds.length);

		// Screen reader hint: every plant is described by one visually hidden instruction text
		const instructions = await page.evaluate(() => {
			const plants = Array.from(document.querySelectorAll('.plant'));
			const ids = new Set(plants.map((p) => p.getAttribute('aria-describedby')));
			const hint = document.getElementById([...ids][0] || '');
			const rect = hint ? hint.getBoundingClientRect() : null;
			return {
				plants: plants.length,
				describedByIds: [...ids],
				text: hint ? hint.textContent.trim() : null,
				visuallyHidden: Boolean(rect && rect.width <= 1 && rect.height <= 1),
				labels: plants.slice(0, 2).map((p) => p.getAttribute('aria-label')),
			};
		});
		assert.equal(instructions.plants, 14);
		assert.deepEqual(instructions.describedByIds, ['plant-instructions'], 'All plants must share one description');
		assert.match(instructions.text, /Enter or Space/);
		assert.match(instructions.text, /arrow keys/);
		assert.match(instructions.text, /Shift/);
		assert.match(instructions.text, /Escape/);
		assert.equal(instructions.visuallyHidden, true, 'Instructions must be hidden visually but kept for screen readers');
		recordCheck(
			'plant_keyboard_instructions',
			'Read aria-describedby of all .plant controls',
			{ plants: 14, describedByIds: ['plant-instructions'], visuallyHidden: true },
			instructions
		);

		// 3. Verify keyboard activation, position updates, drop, cancel (Escape), and blur cleanup on #plant1
		await page.locator('#plant1').focus();
		const initialPlant1 = await page.evaluate(() => {
			const p1 = document.getElementById('plant1');
			const rect = p1.getBoundingClientRect();
			return {
				styleLeft: p1.style.left,
				styleTop: p1.style.top,
				x: rect.x,
				y: rect.y,
			};
		});

		await page.keyboard.press('Enter');
		const grabbedState = await page.evaluate(() => {
			const p1 = document.getElementById('plant1');
			const cs = getComputedStyle(p1);
			return {
				ariaPressed: p1.getAttribute('aria-pressed'),
				dataDragging: p1.dataset.dragging,
				hasClass: p1.classList.contains('is-dragging'),
				outlineStyle: cs.outlineStyle,
			};
		});
		assert.equal(grabbedState.ariaPressed, 'true');
		assert.equal(grabbedState.dataDragging, 'true');
		assert.equal(grabbedState.hasClass, true);
		assert.equal(grabbedState.outlineStyle, 'dashed');
		recordCheck(
			'keyboard_grab_state',
			'Focus #plant1 and press Enter',
			{ ariaPressed: 'true', dataDragging: 'true', outlineStyle: 'dashed' },
			grabbedState
		);

		await page.keyboard.press('ArrowRight');
		await page.keyboard.press('ArrowRight');
		await page.keyboard.press('ArrowDown');
		await page.keyboard.press('Shift+ArrowRight');

		const movedPlant1 = await page.evaluate(() => {
			const p1 = document.getElementById('plant1');
			const rect = p1.getBoundingClientRect();
			return {
				styleLeft: p1.style.left,
				styleTop: p1.style.top,
				x: rect.x,
				y: rect.y,
			};
		});
		assert.equal(movedPlant1.styleLeft, '45px');
		assert.equal(movedPlant1.styleTop, '10px');
		assert.equal(Math.round(movedPlant1.x - initialPlant1.x), 45);
		assert.equal(Math.round(movedPlant1.y - initialPlant1.y), 10);
		recordCheck(
			'keyboard_position_update',
			'ArrowRight, ArrowRight, ArrowDown, Shift+ArrowRight on #plant1',
			{ styleLeft: '45px', styleTop: '10px', dx: 45, dy: 10 },
			movedPlant1
		);

		// Drop with Enter and verify ArrowRight no longer moves #plant1
		await page.keyboard.press('Enter');
		await page.keyboard.press('ArrowRight');
		const droppedPlant1 = await page.evaluate(() => {
			const p1 = document.getElementById('plant1');
			return {
				ariaPressed: p1.getAttribute('aria-pressed'),
				dataDragging: p1.dataset.dragging,
				hasClass: p1.classList.contains('is-dragging'),
				styleLeft: p1.style.left,
				styleTop: p1.style.top,
			};
		});
		assert.equal(droppedPlant1.ariaPressed, 'false');
		assert.equal(droppedPlant1.dataDragging, 'false');
		assert.equal(droppedPlant1.hasClass, false);
		assert.equal(droppedPlant1.styleLeft, '45px');
		assert.equal(droppedPlant1.styleTop, '10px');
		recordCheck(
			'keyboard_drop_cleanup',
			'Press Enter to drop #plant1, then ArrowRight',
			{ ariaPressed: 'false', dataDragging: 'false', styleLeft: '45px', styleTop: '10px' },
			droppedPlant1
		);

		// Re-grab with Space, move, and Escape to cancel & restore position
		await page.keyboard.press('Space');
		await page.keyboard.press('ArrowLeft');
		await page.keyboard.press('Escape');
		const cancelledPlant1 = await page.evaluate(() => {
			const p1 = document.getElementById('plant1');
			return {
				ariaPressed: p1.getAttribute('aria-pressed'),
				dataDragging: p1.dataset.dragging,
				styleLeft: p1.style.left,
				styleTop: p1.style.top,
			};
		});
		assert.equal(cancelledPlant1.ariaPressed, 'false');
		assert.equal(cancelledPlant1.dataDragging, 'false');
		assert.equal(cancelledPlant1.styleLeft, '45px');
		assert.equal(cancelledPlant1.styleTop, '10px');
		recordCheck(
			'keyboard_escape_restore',
			'Press Space, ArrowLeft, Escape on #plant1',
			{ ariaPressed: 'false', styleLeft: '45px', styleTop: '10px' },
			cancelledPlant1
		);

		// Blur cleanup: grab #plant1 then Tab away to #plant2
		await page.keyboard.press('Enter');
		await page.keyboard.press('Tab');
		const blurCleanup = await page.evaluate(() => {
			const p1 = document.getElementById('plant1');
			return {
				activeId: document.activeElement?.id || null,
				p1AriaPressed: p1.getAttribute('aria-pressed'),
				p1DataDragging: p1.dataset.dragging,
			};
		});
		assert.equal(blurCleanup.activeId, 'plant2');
		assert.equal(blurCleanup.p1AriaPressed, 'false');
		assert.equal(blurCleanup.p1DataDragging, 'false');
		recordCheck(
			'keyboard_blur_cleanup',
			'Press Enter on #plant1 then Tab to #plant2',
			{ activeId: 'plant2', p1AriaPressed: 'false', p1DataDragging: 'false' },
			blurCleanup
		);

		// Verify keyboard operation on a #right-container plant (#plant8)
		await page.locator('#plant8').focus();
		await page.keyboard.press('Enter');
		await page.keyboard.press('ArrowLeft');
		await page.keyboard.press('Enter');
		const plant8Result = await page.evaluate(() => {
			const p8 = document.getElementById('plant8');
			return {
				styleLeft: p8.style.left,
				ariaPressed: p8.getAttribute('aria-pressed'),
				dataDragging: p8.dataset.dragging,
			};
		});
		assert.equal(plant8Result.styleLeft, '-10px');
		assert.equal(plant8Result.ariaPressed, 'false');
		assert.equal(plant8Result.dataDragging, 'false');
		recordCheck(
			'right_container_plant8_keyboard',
			'Focus #plant8, Enter, ArrowLeft, Enter',
			{ styleLeft: '-10px', ariaPressed: 'false', dataDragging: 'false' },
			plant8Result
		);

		// 4. Verify pointer drag & input-event cleanup on #plant2 and #plant3
		const plant2Rect = await page.evaluate(() => {
			const r = document.getElementById('plant2').getBoundingClientRect();
			return { x: r.x, y: r.y, width: r.width, height: r.height };
		});
		const startX = plant2Rect.x + plant2Rect.width / 2;
		const startY = plant2Rect.y + plant2Rect.height / 2;
		await page.mouse.move(startX, startY);
		await page.mouse.down();
		await page.mouse.move(startX + 80, startY + 40, { steps: 5 });
		await page.mouse.up();

		const pointerAfterUp = await page.evaluate(({ baseX, baseY }) => {
			const p2 = document.getElementById('plant2');
			const r = p2.getBoundingClientRect();
			return {
				styleLeft: p2.style.left,
				styleTop: p2.style.top,
				dx: Math.round(r.x - baseX),
				dy: Math.round(r.y - baseY),
				dataDragging: p2.dataset.dragging,
				onpointermoveNull: document.onpointermove === null,
				onpointerupNull: document.onpointerup === null,
				onpointercancelNull: document.onpointercancel === null,
			};
		}, { baseX: plant2Rect.x, baseY: plant2Rect.y });

		assert.equal(pointerAfterUp.styleLeft, '80px');
		assert.equal(pointerAfterUp.styleTop, '40px');
		assert.equal(pointerAfterUp.dx, 80);
		assert.equal(pointerAfterUp.dy, 40);
		assert.equal(pointerAfterUp.dataDragging, 'false');
		assert.equal(pointerAfterUp.onpointermoveNull, true);
		assert.equal(pointerAfterUp.onpointerupNull, true);
		assert.equal(pointerAfterUp.onpointercancelNull, true);
		recordCheck(
			'pointer_drag_and_up_cleanup',
			'Mouse drag #plant2 by (+80px, +40px) and release',
			{ styleLeft: '80px', styleTop: '40px', listenersCleared: true },
			pointerAfterUp
		);

		const pointerCancelCleanup = await page.evaluate(() => {
			const p3 = document.getElementById('plant3');
			p3.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 20, clientY: 20 }));
			const activeDuringDrag = {
				hasMove: typeof document.onpointermove === 'function',
				hasUp: typeof document.onpointerup === 'function',
				hasCancel: typeof document.onpointercancel === 'function',
				dataDragging: p3.dataset.dragging,
			};
			p3.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true }));
			return {
				activeDuringDrag,
				afterCancel: {
					moveNull: document.onpointermove === null,
					upNull: document.onpointerup === null,
					cancelNull: document.onpointercancel === null,
					dataDragging: p3.dataset.dragging,
					ariaPressed: p3.getAttribute('aria-pressed'),
				},
			};
		});
		assert.equal(pointerCancelCleanup.activeDuringDrag.hasMove, true);
		assert.equal(pointerCancelCleanup.activeDuringDrag.dataDragging, 'true');
		assert.equal(pointerCancelCleanup.afterCancel.moveNull, true);
		assert.equal(pointerCancelCleanup.afterCancel.upNull, true);
		assert.equal(pointerCancelCleanup.afterCancel.cancelNull, true);
		assert.equal(pointerCancelCleanup.afterCancel.dataDragging, 'false');
		assert.equal(pointerCancelCleanup.afterCancel.ariaPressed, 'false');
		recordCheck(
			'pointer_cancel_cleanup',
			'Dispatch pointerdown then pointercancel on #plant3',
			{ listenersCleared: true, dataDragging: 'false' },
			pointerCancelCleanup.afterCancel
		);

		const windowBlurCleanup = await page.evaluate(() => {
			const p4 = document.getElementById('plant4');
			p4.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 25, clientY: 25 }));
			const duringDrag = {
				hasMove: typeof document.onpointermove === 'function',
				dataDragging: p4.dataset.dragging,
			};
			window.dispatchEvent(new Event('blur'));
			return {
				duringDrag,
				afterBlur: {
					moveNull: document.onpointermove === null,
					upNull: document.onpointerup === null,
					cancelNull: document.onpointercancel === null,
					dataDragging: p4.dataset.dragging,
				},
			};
		});
		assert.equal(windowBlurCleanup.duringDrag.hasMove, true);
		assert.equal(windowBlurCleanup.duringDrag.dataDragging, 'true');
		assert.equal(windowBlurCleanup.afterBlur.moveNull, true);
		assert.equal(windowBlurCleanup.afterBlur.upNull, true);
		assert.equal(windowBlurCleanup.afterBlur.cancelNull, true);
		assert.equal(windowBlurCleanup.afterBlur.dataDragging, 'false');
		recordCheck(
			'pointer_window_blur_cleanup',
			'Dispatch pointerdown on #plant4 then window blur',
			{ listenersCleared: true, dataDragging: 'false' },
			windowBlurCleanup.afterBlur
		);

		assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join('; ')}`);
		assert.deepEqual(consoleErrors, [], `Unexpected console errors: ${consoleErrors.join('; ')}`);

		const playwrightPkg = require('playwright/package.json');
		const summary = {
			status: 'PASS',
			targetPage: '3-terrarium/solution/index.html',
			toolVersions: {
				node: process.version,
				playwright: playwrightPkg.version,
				chromium: browser.version(),
				os: `${process.platform} ${process.arch}`,
			},
			checksPassed: checks.length,
			checks,
			pageErrors,
			consoleErrors,
		};

		if (process.env.R59_T001_RESULTS_PATH) {
			await fs.mkdir(path.dirname(process.env.R59_T001_RESULTS_PATH), { recursive: true });
			await fs.writeFile(process.env.R59_T001_RESULTS_PATH, JSON.stringify(summary, null, 2) + '\n');
		}

		console.log(JSON.stringify(summary, null, 2));
	} catch (error) {
		console.error(error);
		process.exitCode = 1;
	} finally {
		if (context) await context.close().catch(() => {});
		if (browser) await browser.close().catch(() => {});
		if (server) {
			server.closeAllConnections?.();
			server.close();
		}
	}
}

await run();
