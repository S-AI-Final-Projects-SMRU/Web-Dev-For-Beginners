# R59-T001 Verification Report

- **Task**: `R59-T001` — Verify keyboard use: `3-terrarium/3-intro-to-DOM-and-closures`
- **Target Page**: `3-terrarium/solution/index.html`
- **Lesson Scope**: Plant drag/drop state, position updates, and input-event cleanup

## Source Anchors Identified

| Selector | Element / Role | Purpose in Lesson |
| --- | --- | --- |
| `#page` | `<div id="page">` | Outer page wrapper containing `<nav>`, `<header>`, `<main>`, and `<footer>` |
| `#plant-selection` | `<section id="plant-selection">` | Interactive plant selection region holding the two side containers (`#left-container`, `#right-container`) |
| `#left-container` | `<div id="left-container" class="container">` | Left plant tray containing draggable controls `#plant1`–`#plant7` |
| `#plant1` | `<img class="plant" id="plant1" ...>` | First interactive draggable plant control wired to `dragElement()` closure |

## Tool Versions

- **Node.js**: `v26.14.0`
- **Playwright**: `1.65.2`
- **Chromium**: `159.0.8154.6`
- **OS**: `darwin arm64`

## Baseline Behavior (Before Edits)

Recorded in [`baseline.json`](./baseline.json):

| Check | Input | Expected | Actual (Baseline) |
| --- | --- | --- | --- |
| Tab traversal reaches `#plant1`–`#plant14` | Sequential `Tab` key presses | All 14 plants reachable via `Tab` (`tabIndex === 0`) | Only `<nav>` (5) and `<footer>` (2) links reached; `plant1.tabIndex === -1`, `p1.focus()` kept `document.activeElement` on `BODY` |
| Visible focus on `.plant` | Focus `#plant1` | Non-`none` focus outline (`> 0px`) | `outline: "3px none rgb(0, 0, 0)"` |
| Keyboard activation & position updates | `Enter`, `ArrowRight`, `ArrowDown` on `#plant1` | Grab toggles state, Arrows update `style.left`/`style.top` | No keyboard handler; `styleLeft: ""`, `styleTop: ""`, `ariaPressed: null`, `dataDragging: null` |
| Pointer drag (`#plant1`) | Mouse drag `(+120px, +60px)` and release | Moves to `120px`, `60px` and clears `onpointermove`/`onpointerup` | Moved to `120px`, `60px`; `onpointermove` and `onpointerup` cleared (`true`) |
| Pointer cancel cleanup (`#plant2`) | `pointerdown` then `pointercancel` | Clears `document.onpointermove` and `document.onpointerup` | `document.onpointermove` and `document.onpointerup` remained set (`false`) |

## Post-Fix Verification

Command executed: `node tests/course/r59-t001.mjs` (full JSON output in [`results.json`](./results.json)):

| Check | Input | Expected | Actual | Status |
| --- | --- | --- | --- | --- |
| `source_anchors_and_tabindex` | Inspect `#page`, `#plant-selection`, `#left-container`, `#plant1`, `[tabindex]` | Anchors present, `0` positive `tabindex` values | All 4 anchors present, `positiveTabIndexCount: 0` | PASS |
| `plant1_tab_focus_visible` | `Tab` to `#plant1` | `#plant1` reachable, `role="button"`, `outlineWidth > 0` | `tabIndex: 0`, `role: "button"`, `outline: "3px solid"` | PASS |
| `tab_traversal_all_plants` | Sequential `Tab` presses across page | 14 plants in DOM order | 14 (`plant1`–`plant14`) | PASS |
| `keyboard_grab_state` | Focus `#plant1` and press `Enter` | `aria-pressed="true"`, `data-dragging="true"`, dashed outline | `ariaPressed: "true"`, `dataDragging: "true"`, `outlineStyle: "dashed"` | PASS |
| `keyboard_position_update` | `ArrowRight` x2 + `ArrowDown` + `Shift+ArrowRight` | `styleLeft: "45px"`, `styleTop: "10px"`, `dx: 45`, `dy: 10` | `styleLeft: "45px"`, `styleTop: "10px"`, `dx: 45`, `dy: 10` | PASS |
| `keyboard_drop_cleanup` | Press `Enter` to drop `#plant1`, then `ArrowRight` | `ariaPressed: "false"`, `dataDragging: "false"`, stays `(45px, 10px)` | `ariaPressed: "false"`, `dataDragging: "false"`, `(45px, 10px)` | PASS |
| `keyboard_escape_restore` | `Space`, `ArrowLeft`, `Escape` on `#plant1` | Restores pre-grab position `(45px, 10px)` | `ariaPressed: "false"`, `dataDragging: "false"`, `(45px, 10px)` | PASS |
| `keyboard_blur_cleanup` | `Enter` on `#plant1` then `Tab` to `#plant2` | `#plant1` exits drag state, `#plant2` focused | `activeId: "plant2"`, `p1AriaPressed: "false"`, `p1DataDragging: "false"` | PASS |
| `right_container_plant8_keyboard` | Focus `#plant8`, `Enter`, `ArrowLeft`, `Enter` | `styleLeft: "-10px"`, drag state cleared | `styleLeft: "-10px"`, `ariaPressed: "false"`, `dataDragging: "false"` | PASS |
| `pointer_drag_and_up_cleanup` | Mouse drag `#plant2` `(+80px, +40px)` and release | Moves to `(80px, 40px)` and clears document handlers | `styleLeft: "80px"`, `styleTop: "40px"`, all document handlers `null` | PASS |
| `pointer_cancel_cleanup` | `pointerdown` then `pointercancel` on `#plant3` | Clears handlers and resets drag state | `moveNull: true`, `upNull: true`, `cancelNull: true`, `dataDragging: "false"` | PASS |
| `pointer_window_blur_cleanup` | `pointerdown` on `#plant4` then `window` `blur` | Clears handlers and resets drag state | `moveNull: true`, `upNull: true`, `cancelNull: true`, `dataDragging: "false"` | PASS |
| Page & Console Errors | Full run | `0` `pageerror`s, `0` non-CDN console errors | `pageErrors: []`, `consoleErrors: []` | PASS |

## Changes after review

- **Clean install:** the check failed with "Cannot find package 'playwright'" because nothing declared it, and the root `npm ci` failed with `EINTEGRITY`. `main`'s lockfile gave `got@11.8.5` the integrity hash of `got@9.6.0`. The lockfile now has the registry's hash for 11.8.5, an `overrides` entry keeps `got` at 11.8.5, and Playwright 1.65.2 is a dev dependency in the root `package.json`. These `package.json` and `package-lock.json` changes are byte-identical to those in R59-T003 and R59-T004, so the PRs merge without conflicts. If Playwright is missing, the check prints the install steps and exits 1.
- **README:** `3-terrarium/solution/README.md` now explains how to start the page and run the check, and lists the keyboard controls.
- **Screen reader instructions:** every plant has `aria-describedby="plant-instructions"`, which points to one visually hidden paragraph listing the controls. The new check `plant_keyboard_instructions` asserts this.
- **Re-run from a clean copy:** 13/13 checks pass. See [clean-install-run.txt](./clean-install-run.txt) and [results.json](./results.json).
