<script lang="ts">
	import { m } from '#lib/i18n/index.js';
	import { enhance } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import { listUrl } from '#lib/articles.js';
	import ArticleLinks from '#lib/ArticleLinks.svelte';
	import { timeAgo } from '#lib/dates.js';
	import FoxLoader from '#lib/FoxLoader.svelte';
	import Icon from '#lib/Icon.svelte';
	import { summaryTrack } from '#lib/player-track.js';
	import { pollWhileVisible } from '#lib/poll.js';
	import { queue } from '#lib/queue.svelte.js';
	import Speak from '#lib/Speak.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let article = $derived(data.article);
	let summary = $derived(data.summary);
	let brokenImage = $state<string | null>(null);
	let waiting = $derived(article.summary_status === 'pending');
	let summaryFailed = $derived(article.summary_status === 'failed');
	let archiveLabel = $derived(article.status === 'done' ? m.card.unarchive : m.card.archive);
	let summaryLabel = $derived(summaryFailed ? m.article.retry : m.card.summarize);
	let sourceUrl = $derived(
		listUrl({ status: article.status === 'done' ? 'done' : 'inbox', q: null, source: article.source_id })
	);
	let track = $derived(summaryTrack(article));

	// The queue changes with the article (asked for, archived): the player's list follows.
	const thenQueue = () => async ({ update }: { update: () => Promise<void> }) => {
		await update();
		await queue.load().catch(() => {});
	};

	// While the LLM works, reload the page data every few seconds.
	$effect(() => {
		if (waiting) return pollWhileVisible(3000, () => refreshAll());
	});
</script>

<svelte:head>
	<title>{article.title} · Metafeed</title>
</svelte:head>

