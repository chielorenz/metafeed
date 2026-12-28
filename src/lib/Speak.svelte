<script lang="ts">
	import { m } from '#lib/i18n/index.js';
	// Listen to a text, now (▶, then ⏸ while it plays) or later (queue): quiet
	// grey actions that turn accent when on, like the icons on the list cards. The reading is done by the
	// app-wide player, whose bar has the other controls, so it goes on after
	// leaving the page. `key` identifies the text in the player: an article
	// summary uses its page (as on the card), so it is the same track everywhere.
	import { page } from '$app/state';
	import Icon from './Icon.svelte';
	import { player } from './player.svelte.js';
	import { textTrack } from './player-track.js';

	let {
		text,
		title,
		key = text,
		prominent = false
	}: {
		text: string;
		title: string;
		key?: string;
		prominent?: boolean;
	} = $props();

	const track = () => textTrack({ key, title, href: page.url.pathname, text });

	let current = $derived(player.isCurrent(key));
	let playing = $derived(current && player.status === 'playing');
	let queued = $derived(player.isQueued(key));

	function listen() {
		if (current && player.active) player.toggle();
		else void player.start(track());
	}

	let note = $derived(current ? player.notice : '');
</script>

{#if text.trim()}
	<div class={['speak', { prominent }]}>
		<button
			class={[prominent ? 'primary' : 'ghost', { on: current && player.active }]}
			onclick={listen}
			disabled={current && player.status === 'loading'}
			><Icon name={playing ? 'pause' : 'play'} size={prominent ? 16 : 14} />
			{playing ? (prominent ? m.player.pause : m.player.listening) : current && player.status === 'paused' ? m.player.resume : m.player.listen}</button
		>
		{#if prominent || !current}
			<button
				class={['ghost', { on: queued }]}
				onclick={() => (queued ? player.dequeue(key) : player.enqueue(track()))}
				disabled={current}
				aria-pressed={prominent ? queued : undefined}
				title={queued ? m.player.dequeue : m.player.listenLater}
				><Icon name={queued ? 'queued' : 'queue'} size={16} />
				{prominent && !queued ? m.player.addToQueue : m.player.queued}</button
			>
		{/if}
		{#if !prominent && note}
			<span class={['note', { error: player.status === 'error' }]}>{note}</span>
		{/if}
	</div>
{/if}

<style>
	.speak {
		display: flex;
		gap: 0.25rem;
		/* The first icon lines up with the text above and below. */
		margin-left: var(--edge);
		align-items: center;
		min-height: 2rem;
	}

	.speak.prominent {
		flex-wrap: wrap;
		gap: 0.4rem;
		margin-left: 0;
	}

	.prominent button {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		min-height: 2.75rem;
		padding: 0.45rem 0.75rem;
	}

	.note {
		color: var(--muted);
		font-size: 0.85rem;
	}

	.note.error {
		color: var(--danger);
	}
</style>
