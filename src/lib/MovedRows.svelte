<script lang="ts" generics="Key extends string | number">
	import { m } from '#lib/i18n/index.js';
	// What was moved out of a list (archived, summarized, back in the feed)
	// stays in its place as a thin row with "Undo", until the list is loaded
	// again. Several moved one after the other share one row, "N archived ·
	// title of the last one · Undo", the same height however many, which opens
	// to show them one by one. The same in the feed and in Summaries.
	import { fade } from 'svelte/transition';
	import Icon from './Icon.svelte';

	let {
		items,
		last,
		label,
		start = 0,
		selected = -1,
		onundo
	}: {
		// In list order: what each one became ("Archived") and its title.
		items: { key: Key; what: string; title: string }[];
		// The one moved last (Undo on the closed row puts it back).
		last: Key;
		// The group's label: "N archived".
		label: string;
		// Where the first one is in the list, and the selected one (keyboard).
		start?: number;
		selected?: number;
		onundo: (key: Key) => void;
	} = $props();

	let open = $state(false);
	let lastItem = $derived(items.find((item) => item.key === last) ?? items.at(-1)!);
	let inside = $derived(selected >= start && selected < start + items.length);
</script>

{#if items.length > 1 && !open}
	<div class={['moved', { selected: inside }]} data-index={start} in:fade={{ duration: 150 }}>
		<button class="what count" onclick={() => (open = true)} aria-expanded="false" title={m.feed.showThem}>
			{label} <Icon name="down" size={14} />
		</button>
		<span class="which truncate">{lastItem.title}</span>
		<button class="link undo" onclick={() => onundo(lastItem.key)} title={m.feed.undoLast}>{m.feed.undo}</button>
	</div>
{:else}
	{#if items.length > 1}
		<div class="moved">
			<button class="what count" onclick={() => (open = false)} aria-expanded="true" title={m.feed.groupThem}>
				{label} <Icon name="up" size={14} />
			</button>
		</div>
	{/if}
	{#each items as item, i (item.key)}
		<div class={['moved', { selected: start + i === selected }]} data-index={start + i} in:fade={{ duration: 150 }}>
			<span class="what">{item.what}</span>
			<span class="which truncate">{item.title}</span>
			<button class="link undo" onclick={() => onundo(item.key)}>{m.feed.undo}</button>
		</div>
	{/each}
{/if}

<style>
	.moved {
		display: flex;
		gap: 0.6rem;
		align-items: center;
		padding: 0.35rem 1.25rem;
		color: var(--muted);
		font-size: var(--text-sm);
		scroll-margin-bottom: calc(var(--tabbar) + var(--player-height));
	}

	.moved.selected {
		box-shadow: inset 3px 0 0 var(--accent);
	}

	.what {
		flex-shrink: 0;
		color: var(--fg);
		font-weight: 500;
	}

	.which {
		flex: 1;
		min-width: 0;
	}

	/* Some room around "Undo" to tap it. */
	.undo {
		flex-shrink: 0;
		padding: 0.3rem 0.6rem;
	}

	/* "N archived ▾": opens or closes the group. */
	.count {
		display: inline-flex;
		flex-shrink: 0;
		gap: 0.25rem;
		align-items: center;
		min-height: 0;
		padding: 0.3rem 0;
		border: none;
		background: none;
		color: var(--fg);
		font-size: inherit;
	}
</style>
