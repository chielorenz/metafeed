<script lang="ts">
	// Bar at the bottom of every page while something is loaded or queued:
	// what plays, with back / play-pause / next. Tapping the title opens the
	// queue right above the bar, which stays with its controls (rows: see
	// QueueRow), and 🗑 to empty it.
	import { fade, fly } from 'svelte/transition';
	import { afterNavigate } from '$app/navigation';
	import Icon from './Icon.svelte';
	import QueueRow from './QueueRow.svelte';
	import { player } from './player.svelte.js';

	let open = $state(false);
	let barHeight = $state(0);

	// Closes by itself when there is nothing left, and when going elsewhere
	// (the tab bar stays usable under it).
	$effect(() => {
		if (!player.visible) open = false;
	});
	afterNavigate(() => (open = false));

	let note = $derived.by(() => {
		if (player.status === 'loading') return player.loadingLabel;
		if (player.status === 'error') return `Lettura non riuscita: ${player.error}`;
		return '';
	});

	// With nothing loaded, the bar shows the first in the queue: what ▶ plays.
	let shown = $derived(player.current?.title ?? player.queue[0]?.title ?? '');
</script>

<svelte:window onkeydown={(event) => open && event.key === 'Escape' && (open = false)} />

{#if player.visible}
	{#if open}
		<!-- The queue, above the bar; the backdrop and Esc close it. -->
		<div
			class="backdrop"
			role="presentation"
			onclick={() => (open = false)}
			transition:fade={{ duration: 160 }}
		></div>
		<div
			class="sheet"
			role="dialog"
			aria-label="Coda di ascolto"
			style:bottom="calc(var(--tabbar) + {barHeight}px)"
			transition:fly={{ y: 24, duration: 160 }}
		>
			<div class="head">
				<h2 class="label">Coda{player.queue.length ? ` (${player.queue.length})` : ''}</h2>
				<button class="icon-button" onclick={() => player.clear()} title="Ferma e svuota la coda"
					><Icon name="trash" size={18} /></button
				>
				<button class="icon-button" onclick={() => (open = false)} title="Chiudi"><Icon name="close" size={18} /></button>
			</div>
			<ol>
				{#if player.current}
					<!-- What plays now: first, highlighted, links to its page. -->
					<li class="now">
						<Icon name="play" size={12} />
						<a class="title" href={player.href} onclick={() => (open = false)}>{player.title}</a>
					</li>
				{/if}
				{#each player.queue as track (track.key)}
					<QueueRow {track} />
				{/each}
			</ol>
		</div>
	{/if}

	<div class="bar" role="region" aria-label="Lettore" bind:clientHeight={barHeight}>
		<button class="info" onclick={() => (open = !open)} aria-expanded={open} title={open ? 'Chiudi la coda' : 'Mostra la coda'}>
			<span class={['title', { waiting: !player.current }]}>{shown}</span>
			{#if note}<span class="sub">{note}</span>{/if}
		</button>
		<button class="icon-button toggle" onclick={() => (open = !open)} tabindex="-1" aria-hidden="true"
			><Icon name={open ? 'down' : 'up'} size={16} /></button
		>
		<div class="controls">
			<button
				class="icon-button"
				onclick={() => player.previous()}
				disabled={!player.current}
				title={player.history.length ? 'Precedente' : "Dall'inizio"}><Icon name="previous" size={18} /></button
			>
			<button
				class="icon-button main"
				onclick={() => player.toggle()}
				disabled={player.status === 'loading'}
				title={player.status === 'playing' ? 'Pausa' : 'Ascolta'}
				><Icon name={player.status === 'playing' ? 'pause' : 'play'} size={18} /></button
			>
			<button class="icon-button" onclick={() => player.next()} disabled={!player.queue.length} title="Successivo"
				><Icon name="next" size={18} /></button
			>
		</div>
	</div>
{/if}

<style>
	.bar {
		position: fixed;
		inset: auto 0 var(--tabbar);
		display: flex;
		gap: 0.4rem;
		align-items: center;
		padding: 0.45rem max(1.25rem, calc((100vw - 720px) / 2 + 1.25rem));
		border-top: 1px solid var(--border);
		background: var(--accent-soft);
		z-index: 15;
	}

	/* Title (and note) in the middle of the bar's height: the button is taller
	   than one line (the controls' height). */
	.info {
		display: grid;
		align-content: center;
		flex: 1;
		min-width: 0;
		padding: 0.2rem 0;
		border: none;
		border-radius: 0;
		background: none;
		font-weight: 400;
		text-align: left;
	}

	.info .title,
	.info .sub {
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.info .title {
		font-weight: 500;
	}

	.info .title.waiting {
		color: var(--muted);
	}

	.info .sub {
		color: var(--muted);
		font-size: 0.8rem;
	}

	.toggle {
		color: var(--muted);
	}

	.controls {
		display: flex;
		flex-shrink: 0;
		gap: 0.15rem;
		align-items: center;
	}

	.controls .main {
		width: 2.5rem;
		height: 2.5rem;
		border-radius: 8px;
		background: var(--accent);
		color: var(--on-accent);
	}

	button:disabled {
		opacity: 0.35;
	}

	/* Dims the page only: the player and the tab bar stay as they are, one
	   block at the bottom. */
	.backdrop {
		position: fixed;
		inset: 0 0 var(--tabbar);
		background: rgb(0 0 0 / 0.3);
		z-index: 13;
	}

	/* Right above the bar, as wide as the column. */
	.sheet {
		position: fixed;
		left: 50%;
		width: min(720px, 100%);
		max-height: 60vh;
		overflow-x: hidden;
		overflow-y: auto;
		transform: translateX(-50%);
		padding: 0.5rem 1.25rem 0.25rem;
		border-radius: 12px 12px 0 0;
		background: var(--bg);
		box-shadow: 0 -6px 24px rgb(0 0 0 / 0.2);
		z-index: 14;
	}

	.head {
		display: flex;
		gap: 0.15rem;
		align-items: center;
		margin-right: var(--edge);
	}

	.head .label {
		flex: 1;
	}

	ol {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	/* What plays now: highlighted, first in the list. */
	li.now {
		display: flex;
		gap: 0.5rem;
		align-items: center;
		min-height: 2.5rem;
		margin-right: var(--edge);
		border-top: 1px solid var(--border);
		color: var(--accent);
	}

	li.now .title {
		overflow: hidden;
		flex: 1;
		min-width: 0;
		padding: 0.45rem 0;
		color: var(--fg);
		font-size: 0.92rem;
		font-weight: 600;
		text-decoration: none;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
</style>
