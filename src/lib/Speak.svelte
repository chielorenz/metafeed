<script lang="ts">
	// Listen to a text, now (▶, then ⏸ while it plays) or later (queue): quiet
	// grey actions that turn accent when on, like the icons on the list cards. The reading is done by the
	// app-wide player, whose bar has the other controls, so it goes on after
	// leaving the page. `key` identifies the text in the player: an article
	// summary uses its page (as on the card), so it is the same track everywhere.
	import { page } from '$app/state';
	import Icon from './Icon.svelte';
	import { player, type Track } from './player.svelte.js';

	let {
		text,
		title,
		key = text,
		compact = false
	}: {
		text: string;
		title: string;
		key?: string;
		// Icons only (e.g. in a toolbar); the player bar shows loading and errors.
		compact?: boolean;
	} = $props();

	const track = (): Track => ({ key, title, href: page.url.pathname, text: async () => text });

	let current = $derived(player.isCurrent(key));
	let playing = $derived(current && player.status === 'playing');
	let queued = $derived(player.isQueued(key));

	function listen() {
		if (current && player.active) player.toggle();
		else void player.start(track());
	}

	let note = $derived(
		!current ? '' : player.status === 'error' ? `Lettura non riuscita: ${player.error}` : player.loadingLabel
	);
</script>

{#if text.trim()}
	{#if compact}
		<button
			class={['icon-button', { on: current && player.active }]}
			onclick={listen}
			disabled={current && player.status === 'loading'}
			title={playing ? 'Pausa' : current && player.status === 'paused' ? 'Riprendi' : 'Ascolta'}
			><Icon name={playing ? 'pause' : 'play'} size={16} /></button
		>
		<!-- Kept in place while playing (disabled), so the icons do not shift. -->
		<button
			class={['icon-button', { on: queued }]}
			onclick={() => (queued ? player.dequeue(key) : player.enqueue(track()))}
			disabled={current}
			title={queued ? 'Togli dalla coda' : 'Ascolta dopo (aggiungi alla coda)'}
			><Icon name={queued ? 'queued' : 'queue'} size={18} /></button
		>
	{:else}
		<div class="speak">
			<button
				class={['ghost', { on: current && player.active }]}
				onclick={listen}
				disabled={current && player.status === 'loading'}
				><Icon name={playing ? 'pause' : 'play'} size={14} />
				{playing ? 'In ascolto' : current && player.status === 'paused' ? 'Riprendi' : 'Ascolta'}</button
			>
			{#if !current}
				<button
					class={['ghost', { on: queued }]}
					onclick={() => (queued ? player.dequeue(key) : player.enqueue(track()))}
					title={queued ? 'Togli dalla coda' : 'Ascolta dopo'}
					><Icon name={queued ? 'queued' : 'queue'} size={16} /> In coda</button
				>
			{/if}
			{#if note}<span class={['note', { error: player.status === 'error' }]}>{note}</span>{/if}
		</div>
	{/if}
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

	.note {
		color: var(--muted);
		font-size: 0.85rem;
	}

	.note.error {
		color: var(--danger);
	}
</style>
