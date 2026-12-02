/*The solution to draggable elements was inspired by w3schools solution on creating a [Draggable HTML Element](https://www.w3schools.com/howto/howto_js_draggable.asp).*/

dragElement(document.getElementById('plant1'));
dragElement(document.getElementById('plant2'));
dragElement(document.getElementById('plant3'));
dragElement(document.getElementById('plant4'));
dragElement(document.getElementById('plant5'));
dragElement(document.getElementById('plant6'));
dragElement(document.getElementById('plant7'));
dragElement(document.getElementById('plant8'));
dragElement(document.getElementById('plant9'));
dragElement(document.getElementById('plant10'));
dragElement(document.getElementById('plant11'));
dragElement(document.getElementById('plant12'));
dragElement(document.getElementById('plant13'));
dragElement(document.getElementById('plant14'));

/*"A closure is the combination of a function bundled together (enclosed) 
with references to its surrounding state (the lexical environment). 
In other words, a closure gives you access to an outer function’s scope 
from an inner function." Create a closure so that you can track the dragged element*/

function dragElement(terrariumElement) {
	if (!terrariumElement) {
		return;
	}

	//set 4 positions for positioning on the screen
	let pos1 = 0,
		pos2 = 0,
		pos3 = 0,
		pos4 = 0;
	let isPointerDragging = false;
	let isKeyboardDragging = false;
	let startTop = '';
	let startLeft = '';
	const KEYBOARD_STEP = 10;
	const KEYBOARD_LARGE_STEP = 25;

	terrariumElement.dataset.dragging = 'false';
	terrariumElement.onpointerdown = pointerDrag;
	terrariumElement.onpointercancel = stopElementDrag;
	terrariumElement.onkeydown = handleKeyDown;
	terrariumElement.onblur = handleBlur;

	function setDragState(active) {
		terrariumElement.dataset.dragging = active ? 'true' : 'false';
		terrariumElement.classList.toggle('is-dragging', active);
		terrariumElement.setAttribute('aria-pressed', active ? 'true' : 'false');
	}

	function moveElementBy(deltaX, deltaY) {
		terrariumElement.style.top = terrariumElement.offsetTop + deltaY + 'px';
		terrariumElement.style.left = terrariumElement.offsetLeft + deltaX + 'px';
	}

	function stopKeyboardDrag(restorePosition = false) {
		if (!isKeyboardDragging) {
			return;
		}
		if (restorePosition) {
			terrariumElement.style.top = startTop;
			terrariumElement.style.left = startLeft;
		}
		isKeyboardDragging = false;
		setDragState(false);
	}

	function handleKeyDown(e) {
		if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			if (isKeyboardDragging) {
				stopKeyboardDrag(false);
			} else {
				if (isPointerDragging) {
					stopElementDrag();
				}
				startTop = terrariumElement.style.top;
				startLeft = terrariumElement.style.left;
				isKeyboardDragging = true;
				setDragState(true);
			}
			return;
		}

		if (!isKeyboardDragging) {
			return;
		}

		const step = e.shiftKey ? KEYBOARD_LARGE_STEP : KEYBOARD_STEP;

		switch (e.key) {
			case 'ArrowUp':
				e.preventDefault();
				moveElementBy(0, -step);
				break;
			case 'ArrowDown':
				e.preventDefault();
				moveElementBy(0, step);
				break;
			case 'ArrowLeft':
				e.preventDefault();
				moveElementBy(-step, 0);
				break;
			case 'ArrowRight':
				e.preventDefault();
				moveElementBy(step, 0);
				break;
			case 'Escape':
				e.preventDefault();
				stopKeyboardDrag(true);
				break;
		}
	}

	function handleBlur() {
		stopKeyboardDrag(false);
	}

	function pointerDrag(e) {
		if (e.pointerType === 'mouse' && e.button !== 0) {
			return;
		}
		e.preventDefault();
		if (typeof document.onpointerup === 'function') {
			document.onpointerup();
		}
		if (isKeyboardDragging) {
			stopKeyboardDrag(false);
		}
		console.log(e);
		// get the initial mouse cursor position for pos3 and pos4
		pos3 = e.clientX;
		pos4 = e.clientY;
		isPointerDragging = true;
		setDragState(true);
		// when the mouse moves, start the drag
		document.onpointermove = elementDrag;
		// when the mouse is lifted or cancelled, stop the drag
		document.onpointerup = stopElementDrag;
		document.onpointercancel = stopElementDrag;
		window.addEventListener('blur', stopElementDrag);
	}

	function elementDrag(e) {
		// calculate the new cursor position
		// pos1 = where the Xmouse WAS - where it IS
		pos1 = pos3 - e.clientX;
		// pos2 = where the Ymouse WAS - where it IS
		pos2 = pos4 - e.clientY;
		//reset pos3 to current location of Xmouse
		pos3 = e.clientX;
		//reset pos4 to current location of Ymouse
		pos4 = e.clientY;
		console.log(pos1, pos2, pos3, pos4);
		// set the element's new position:
		moveElementBy(-pos1, -pos2);
	}

	function stopElementDrag() {
		if (
			!isPointerDragging &&
			!document.onpointermove &&
			!document.onpointerup &&
			!document.onpointercancel
		) {
			return;
		}
		isPointerDragging = false;
		// stop calculating when mouse is released or pointer input is cancelled
		document.onpointerup = null;
		document.onpointermove = null;
		document.onpointercancel = null;
		window.removeEventListener('blur', stopElementDrag);
		if (!isKeyboardDragging) {
			setDragState(false);
		}
	}
}
