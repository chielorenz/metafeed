<script lang="ts">
	// A row of the listening queue: drag ⠿ to move it (or ↑ ↓ on the keyboard),
	// tap the title to play it now, ✕ to remove it (swipe left is a shortcut).
	import { onDestroy, tick } from 'svelte';
	import Icon from './Icon.svelte';
	import { player } from './player.svelte.js';
	import type { Track } from './player-track.js';
	import { Swipe } from './swipe.svelte.js';

	let { track, index }: { track: Track; index: number } = $props();
	let current = $derived(player.isCurrent(track.key));
	let length = $derived(player.queue.length + (player.current ? 1 : 0));
	let articleLink: HTMLAnchorElement | undefined = $state();

	const remove = () => player.dequeue(track.key);
	const swipe = new Swipe({ threshold: 80, left: remove, exits: 'left' });

	// ---- drag ⠿: the row follows the finger and moves one place each time it
	// crosses half a row.
	let drag = $state<{ pointerId: number; startY: number; dy: number; height: number } | null>(null);
	let dragListeners: AbortController | undefined;

	function grab(event: PointerEvent) {
		if (drag || event.button !== 0) return;
		// The handle drags; the row must not swipe.
		event.stopPropagation();
		const handle = event.currentTarget as HTMLElement;
		handle.setPointerCapture(event.pointerId);
		drag = { pointerId: event.pointerId, startY: event.clientY, dy: 0, height: handle.closest('li')!.offsetHeight };
		// Moving a keyed row can release capture. Keep following the pointer across the reorder.
		const { signal } = (dragListeners = new AbortController());
		window.addEventListener('pointermove', dragMove, { signal });
		window.addEventListener('pointerup', release, { signal });
		window.addEventListener('pointercancel', release, { signal });
		window.addEventListener('blur', finishDrag, { signal });
	}

	function dragMove(event: PointerEvent) {
		if (!drag || drag.pointerId !== event.pointerId) return;
		let dy = event.clientY - drag.startY;
		const step = dy > drag.height / 2 && index < length - 1 ? 1 : dy < -drag.height / 2 && index > 0 ? -1 : 0;
		if (step) {
			player.move(index, index + step);
			drag.startY += step * drag.height;
			dy -= step * drag.height;
		}
		drag.dy = dy;
	}

	function release(event: PointerEvent) {
		if (drag?.pointerId === event.pointerId) finishDrag();
	}

	function finishDrag() {
		dragListeners?.abort();
		dragListeners = undefined;
		drag = null;
	}

	onDestroy(finishDrag);

	async function onkeydown(event: KeyboardEvent) {
		const step = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
		if (!step) return;
		event.preventDefault();
		if (index + step < 0 || index + step >= length) return;
		const handle = event.currentTarget as HTMLButtonElement;
		player.move(index, index + step);
		await tick();
		if (document.activeElement === document.body) handle.focus();
	}

	async function play(event: MouseEvent) {
		const focused = document.activeElement === event.currentTarget;
		void player.start(track);
		if (focused) {
			await tick();
			articleLink?.focus({ preventScroll: true });
		}
	}

	let transform = $derived(
		drag ? `translateY(${drag.dy}px)` : swipe.dx ? `translateX(${swipe.dx}px)` : undefined
	);
</script>

<li class={{ dragging: drag, current }} aria-current={current ? 'true' : undefined}>
	{#if !current && swipe.dx}
		<div class={['behind', { armed: swipe.armed }]}>Togli</div>
	{/if}
	<div
		class={['content', { swiping: swipe.dragging, leaving: swipe.leaving }]}
		style:transform={current ? undefined : transform}
		role="group"
		onpointerdown={current ? undefined : swipe.onpointerdown}
		onpointermove={swipe.onpointermove}
		onpointerup={swipe.onpointerup}
		onpointercancel={swipe.onpointercancel}
		onclickcapture={swipe.onclickcapture}
	>
		{#if current}
			<span class="icon-button playing on" aria-hidden="true"><Icon name="play" /></span>
			<a class="title" href={track.href} bind:this={articleLink} title="Apri la pagina del brano">{track.title}</a>
		{:else}
			<button
				class="icon-button grip"
				title="Trascina per spostare (o ↑ ↓)"
				{onkeydown}
				onpointerdown={grab}><Icon name="grip" /></button
			>
			<button class="title" onclick={play} title="Ascolta ora">{track.title}</button>
			<button class="icon-button" onclick={remove} title="Togli dalla coda"
				><Icon name="close" /></button
			>
		{/if}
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

	.grip,
	.playing {
		margin-left: var(--edge);
	}

	.grip {
		cursor: grab;
		touch-action: none;
	}

	.playing {
		pointer-events: none;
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
		text-decoration: none;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.current .title {
		color: var(--accent);
		font-weight: 600;
	}

	a.title:hover {
		text-decoration: underline;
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
