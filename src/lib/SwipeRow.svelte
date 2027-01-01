<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon from './Icon.svelte';
	import { EXIT_MS, type Swipe } from './swipe.svelte.js';

	let { swipe, label, left, leftIcon = 'archive', right, children }: {
		swipe: Swipe;
		label: string;
		left: string;
		leftIcon?: 'archive' | 'unqueue';
		right?: string;
		children: Snippet;
	} = $props();
</script>

<div class="swipe">
	{#if swipe.dx}
		<div class={['hint', swipe.dx < 0 ? 'left' : 'right', { armed: swipe.armed }]} aria-hidden="true">
			{#if swipe.dx < 0}
				<span>{left}</span>
				<Icon name={leftIcon} />
			{:else}
				<Icon name="sparkle" />
				<span>{right}</span>
			{/if}
		</div>
	{/if}
	<div class={['surface', { dragging: swipe.dragging, leaving: swipe.leaving }]}
		style:transform={swipe.dx ? `translateX(${swipe.dx}px)` : undefined}
		style:--swipe-exit={`${EXIT_MS}ms`}
		role="group" aria-label={label}
		onpointerdown={swipe.onpointerdown}
		onpointermove={swipe.onpointermove}
		onpointerup={swipe.onpointerup}
		onpointercancel={swipe.onpointercancel}
		onclickcapture={swipe.onclickcapture}>
		{@render children()}
	</div>
</div>

<style>
	.swipe {
		position: relative;
		overflow: clip;
	}

	.hint {
		position: absolute;
		inset: 0;
		display: flex;
		gap: 0.5rem;
		align-items: center;
		padding-inline: 1.25rem;
		background: var(--surface);
		color: var(--muted);
		font-weight: 600;
		transition: background-color 0.15s, color 0.15s;
	}

	.hint.left {
		justify-content: flex-end;
	}

	.hint.armed {
		color: var(--on-accent);
	}

	.hint.armed.left {
		background: var(--success);
	}

	.hint.armed.right {
		background: var(--accent);
	}

	.hint :global(svg) {
		transition: transform 0.15s;
	}

	.hint.armed :global(svg) {
		transform: scale(1.2);
	}

	.surface {
		position: relative;
		touch-action: pan-y;
		transition: transform 0.25s ease;
	}

	.surface.dragging {
		transition: none;
	}

	.surface.leaving {
		transition: transform var(--swipe-exit) ease-in;
	}

	@media (prefers-reduced-motion: reduce) {
		.hint, .hint :global(svg), .surface, .surface.leaving {
			transition: none;
		}
	}
</style>
