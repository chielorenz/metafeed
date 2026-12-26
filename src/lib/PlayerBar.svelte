<script lang="ts">
	// Bar at the bottom of every page while something is being read, with a
	// link back to where the text comes from.
	import { player } from './player.svelte.js';
	import PlayerControls from './PlayerControls.svelte';
</script>

{#if player.active}
	<div class="bar" role="region" aria-label="In ascolto">
		<a href={player.href}>🔊 {player.title}</a>
		<div class="controls"><PlayerControls /></div>
	</div>
{/if}

<style>
	.bar {
		position: fixed;
		inset: auto 0 var(--tabbar) var(--sidebar);
		display: flex;
		gap: 0.6rem;
		align-items: center;
		justify-content: space-between;
		padding: 0.6rem max(1.25rem, calc((100vw - var(--sidebar) - 720px) / 2 + 1.25rem));
		border-top: 1px solid var(--border);
		background: var(--accent-soft);
		z-index: 10;
	}

	a {
		overflow: hidden;
		color: inherit;
		text-decoration: none;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.controls {
		display: flex;
		flex-shrink: 0;
		gap: 0.4rem;
	}
</style>
