<script lang="ts">
	import { m } from '#lib/i18n/index.js';
	import type { Snippet } from 'svelte';
	import { listUrl, type ListQuery } from './articles.js';
	import Icon from './Icon.svelte';

	let { query, feedCount, tools }: { query: ListQuery; feedCount: number; tools?: Snippet } = $props();
	const number = new Intl.NumberFormat(m.locale);
</script>

<nav class="bar" aria-label={m.feed.status}>
	<a class="tab" href={listUrl(query, { status: 'inbox', readyOnly: false })}
		aria-current={query.status === 'inbox' && !query.readyOnly ? 'page' : undefined}>
		{m.feed.inbox}
		<span class="count">{number.format(feedCount)}</span>
	</a>
	<a class="tab archived" href={listUrl(query, { status: 'done' })}
		aria-current={query.status === 'done' ? 'page' : undefined}
		aria-label={m.feed.archivedTab} title={m.feed.archivedTab}><Icon name="archive" /></a>
	{#if tools}
		<div class="tools">{@render tools()}</div>
	{/if}
</nav>

<style>
	.bar {
		display: flex;
		gap: 0.4rem;
		align-items: center;
		min-height: 2.75rem;
		border-bottom: 1px solid var(--border);
	}

	.tab {
		display: inline-flex;
		gap: 0.45rem;
		align-items: center;
		align-self: stretch;
		margin-block-end: -1px;
		padding: 0.35rem 0.6rem;
		border-bottom: 2px solid transparent;
		color: var(--fg);
		font-size: var(--text-sm);
		font-weight: 500;
		text-decoration: none;
	}

	.tab[aria-current='page'] {
		border-bottom-color: var(--accent);
	}

	.archived {
		justify-content: center;
		min-inline-size: 2.25rem;
		margin-inline-start: auto;
		padding-inline: 0;
	}

	/* Grey like the icon buttons beside it; dark when chosen or hovered. */
	.archived:not([aria-current='page']) {
		color: var(--muted);
	}

	@media (hover: hover) {
		.archived:hover {
			color: var(--fg);
		}
	}

	.tools {
		display: flex;
		align-items: center;
	}

	.count {
		min-width: 1.5rem;
		padding: 0.1rem 0.42rem;
		border-radius: 999px;
		background: color-mix(in srgb, var(--accent) 12%, var(--accent-soft));
		color: var(--accent);
		font-size: var(--text-2xs);
		font-weight: 600;
		font-variant-numeric: tabular-nums;
		text-align: center;
	}
</style>
