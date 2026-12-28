<script lang="ts">
	import { enhance } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import { articleHref, listUrl } from '#lib/articles.js';
	import ArticleLinks from '#lib/ArticleLinks.svelte';
	import { timeAgo } from '#lib/dates.js';
	import Icon from '#lib/Icon.svelte';
	import { pollWhileVisible } from '#lib/poll.js';
	import Speak from '#lib/Speak.svelte';
	import { summarySpeech } from '#lib/speech.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let article = $derived(data.article);
	let summary = $derived(data.summary);
	let usage = $derived(summary?.usage);
	let brokenImage = $state<string | null>(null);
	let waiting = $derived(article.summary_status === 'pending');
	let summaryFailed = $derived(article.summary_status === 'failed');
	let archiveLabel = $derived(article.status === 'done' ? 'Rimetti in lista' : 'Archivia');
	let sourceUrl = $derived(listUrl({ status: article.status, q: null, source: article.source_id }));

	// While the LLM works, reload the page data every few seconds.
	$effect(() => {
		if (waiting) return pollWhileVisible(3000, () => refreshAll());
	});

	const tokens = (n: number) => n.toLocaleString('it-IT');
</script>

<svelte:head>
	<title>{article.title} · Metafeed</title>
</svelte:head>

<article>
	<header class="article-header">
		<div class="intro">
			<p class="meta">
				<a href={sourceUrl} title="Solo questa fonte">{article.source}</a>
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
			<form method="POST" action="?/status" {@attach enhance()}>
				<button
					class={['ghost', { on: article.status === 'done' }]}
					name="status"
					value={article.status === 'done' ? 'inbox' : 'done'}
					aria-pressed={article.status === 'done'}
				>
					<Icon name="archive" />
					{archiveLabel}
				</button>
			</form>
			{#if !summary}
				{#if waiting}
					<span class="ghost on" role="status">
						<Icon name="sparkle" />
						Riassunto in corso…
					</span>
				{:else}
					<form method="POST" action="?/summarize" {@attach enhance()}>
						<button class="ghost">
							<Icon name="sparkle" />
							{summaryFailed ? 'Riprova' : 'Riassumi'}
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
			<div class="summary-heading">
				<h2 id="summary-title">Riassunto</h2>
				<form method="POST" action="?/resummarize" {@attach enhance()}>
					<button class="ghost"><Icon name="refresh" size={16} /> Rifai il riassunto</button>
				</form>
			</div>
			<Speak text={summarySpeech(summary)} title={article.title} key={articleHref(article.id)} prominent />
			<div class="reading-text summary-text">
				{#if summary.verdict}
					<p class="verdict">{summary.verdict}</p>
				{/if}
				<p>{summary.tldr}</p>
				{#if summary.points.length}
					<h3>Concetti chiave</h3>
					<ul>
						{#each summary.points as point, i (i)}
							<li>{point}</li>
						{/each}
					</ul>
				{/if}
				{#if summary.moral}
					<h3>In sintesi</h3>
					<p>{summary.moral}</p>
				{/if}
				{#if usage}
					<footer class="note">
						{usage.model}: {tokens(usage.input)} token in ingresso{usage.cached
							? ` (${tokens(usage.cached)} dalla cache)`
							: ''}, {tokens(usage.output)} in uscita{usage.costUsd
							? ` · ${usage.costUsd.toLocaleString('it-IT', { maximumFractionDigits: 3 })} $ a prezzi API`
							: ''}
					</footer>
				{/if}
			</div>
		</section>
	{:else if summaryFailed}
		<p class="summary-error error" role="alert">{data.summaryError || 'Riassunto non riuscito'}</p>
	{/if}
</article>

<style>
	.article-header {
		display: flex;
		align-items: flex-start;
		gap: clamp(0.75rem, 3vw, 1.5rem);
		margin-top: 0.5rem;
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
		font-size: 0.85rem;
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
		font-size: clamp(1.45rem, 5vw, 1.9rem);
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
		flex-wrap: wrap;
		align-items: center;
		gap: 0.25rem 0.45rem;
		margin: 0.75rem var(--edge) 0;
	}

	.article-controls,
	.external-links {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
	}

	.external-links {
		justify-content: flex-end;
		margin-inline-start: auto;
	}

	.summary {
		margin-top: 1.5rem;
	}

	.summary-heading {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.25rem 0.75rem;
		margin-bottom: 0.6rem;
	}

	.summary h2 {
		margin: 0;
		font-size: 1.15rem;
		font-weight: 600;
	}

	.summary-error {
		margin: 0.75rem 0 0;
		font-size: 0.875rem;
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
		font-size: 1rem;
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

	.note {
		margin-top: 1.1rem;
		color: var(--muted);
		font-size: 0.8rem;
	}
</style>
