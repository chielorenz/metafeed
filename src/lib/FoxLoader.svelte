<script lang="ts">
	// The running fox, for the waits worth a look: preparing the recap, a summary
	// being written, the voice loading. Decorative (the text next to it says what
	// is going on) and hidden with reduced motion. The animation is 240×218 px,
	// so up to 120 px it stays sharp on a 2× screen.
	// children: what to show instead with reduced motion (e.g. an icon).
	import type { Snippet } from 'svelte';

	let { size = '3rem', children }: { size?: string; children?: Snippet } = $props();
</script>

<span class="fox-loader" style:--fox-size={size} aria-hidden="true"></span>
{#if children}<span class="fox-still">{@render children()}</span>{/if}

<style>
	.fox-loader {
		display: none;
	}

	.fox-still {
		display: contents;
	}

	@media (prefers-reduced-motion: no-preference) {
		.fox-still {
			display: none;
		}

		.fox-loader {
			display: block;
			flex-shrink: 0;
			inline-size: var(--fox-size);
			aspect-ratio: 240 / 218;
			background: url('/volpe-loader.webp') center / contain no-repeat;
		}
	}
</style>
