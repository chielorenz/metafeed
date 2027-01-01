<script lang="ts">
	import { m } from '#lib/i18n/index.js';
	import FoxLoader from './FoxLoader.svelte';
	import Icon from './Icon.svelte';
	import { player } from './player.svelte.js';

	let { height = $bindable(0), queueOpen, toggleQueue }:
		{ height?: number; queueOpen: boolean; toggleQueue: () => void } = $props();
	let complete = $derived(!player.current && player.queueComplete);
	let shown = $derived(player.current?.title ?? player.first?.title ?? (complete ? m.player.queueComplete : m.nav.queue));
	let playLabel = $derived(player.status === 'playing' ? m.player.pause : complete ? m.player.replayQueue : m.player.listen);
</script>

{#snippet trackInfo()}
	<span class={['title', 'truncate', { waiting: !player.current }]}>{shown}</span>
	{#if player.notice}<span class="sub truncate">{player.notice}</span>{/if}
{/snippet}

<div class="bar" role="region" aria-label={m.player.player} bind:offsetHeight={height}>
	<progress value={player.position ?? 0} max="1" aria-label={m.player.progress}
		aria-hidden={player.position === null}></progress>
	<div class="bar-content">
		{#if player.status === 'loading'}<FoxLoader size="2.25rem" />{/if}
		{#if player.current}
			<a class="info" href={player.current.href} data-sveltekit-preload-data="false">
				{@render trackInfo()}
			</a>
		{:else}
			<button class="info" aria-controls="listening-queue" aria-expanded={queueOpen} onclick={toggleQueue}>
				{@render trackInfo()}
			</button>
		{/if}
		<div class="controls">
			<button class="icon-button" aria-label={queueOpen ? m.player.closeQueue : m.player.openQueue}
				title={queueOpen ? m.player.closeQueue : m.player.openQueue}
				aria-controls="listening-queue" aria-expanded={queueOpen} onclick={toggleQueue}>
				<Icon name="playlist" />
			</button>
			<button class="icon-button" onclick={() => player.previous()} disabled={!player.current}
				title={m.player.previous} aria-label={m.player.previous}><Icon name="previous" /></button>
			<button
				class="icon-button primary"
				onclick={() => complete ? player.replayQueue() : player.toggle()}
				disabled={player.status === 'loading' || (!player.current && !player.first && !complete)}
				title={playLabel}
				aria-label={playLabel}
			><Icon name={player.status === 'playing' ? 'pause' : complete ? 'refresh' : 'play'} /></button>
			<button class="icon-button" onclick={() => player.next()} disabled={!player.hasNext}
				title={m.player.next} aria-label={m.player.next}><Icon name="next" /></button>
		</div>
	</div>
</div>

<style>
	.bar {
		position: relative;
		z-index: 1;
		min-width: 0;
		border-top: 1px solid var(--border);
		background: var(--accent-soft);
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
		font-size: var(--text-sm);
		font-weight: 400;
		text-align: left;
		text-decoration: none;
	}

	.info .title {
		font-weight: 500;
	}

	.info .title.waiting {
		color: var(--muted);
	}

	.info .sub {
		color: var(--muted);
		font-size: var(--text-xs);
	}

	.controls {
		display: flex;
		flex-shrink: 0;
		gap: 0.15rem;
		align-items: center;
	}

	progress {
		display: block;
		width: 100%;
		height: 4px;
		appearance: none;
		border: 0;
		background: var(--border);
	}

	progress::-webkit-progress-bar {
		background: var(--border);
	}

	progress::-webkit-progress-value {
		background: var(--accent);
	}

	progress::-moz-progress-bar {
		background: var(--accent);
	}
</style>
