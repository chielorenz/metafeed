<script lang="ts">
	// Listen button for a text. The reading is done by the app-wide player, so
	// it goes on after leaving the page.
	import { page } from '$app/state';
	import { player } from './player.svelte.js';
	import PlayerControls from './PlayerControls.svelte';

	let { text, title }: { text: string; title: string } = $props();
</script>

{#if text.trim()}
	<div class="speak">
		{#if player.has(text)}
			{#if player.status === 'error'}
				<button onclick={() => player.play(text, title, page.url.pathname)}>▶ Riprova</button>
				<span class="error">Lettura non riuscita: {player.error}</span>
			{:else}
				<PlayerControls />
			{/if}
		{:else}
			<button onclick={() => player.play(text, title, page.url.pathname)} title="Ascolta">▶ Ascolta</button>
		{/if}
	</div>
{/if}

<style>
	.speak {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
		align-items: center;
	}

	.error {
		font-size: 0.9rem;
	}
</style>
