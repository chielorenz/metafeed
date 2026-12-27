<script lang="ts">
	// A row of the listening queue: drag ⠿ to move it (or ↑ ↓ on the keyboard),
	// tap the title to play it now, ✕ to remove it (swipe left is a shortcut).
	import Icon from './Icon.svelte';
	import { player, type Track } from './player.svelte.js';
	import { Swipe } from './swipe.svelte.js';

	let { track }: { track: Track } = $props();

	const swipe = new Swipe({ threshold: 80, left: () => player.dequeue(track.key), exits: 'left' });

	const index = () => player.queue.findIndex((t) => t.key === track.key);

	// ---- drag ⠿: the row follows the finger and moves one place each time it
	// crosses half a row.
	let drag = $state<{ startY: number; dy: number; height: number } | null>(null);

	function grab(event: PointerEvent) {
		// The handle drags; the row must not swipe.
		event.stopPropagation();
		const handle = event.currentTarget as HTMLElement;
		handle.setPointerCapture(event.pointerId);
		drag = { startY: event.clientY, dy: 0, height: handle.closest('li')!.offsetHeight };
	}

	function dragMove(event: PointerEvent) {
		if (!drag) return;
		let dy = event.clientY - drag.startY;
		const i = index();
		const step = dy > drag.height / 2 && i < player.queue.length - 1 ? 1 : dy < -drag.height / 2 && i > 0 ? -1 : 0;
		if (step) {
			player.move(i, i + step);
			drag.startY += step * drag.height;
			dy -= step * drag.height;
		}
		drag.dy = dy;
	}

	function onkeydown(event: KeyboardEvent) {
		const step = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
		if (!step) return;
		event.preventDefault();
		const i = index();
		player.move(i, i + step);
	}

	let transform = $derived(
		drag ? `translateY(${drag.dy}px)` : swipe.dx ? `translateX(${swipe.dx}px)` : undefined
	);
</script>

<li class={{ dragging: drag }}>
	{#if swipe.dx}
		<div class={['behind', { armed: swipe.armed }]}>Togli</div>
	{/if}
	<div
		class={['content', { swiping: swipe.dragging, leaving: swipe.leaving }]}
		style:transform
		role="group"
		onpointerdown={swipe.onpointerdown}
		onpointermove={swipe.onpointermove}
		onpointerup={swipe.onpointerup}
		onpointercancel={swipe.onpointercancel}
		onclickcapture={swipe.onclickcapture}
	>
		<button
			class="icon-button grip"
			title="Trascina per spostare (o ↑ ↓)"
			{onkeydown}
			onpointerdown={grab}
			onpointermove={dragMove}
			onpointerup={() => (drag = null)}
			onpointercancel={() => (drag = null)}><Icon name="grip" size={16} /></button
		>
		<button class="title" onclick={() => player.start(track)} title="Ascolta ora">{track.title}</button>
		<button class="icon-button remove" onclick={() => player.dequeue(track.key)} title="Togli dalla coda"
			><Icon name="close" size={16} /></button
		>
	</div>
</li>

<style>
	/* The row slides over "Togli" when swiped, and follows the finger when
	   dragged by ⠿. */
	li {
		position: relative;
		margin-right: var(--edge);
		border-top: 1px solid var(--border);
	}

	li.dragging {
		z-index: 1;
	}

	.content {
		position: relative;
		display: flex;
		gap: 0.1rem;
		align-items: center;
		min-height: 2.5rem;
		background: var(--bg);
		touch-action: pan-y;
		transition: transform 0.2s ease;
	}

	/* Following the finger (or the handle): no delay. */
	.content.swiping,
	li.dragging .content {
		transition: none;
	}

	/* Out of the screen, accelerating: as long as EXIT_MS. */
	.content.leaving {
		transition: transform 0.16s ease-in;
	}

	li.dragging .content {
		box-shadow: 0 4px 14px rgb(0 0 0 / 0.2);
	}

	.grip {
		margin-left: var(--edge);
		color: var(--faint);
		cursor: grab;
		touch-action: none;
	}

	li.dragging .grip {
		cursor: grabbing;
	}

	.title {
		overflow: hidden;
		flex: 1;
		min-width: 0;
		padding: 0.45rem 0;
		border: none;
		border-radius: 0;
		background: none;
		color: var(--fg);
		font-size: 0.92rem;
		font-weight: 400;
		text-align: left;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	/* ✕ is always there; the swipe is a shortcut for it. */
	.remove {
		color: var(--muted);
	}

	.behind {
		position: absolute;
		inset: 0;
		display: flex;
		justify-content: flex-end;
		align-items: center;
		padding-right: 1rem;
		background: var(--surface);
		color: var(--muted);
		font-size: 0.85rem;
		font-weight: 600;
		transition:
			background-color 0.15s,
			color 0.15s;
	}

	.behind.armed {
		background: var(--danger);
		color: var(--on-accent);
	}
</style>
