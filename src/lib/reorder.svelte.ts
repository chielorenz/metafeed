// Reordering a list by a ⠿ handle: the item follows the finger (or the
// mouse) vertically and moves one place each time it crosses half its
// height; ↑ ↓ on the focused handle move it too. Used by the summaries list.
import { tick } from 'svelte';

type Options = {
	/** Where the item is now, and how many there are (read at every move). */
	index: () => number;
	length: () => number;
	move: (from: number, to: number) => void;
};

export class Reorder {
	/** Vertical offset while dragging (null: not dragging). */
	dy = $state<number | null>(null);

	#options: Options;
	#drag: { pointerId: number; startY: number; height: number } | null = null;
	#listeners: AbortController | undefined;

	constructor(options: Options) {
		this.#options = options;
	}

	get dragging() {
		return this.dy !== null;
	}

	// Arrow functions: passed as event handlers as they are.

	/** On the handle: starts dragging the item it is in (the closest `li`). */
	onpointerdown = (event: PointerEvent) => {
		if (this.#drag || event.button !== 0) return;
		// The handle drags; the item must not swipe.
		event.stopPropagation();
		const handle = event.currentTarget as HTMLElement;
		handle.setPointerCapture(event.pointerId);
		// One place: from this item's top to the next one's (the gap included).
		const item = handle.closest('li')!;
		const next = item.nextElementSibling as HTMLElement | null;
		const height = next ? next.offsetTop - item.offsetTop : item.offsetHeight;
		this.#drag = { pointerId: event.pointerId, startY: event.clientY, height };
		this.dy = 0;
		// Moving a keyed item can release capture: follow the pointer on the window.
		const { signal } = (this.#listeners = new AbortController());
		window.addEventListener('pointermove', this.#move, { signal });
		window.addEventListener('pointerup', this.#release, { signal });
		window.addEventListener('pointercancel', this.#release, { signal });
		window.addEventListener('blur', this.stop, { signal });
	};

	onkeydown = async (event: KeyboardEvent) => {
		const step = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
		if (!step) return;
		event.preventDefault();
		const index = this.#options.index();
		if (index + step < 0 || index + step >= this.#options.length()) return;
		const handle = event.currentTarget as HTMLButtonElement;
		this.#options.move(index, index + step);
		await tick();
		if (document.activeElement === document.body) handle.focus();
	};

	#move = (event: PointerEvent) => {
		const drag = this.#drag;
		if (!drag || drag.pointerId !== event.pointerId) return;
		const index = this.#options.index();
		let dy = event.clientY - drag.startY;
		const half = drag.height / 2;
		const step = dy > half && index < this.#options.length() - 1 ? 1 : dy < -half && index > 0 ? -1 : 0;
		if (step) {
			this.#options.move(index, index + step);
			drag.startY += step * drag.height;
			dy -= step * drag.height;
		}
		this.dy = dy;
	};

	#release = (event: PointerEvent) => {
		if (this.#drag?.pointerId === event.pointerId) this.stop();
	};

	stop = () => {
		this.#listeners?.abort();
		this.#listeners = undefined;
		this.#drag = null;
		this.dy = null;
	};
}
