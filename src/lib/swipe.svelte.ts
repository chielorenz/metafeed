// Swipe on a row, for touch and pen (the mouse uses buttons): the row follows
// the finger sideways and, released past the threshold, does the action of
// that side. An action that takes the row away (archive, remove) first lets it
// slide out, quickly, then acts; the others act at once and the row springs
// back. Mostly vertical moves are left to the scroll. Used by the list cards
// and the recap's row in the summaries.

type Options = {
	/** How far (px) the swipe must go to act. */
	threshold: number;
	/** The action of each side; a side without one does not move. */
	left?: () => void;
	right?: () => void;
	/** The side whose action takes the row away: it slides out before acting. */
	exits?: 'left' | 'right';
};

/** How long the row takes to slide out (the CSS transition of `leaving`). */
export const EXIT_MS = 160;

type PointerLike = Pick<PointerEvent, 'clientX' | 'clientY' | 'pointerId' | 'pointerType'> & {
	currentTarget: EventTarget | null;
};

export class Swipe {
	/** Horizontal offset of the row now. */
	dx = $state(0);
	/** A swipe is going on (the row follows the finger, no transition). */
	dragging = $state(false);
	/** Sliding out, the action follows. */
	leaving = $state(false);

	#getOptions: () => Options;
	#start: { x: number; y: number; id: number } | null = null;
	#suppressClick = false;
	#width = 0;

	/** `options` can be a function, read at every move (e.g. from props). */
	constructor(options: Options | (() => Options)) {
		this.#getOptions = typeof options === 'function' ? options : () => options;
	}

	get #options() {
		return this.#getOptions();
	}

	/** Released now, it would act. */
	get armed() {
		return Math.abs(this.dx) >= this.#options.threshold;
	}

	// Arrow functions: passed as event handlers as they are.

	onpointerdown = (event: PointerLike) => {
		if (event.pointerType === 'mouse' || this.leaving) return;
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
			const row = event.currentTarget as HTMLElement | null;
			this.#width = row?.offsetWidth ?? 0;
			row?.setPointerCapture?.(event.pointerId);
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
		const side = this.dx < 0 ? 'left' : 'right';
		const action = this.armed ? this.#options[side] : undefined;
		if (action && this.#options.exits === side) {
			// All the way out, from where the finger left it; then the action.
			this.leaving = true;
			this.dx = Math.sign(this.dx) * Math.max(this.#width || globalThis.innerWidth || 0, Math.abs(this.dx));
			setTimeout(() => {
				action();
				this.leaving = false;
				this.dx = 0;
			}, EXIT_MS);
			return;
		}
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
