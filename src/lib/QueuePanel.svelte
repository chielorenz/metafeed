<script lang="ts">
	import { tick } from 'svelte';
	import { invalidate } from '$app/navigation';
	import { m } from '#lib/i18n/index.js';
	import { listRows, type QueueEntry } from './articles.js';
	import { atTime } from './dates.js';
	import Icon from './Icon.svelte';
	import MovedRows from './MovedRows.svelte';
	import { player } from './player.svelte.js';
	import { queue } from './queue.svelte.js';
	import { Reorder } from './reorder.svelte.js';
	import SwipeRow from './SwipeRow.svelte';
	import { Swipe } from './swipe.svelte.js';

	let { entries, opened = $bindable(false) }: { entries: QueueEntry[]; opened?: boolean } = $props();
	let panel: HTMLElement | undefined = $state();
	let opener: HTMLElement | null = null;

	export async function open() {
		if (opened) return;
		opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		opened = true;
		await tick();
		if (opened) panel?.querySelector<HTMLButtonElement>('.dismiss')?.focus({ preventScroll: true });
	}

	export function close(restoreFocus = true) {
		if (!opened) return;
		const returnTo = restoreFocus && panel?.contains(document.activeElement) ? opener : null;
		opened = false;
		opener = null;
		ghosts = [];
		for (const reorder of reorders.values()) reorder.stop();
		reorders.clear();
		swipes.clear();
		if (returnTo) void tick().then(() => {
			if (!opened) returnTo.focus({ preventScroll: true });
		});
	}

	function onkeydown(event: KeyboardEvent) {
		if (!opened || event.key !== 'Escape' || event.defaultPrevented) return;
		event.preventDefault();
		close();
	}

	// Each card's ⠿, by key: it follows the card when the order changes.
	const reorders = new Map<string, Reorder>();
	function reorderFor(key: string) {
		let reorder = reorders.get(key);
		if (!reorder) {
			reorder = new Reorder({
				index: () => entries.findIndex((entry) => entry.key === key),
				length: () => entries.length,
				move: (from, to) => queue.move(from, to)
			});
			reorders.set(key, reorder);
		}
		return reorder;
	}

	function listenFor(entry: QueueEntry) {
		const current = player.isCurrent(entry.key);
		return {
			current,
			playing: current && player.status === 'playing',
			loading: current && player.status === 'loading',
			onplay: () => (current && player.active ? player.toggle() : player.start(queue.track(entry)))
		};
	}

	const swipes = new Map<string, Swipe>();
	function swipeFor(key: string) {
		let swipe = swipes.get(key);
		if (!swipe) {
			swipe = new Swipe({
				threshold: 90,
				left: () => {
					const entry = entries.find((item) => item.key === key);
					if (entry) void removeTrack(entry);
				},
				exits: 'left'
			});
			swipes.set(key, swipe);
		}
		return swipe;
	}

	let ghosts = $state<{ entry: QueueEntry; slot: number }[]>([]);
	const removing = new Set<string>();

	let shown = $derived.by(() => {
		const list = entries.map((entry) => ({ entry, moved: false }));
		const keys = new Set(entries.map((entry) => entry.key));
		for (const ghost of [...ghosts].sort((a, b) => a.slot - b.slot)) {
			if (!keys.has(ghost.entry.key)) list.splice(Math.min(ghost.slot, list.length), 0, { entry: ghost.entry, moved: true });
		}
		return list;
	});
	// Consecutive archived or removed tracks share an undo row.
	let rows = $derived(listRows(shown, (item) => item.moved));
	type Row = (typeof rows)[number];
	const movedIn = (row: Row) => ghosts.filter((g) => row.items.some((item) => item.entry.key === g.entry.key));
	const rowKey = (row: Row) => (row.moved ? `moved-${movedIn(row)[0]?.entry.key ?? row.items[0].entry.key}` : row.items[0].entry.key);
	const titleOf = (entry: QueueEntry) => ('article' in entry ? entry.article.title : m.nav.recap);

	async function removeTrack(entry: QueueEntry) {
		if (removing.has(entry.key)) return;
		removing.add(entry.key);
		const focusedRow = panel?.querySelector(':focus')?.closest('li');
		const slot = shown.findIndex((item) => !item.moved && item.entry.key === entry.key);
		if (opened && slot >= 0) ghosts = [...ghosts, { entry, slot }];
		try {
			const saved = 'article' in entry
				? await queue.archive(entry.article.id)
				: await queue.changeRecap('remove');
			if (!saved) {
				ghosts = ghosts.filter((ghost) => ghost.entry.key !== entry.key);
				return;
			}
			if (opened && focusedRow?.dataset.key === entry.key && document.activeElement === document.body) {
				panel?.querySelector<HTMLButtonElement>('.dismiss')?.focus({ preventScroll: true });
			}
			if ('article' in entry) await invalidate('metafeed:content');
		} finally {
			removing.delete(entry.key);
		}
	}

	async function undo(key: string) {
		const ghost = ghosts.find((g) => g.entry.key === key);
		if (!ghost) return;
		const index = shown.slice(0, ghost.slot).filter((item) => !item.moved).length;
		if (!await queue.restore(ghost.entry, index)) return;
		ghosts = ghosts.filter((g) => g.entry.key !== key);
		if ('article' in ghost.entry) await invalidate('metafeed:content');
	}
