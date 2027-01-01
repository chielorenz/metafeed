<script lang="ts">
	import { m } from '#lib/i18n/index.js';
	import Icon from './Icon.svelte';
	import { player } from './player.svelte.js';
	import type { Track } from './player-track.js';
	import type { Snippet } from 'svelte';

	let { track, actions }: { track: Track; actions?: Snippet } = $props();

	let current = $derived(player.isCurrent(track.key));
	let playing = $derived(current && player.status === 'playing');

	function listen() {
		if (current && player.active) player.toggle();
		else void player.start(track);
	}
</script>

<div class="speak">
	<div class="controls">
		<button class="primary" onclick={listen} disabled={current && player.status === 'loading'}>
			<Icon name={playing ? 'pause' : 'play'} size={16} />
			{playing ? m.player.pause : current && player.status === 'paused' ? m.player.resume : m.player.listen}
		</button>
		{@render actions?.()}
	</div>
	{#if current && player.notice}
		<span class={['note', { error: player.status === 'error' }]}>{player.notice}</span>
	{/if}
</div>

<style>
	.controls {
		display: flex;
		align-items: center;
		gap: var(--speak-gap, 0.4rem);
	}

	.primary {
		flex-shrink: 0;
		white-space: nowrap;
	}

	.note {
		display: block;
		margin-top: 0.4rem;
		color: var(--muted);
		font-size: var(--text-xs);
	}

	.note.error {
		color: var(--danger);
	}
</style>
