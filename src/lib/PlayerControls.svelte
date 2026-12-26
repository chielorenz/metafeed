<script lang="ts">
	// Pause/resume/stop buttons of the player, for the text it is reading.
	import { player } from './player.svelte.js';
</script>

{#if player.status === 'playing'}
	<button onclick={() => player.pause()} title="Pausa">⏸ Pausa</button>
{:else if player.status === 'paused'}
	<button onclick={() => player.resume()} title="Riprendi">▶ Riprendi</button>
{:else if player.status === 'loading'}
	<button disabled>
		{player.progress === null ? 'Preparo la voce…' : `Scarico la voce… ${Math.round(player.progress * 100)}%`}
	</button>
{/if}
{#if player.active}
	<button onclick={() => player.stop()} title="Stop">■</button>
{/if}
