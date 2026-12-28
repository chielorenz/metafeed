<script lang="ts">
	import { m } from '#lib/i18n/index.js';
	// The bottom bar opens the shared listening queue.
	import { fade, fly } from 'svelte/transition';
	import { afterNavigate } from '$app/navigation';
	import FoxLoader from './FoxLoader.svelte';
	import Icon from './Icon.svelte';
	import QueueRow from './QueueRow.svelte';
	import { player } from './player.svelte.js';

	let { height = $bindable(0) }: { height?: number } = $props();
	let open = $state(false);

	// Closes by itself when there is nothing left, and when going elsewhere
	// (the tab bar stays usable under it).
	$effect(() => {
		if (!player.visible) open = false;
	});
	afterNavigate(() => (open = false));

	// The server cannot know the player (it lives in localStorage): it always
	// renders the bar, and CSS hides it unless app.html found a saved player.
	let hydrated = $state(false);
	$effect(() => {
		hydrated = true;
	});

	let shown = $derived(player.current?.title ?? player.queue[0]?.title ?? '');
</script>

<svelte:window onkeydown={(event) => open && event.key === 'Escape' && (open = false)} />

{#snippet trackInfo()}
	<span class={['title', 'truncate', { waiting: !player.current }]}>{shown}</span>
	{#if player.notice}<span class="sub truncate">{player.notice}</span>{/if}
{/snippet}

{#if player.visible || !hydrated}
	{#if open}
		<!-- The queue, above the bar; the backdrop and Esc close it. -->
		<div
			class="backdrop"
			role="presentation"
			onclick={() => (open = false)}
			transition:fade={{ duration: 160 }}
		></div>
		<div
			id="listening-queue"
			class="sheet"
			role="dialog"
			aria-label={m.player.queueLabel}
			style:bottom="calc(var(--tabbar) + {height}px)"
			transition:fly={{ y: 24, duration: 160 }}
		>
			<div class="head">
				<h2 class="label">{m.player.queue}{player.queue.length ? ` (${player.queue.length})` : ''}</h2>
				<button class="icon-button" onclick={() => player.clear()} title={m.player.clear}
					><Icon name="trash" size={18} /></button
				>
			</div>
			<ol>
				{#each player.queueRows as track, index (track.key)}
					<QueueRow {track} {index} />
				{/each}
			</ol>
		</div>
	{/if}
	<div class={['bar', { prerendered: !hydrated }]} role="region" aria-label={m.player.player} bind:offsetHeight={height}>
		<div class="bar-content">
			{#if player.status === 'loading'}<FoxLoader size="2.25rem" />{/if}
			{#if player.current}
				<a class="info" href={player.current.href} title={m.player.openTrack} onclick={() => (open = false)}>
					{@render trackInfo()}
				</a>
			{:else}
				<button class="info" onclick={() => (open = !open)} aria-expanded={open} title={open ? m.player.closeQueue : m.player.openQueue}>
					{@render trackInfo()}
				</button>
			{/if}
			<button
				class="icon-button"
				onclick={() => (open = !open)}
				aria-expanded={open}
				aria-controls={open ? 'listening-queue' : undefined}
				title={open ? m.player.closeQueue : m.player.openQueue}
				aria-label={open ? m.player.closeQueue : m.player.openQueue}
			><Icon name={open ? 'down' : 'up'} size={16} /></button
			>
			<div class="controls">
				<button
					class="icon-button"
					onclick={() => player.previous()}
					disabled={!player.current}
					title={player.history.length ? m.player.previous : m.player.fromStart}><Icon name="previous" size={18} /></button
				>
				<button
					class="icon-button primary"
					onclick={() => player.toggle()}
					disabled={player.status === 'loading'}
					title={player.status === 'playing' ? m.player.pause : m.player.listen}
					><Icon name={player.status === 'playing' ? 'pause' : 'play'} size={18} /></button
				>
				<button class="icon-button" onclick={() => player.next()} disabled={!player.queue.length} title={m.player.next}
					><Icon name="next" size={18} /></button
				>
			</div>
		</div>
	</div>
{/if}

<style>
	.bar {
		position: fixed;
		inset: auto 0 var(--tabbar);
		border-top: 1px solid var(--border);
		background: var(--accent-soft);
		z-index: 15;
	}

	/* Before hydration: only where a player was saved, and without its
	   contents yet (they come from localStorage). */
	:global(:root:not([data-player])) .bar.prerendered {
		display: none;
	}

	.bar.prerendered .bar-content {
		visibility: hidden;
	}

	.bar-content {
		display: flex;
		gap: 0.4rem;
		align-items: center;
		max-width: var(--content-width);
		margin-inline: auto;
		padding: 0.45rem var(--content-inset);
	}

	/* Keep the title and playback status centered vertically beside the controls.
	   Both lines fit in the height of the buttons (2 × 1.2 lines of ~0.85rem), so
	   the bar keeps its height when the status appears (loading, errors). */
	.info {
		display: grid;
		align-content: center;
		flex: 1;
		min-width: 0;
		height: 2.25rem;
		padding: 0;
		line-height: 1.2;
		border: none;
		border-radius: 0;
		background: none;
		color: inherit;
		font-size: 0.9rem;
		font-weight: 400;
		text-align: left;
		text-decoration: none;
	}

	a.info:hover .title,
	a.info:focus-visible .title {
		text-decoration: underline;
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

	.controls {
		display: flex;
		flex-shrink: 0;
		gap: 0.15rem;
		align-items: center;
		margin-inline-end: var(--edge);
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
		width: min(var(--content-width), 100%);
		max-height: 60vh;
		overflow-x: hidden;
		overflow-y: auto;
		transform: translateX(-50%);
		padding: 0.5rem var(--content-inset) 0.25rem;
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
</style>
