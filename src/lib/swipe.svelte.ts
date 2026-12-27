// Swipe on a row, for touch and pen (the mouse uses buttons): the row follows
// the finger sideways and, released past the threshold, does the action of
// that side at once. Mostly vertical moves are left to the scroll. Used by the
// list cards and the rows of the listening queue.

type Options = {
	/** How far (px) the swipe must go to act. */
	threshold: number;
	/** The action of each side; a side without one does not move. */
	left?: () => void;
	right?: () => void;
};

type PointerLike = Pick<PointerEvent, 'clientX' | 'clientY' | 'pointerId' | 'pointerType'> & {
	currentTarget: EventTarget | null;
};

export class Swipe {
	/** Horizontal offset of the row now. */
	dx = $state(0);
	/** A swipe is going on (the row follows the finger, no transition). */
	dragging = $state(false);

	#options: Options;
	#start: { x: number; y: number; id: number } | null = null;
	#suppressClick = false;

	constructor(options: Options) {
		this.#options = options;
	}

	/** Released now, it would act. */
	get armed() {
		return Math.abs(this.dx) >= this.#options.threshold;
	}

	// Arrow functions: passed as event handlers as they are.

	onpointerdown = (event: PointerLike) => {
		if (event.pointerType === 'mouse') return;
		this.#start = { x: event.clientX, y: event.clientY, id: event.pointerId };
	};

	onpointermove = (event: PointerLike) => {
		const start = this.#start;
		if (!start || event.pointerId !== start.id) return;
		const x = event.clientX - start.x;
		if (!this.dragging) {
			if (Math.abs(x) < 10) return;
			// Mostly vertical: it's a scroll, not a swipe.
			if (Math.abs(event.clientY - start.y) > Math.abs(x)) {
				this.#start = null;
				return;
			}
			this.dragging = true;
			(event.currentTarget as Element | null)?.setPointerCapture?.(event.pointerId);
		}
		const { left, right, threshold } = this.#options;
		const dx = Math.min(right ? Infinity : 0, Math.max(left ? -Infinity : 0, x));
		// A short buzz when crossing the threshold (Android).
		if (Math.abs(dx) >= threshold !== this.armed) globalThis.navigator?.vibrate?.(10);
		this.dx = dx;
	};

	onpointerup = () => {
		this.#start = null;
		if (!this.dragging) return;
		this.dragging = false;
		this.#suppressClick = true;
		const action = this.armed ? (this.dx < 0 ? this.#options.left : this.#options.right) : undefined;
		this.dx = 0;
		action?.();
	};

	onpointercancel = () => {
		this.#start = null;
		this.dragging = false;
		this.dx = 0;
	};

	/** After a swipe, the click that follows must not open or play anything. */
	onclickcapture = (event: Pick<MouseEvent, 'preventDefault' | 'stopPropagation'>) => {
		if (!this.#suppressClick) return;
		this.#suppressClick = false;
		event.preventDefault();
		event.stopPropagation();
	};
}