</script>

<svelte:window {onkeydown} />

{#if opened}
	<section id="listening-queue" class="queue-panel" aria-labelledby="queue-title" bind:this={panel}>
		<header>
			<h2 id="queue-title">{m.nav.queue}</h2>
			<button class="icon-button dismiss" aria-label={m.player.closeQueue} title={m.player.closeQueue}
				onclick={() => close()}><Icon name="down" /></button>
		</header>

		<div class="tracks">
			{#if queue.error}
				<p class="notice error" role="alert">{queue.error}</p>
			{/if}
			{#if entries.length === 0}
				<p class="notice">{m.player.emptyQueue}</p>
			{/if}

			{#if rows.length > 0}
				<ul class="track-list">
					{#each rows as row (rowKey(row))}
						<li data-key={row.moved ? undefined : row.items[0].entry.key}>
							{#if row.moved}
								<MovedRows
									items={row.items.map(({ entry }) => ({ key: entry.key, what: 'article' in entry ? m.feed.archivedOne : m.feed.recapRemoved, title: titleOf(entry) }))}
									last={movedIn(row).at(-1)?.entry.key ?? row.items[0].entry.key}
									label={row.items.every(({ entry }) => 'article' in entry) ? m.feed.movedOut(row.items.length) : m.feed.moved(row.items.length)}
									onundo={undo}
								/>
							{:else}
								{const entry = $derived(row.items[0].entry)}
								{const title = $derived(titleOf(entry))}
								{const listen = $derived(listenFor(entry))}
								{const reorder = $derived(reorderFor(entry.key))}
								{const swipe = $derived(swipeFor(entry.key))}
								{const actionLabel = $derived('article' in entry ? m.card.archive : m.player.removeFromQueue)}
								{const actionIcon = $derived('article' in entry ? 'archive' : 'unqueue')}
								<div class={['track-swipe', { lifted: reorder.dragging }]}
									style:transform={reorder.dragging ? `translateY(${reorder.dy}px)` : undefined}>
									<SwipeRow {swipe} label={title} left={'article' in entry ? m.card.archive : m.player.remove} leftIcon={actionIcon}>
										<div class={['track', { current: listen.current }]}>
											<button class="icon-button grip" title={m.player.drag} aria-label={m.player.drag}
												onkeydown={reorder.onkeydown} onpointerdown={reorder.onpointerdown}><Icon name="grip" /></button>
											<!-- The row plays (or pauses) the track; the book opens its page. -->
											<button class="track-info" title={listen.playing ? m.player.pause : m.player.playFromHere}
												aria-current={listen.current ? 'true' : undefined} disabled={listen.loading} onclick={listen.onplay}>
												<span class="track-title truncate">
													{#if listen.current}<Icon name={listen.playing ? 'pause' : 'play'} size={12} />{/if}
													{title}
												</span>
												<span class="meta truncate">
													{'article' in entry ? entry.article.source : entry.recap.generatedAt ? atTime(entry.recap.generatedAt) : m.nav.recap}
												</span>
											</button>
											<a class="icon-button" href={entry.key} title={m.card.openInApp} aria-label={m.card.openInApp}
												data-sveltekit-preload-data="false" draggable="false" onclick={() => close(false)}><Icon name="book" /></a>
											<button class="icon-button" title={actionLabel} aria-label={actionLabel}
												onclick={() => removeTrack(entry)}><Icon name={actionIcon} /></button>
										</div>
									</SwipeRow>
								</div>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}
		</div>
	</section>
{/if}

<style>
	.queue-panel {
		--queue-inset: clamp(0.65rem, 3vw, 1rem);
		display: flex;
		flex-direction: column;
		/* As wide as the page's column, so nothing of it shows beside the panel. */
		width: min(100%, var(--content-width));
		min-width: 0;
		max-height: min(66dvh, 37rem);
		margin-inline: auto;
		border: 1px solid var(--border);
		border-bottom: 0;
		border-radius: 1rem 1rem 0 0;
		background: var(--surface);
		color: var(--fg);
		box-shadow: 0 -12px 40px rgb(0 0 0 / 0.14);
		overflow: clip;
		animation: rise 200ms ease-out;
	}

	@keyframes rise {
		from { transform: translateY(100%); }
		to { transform: translateY(0); }
	}

	@media (prefers-reduced-motion: reduce) {
		.queue-panel { animation: none; }
	}

	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		padding: 0.35rem var(--queue-inset) 0.35rem calc(var(--queue-inset) + 0.35rem);
		border-bottom: 1px solid var(--border);
	}

	h2 {
		margin: 0;
		font-size: var(--text-lg);
	}

	.tracks {
		min-height: 0;
		min-width: 0;
		overflow-x: hidden;
		overflow-y: auto;
		overscroll-behavior: contain;
		touch-action: pan-y;
	}

	.notice {
		padding: 0.6rem;
		text-align: center;
	}

	.track-list {
		position: relative;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.track-list > li + li {
		border-top: 1px solid var(--border);
	}

	.track {
		position: relative;
		display: grid;
		grid-template-columns: 2.25rem minmax(0, 1fr) 2.25rem 2.25rem;
		align-items: center;
		gap: 0.25rem;
		min-height: 3.25rem;
		padding: 0.2rem var(--queue-inset);
		background: var(--surface);
	}

	.track.current {
		background: var(--accent-soft);
	}

	.track-swipe.lifted {
		position: relative;
		z-index: 1;
		box-shadow: 0 3px 14px rgb(0 0 0 / 0.16);
	}

	/* A button that looks like the two lines of text. */
	.track-info {
		display: grid;
		align-content: center;
		gap: 0.12rem;
		min-width: 0;
		align-self: stretch;
		padding: 0;
		border: none;
		border-radius: 0;
		background: none;
		color: inherit;
		font-weight: 400;
		text-align: left;
	}

	.track-info[aria-current] .track-title {
		color: var(--accent);
	}

	.track-title :global(svg) {
		display: inline;
		margin-inline-end: 0.2rem;
		vertical-align: -0.05em;
	}

	.track-title {
		color: var(--fg);
		font-size: var(--text-sm);
		font-weight: 500;
		line-height: 1.25;
		text-decoration: none;
	}

	.meta {
		color: var(--muted);
		font-size: var(--text-xs);
	}

	.grip {
		cursor: grab;
		touch-action: none;
	}

</style>