<article>
	<header class="article-header">
		<div class="intro">
			<p class="meta">
				<a href={sourceUrl} title={m.card.onlySource}>{article.source}</a>
				<span aria-hidden="true">·</span>
				<time datetime={article.published_at}>{timeAgo(article.published_at)}</time>
			</p>
			<h1>{article.title}</h1>
			{#if data.excerpt}
				<p class="excerpt">{data.excerpt}</p>
			{/if}
		</div>
		{#if article.image_url && article.image_url !== brokenImage}
			<img
				class="thumbnail"
				src={article.image_url}
				alt=""
				referrerpolicy="no-referrer"
				onerror={() => (brokenImage = article.image_url)}
			/>
		{/if}
	</header>

	<div class="article-actions">
		<div class="article-controls">
			<form method="POST" action="?/status" {@attach enhance(thenQueue)}>
				<button
					class="icon-button"
					name="status"
					value={article.status === 'done' ? 'inbox' : 'done'}
					aria-pressed={article.status === 'done'}
					aria-label={archiveLabel}
					title={archiveLabel}
				>
					<Icon name="archive" />
					<span class="action-label" aria-hidden="true">{archiveLabel}</span>
				</button>
			</form>
			{#if !summary}
				{#if waiting}
					<span class="icon-button on" role="img" aria-label={m.article.inProgress} title={m.article.inProgress}>
						<FoxLoader size="2rem"><Icon name="sparkle" /></FoxLoader>
						<span class="action-label" aria-hidden="true">{m.article.inProgress}</span>
					</span>
				{:else}
					<!-- Asking for a summary puts the article in the queue, as in the feed. -->
					<form method="POST" action="?/summarize" {@attach enhance(thenQueue)}>
						<button class="icon-button" aria-label={summaryLabel} title={summaryLabel}>
							<Icon name="sparkle" />
							<span class="action-label" aria-hidden="true">{summaryLabel}</span>
						</button>
					</form>
				{/if}
			{/if}
		</div>
		<div class="external-links">
			<ArticleLinks {article} labels />
		</div>
	</div>

	{#if summary}
		<section class="summary" aria-labelledby="summary-title">
			<div class="summary-head">
				<h2 id="summary-title">{m.article.summary}</h2>
				<Speak {track} />
			</div>
			<div class="reading-text summary-text">
				{#if summary.verdict}
					<p class="verdict">{summary.verdict}</p>
				{/if}
				<p>{summary.tldr}</p>
				{#if summary.points.length}
					<h3>{m.article.keyIdeas}</h3>
					<ul>
						{#each summary.points as point, i (i)}
							<li>{point}</li>
						{/each}
					</ul>
				{/if}
				{#if summary.moral}
					<h3>{m.article.takeaway}</h3>
					<p>{summary.moral}</p>
				{/if}
			</div>
		</section>
	{:else if summaryFailed}
		<p class="summary-error error" role="alert">{data.summaryError || m.article.failed}</p>
	{/if}
</article>

<style>
	.article-header {
		display: flex;
		align-items: flex-start;
		gap: clamp(0.75rem, 3vw, 1.5rem);
	}

	.intro {
		flex: 1;
		min-width: 0;
	}

	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0.1rem 0.4rem;
		margin: 0 0 0.35rem;
		color: var(--muted);
		font-size: var(--text-xs);
	}

	.meta a {
		color: var(--fg);
		font-weight: 600;
		text-decoration: none;
	}

	.meta a:hover,
	.meta a:focus-visible {
		text-decoration: underline;
	}

	.thumbnail {
		flex-shrink: 0;
		inline-size: clamp(4.5rem, 16vw, 7rem);
		aspect-ratio: 1;
		object-fit: cover;
		border-radius: 8px;
		background: var(--surface);
	}

	h1 {
		margin: 0;
		font-size: var(--text-2xl);
		font-weight: 600;
		line-height: 1.2;
		letter-spacing: -0.02em;
		overflow-wrap: anywhere;
	}

	.excerpt {
		margin: 0.65rem 0 0;
		color: var(--muted);
		line-height: 1.55;
		overflow-wrap: anywhere;
	}

	.article-actions {
		display: flex;
		align-items: center;
		gap: 0.45rem;
		margin: 0.75rem var(--edge) 0;
	}

	.article-controls,
	.external-links {
		display: flex;
		align-items: center;
	}

	.article-controls form {
		display: flex;
	}

	.external-links {
		justify-content: flex-end;
		margin-inline-start: auto;
	}

	.external-links :global(a) {
		text-decoration: none;
	}

	.article-actions :global(.action-label) {
		display: none;
	}

	@media (min-width: 900px) {
		.article-actions :global(.icon-button) {
			display: inline-flex;
			align-items: center;
			justify-content: center;
			gap: 0.4rem;
			inline-size: auto;
			padding-inline: 0.6rem;
			white-space: nowrap;
		}

		.article-actions :global(.action-label) {
			display: inline;
		}
	}

	.summary {
		margin-top: 1.5rem;
	}

	/* The title on the left, ▶ Listen at the right edge (in line with
	   "Original" above). On the first line's baseline, so a player message
	   under the button does not move the title. */
	.summary-head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 0.75rem;
	}

	.summary h2 {
		margin: 0;
		font-size: var(--text-lg);
		font-weight: 600;
	}

	.summary-error {
		margin: 0.75rem 0 0;
		font-size: var(--text-xs);
		overflow-wrap: anywhere;
	}

	.summary-text {
		max-width: 68ch;
		margin-top: 1.15rem;
	}

	.summary-text .verdict {
		padding: 0.65rem 0.9rem;
		border-inline-start: 2px solid var(--accent);
		border-radius: 0 6px 6px 0;
		background: var(--accent-soft);
	}

	.summary-text h3 {
		margin: 1.25rem 0 0.4rem;
		font-size: var(--text-base);
		font-weight: 600;
	}

	.summary-text ul {
		display: grid;
		gap: 0.55rem;
		margin: 0;
		padding-inline-start: 1.2em;
	}

	.summary-text li::marker {
		color: var(--accent);
	}
</style>
