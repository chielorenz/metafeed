import { expect, test, vi } from 'vitest';
import { Swipe } from './swipe.svelte.js';

const pointer = (x: number, y = 0, pointerType = 'touch') => ({
	clientX: x,
	clientY: y,
	pointerId: 1,
	pointerType,
	currentTarget: null
});

function drag(swipe: Swipe, ...points: [number, number?][]) {
	swipe.onpointerdown(pointer(0));
	for (const [x, y] of points) swipe.onpointermove(pointer(x, y));
	swipe.onpointerup();
}

test('past the threshold it acts on release; short of it, it springs back', () => {
	const left = vi.fn();
	const right = vi.fn();
	const swipe = new Swipe({ threshold: 90, left, right });

	drag(swipe, [-50], [-95]);
	expect(left).toHaveBeenCalledTimes(1);
	expect(swipe.dx).toBe(0);

	drag(swipe, [40], [80]);
	expect(right).not.toHaveBeenCalled();

	drag(swipe, [40], [100]);
	expect(right).toHaveBeenCalledTimes(1);
});

test('the row follows the finger and is armed past the threshold', () => {
	const swipe = new Swipe({ threshold: 80, left: () => {} });
	swipe.onpointerdown(pointer(0));
	swipe.onpointermove(pointer(-30));
	expect([swipe.dragging, swipe.dx, swipe.armed]).toEqual([true, -30, false]);
	swipe.onpointermove(pointer(-85));
	expect(swipe.armed).toBe(true);
	swipe.onpointercancel();
	expect([swipe.dragging, swipe.dx]).toEqual([false, 0]);
});

test('a side without an action does not move', () => {
	const swipe = new Swipe({ threshold: 80, left: () => {} });
	swipe.onpointerdown(pointer(0));
	swipe.onpointermove(pointer(50));
	expect(swipe.dx).toBe(0);
});

test('vertical moves scroll, the mouse does not swipe', () => {
	const left = vi.fn();
	const swipe = new Swipe({ threshold: 50, left });
	drag(swipe, [-12, 40], [-100, 40]);
	expect(swipe.dragging).toBe(false);

	swipe.onpointerdown(pointer(0, 0, 'mouse'));
	swipe.onpointermove(pointer(-100, 0, 'mouse'));
	swipe.onpointerup();
	expect(left).not.toHaveBeenCalled();
});

test('the click after a swipe is swallowed, the next ones are not', () => {
	const swipe = new Swipe({ threshold: 50, left: () => {} });
	drag(swipe, [-20]);
	const click = { preventDefault: vi.fn(), stopPropagation: vi.fn() };
	swipe.onclickcapture(click);
	swipe.onclickcapture(click);
	expect(click.preventDefault).toHaveBeenCalledTimes(1);
});
