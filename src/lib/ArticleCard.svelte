<script lang="ts">
	import { m } from '#lib/i18n/index.js';
	import ArticleLinks from './ArticleLinks.svelte';
	import { articleHref, listUrl, originalUrl, type ArticleItem, type ListQuery } from './articles.js';
	import { timeAgo } from './dates.js';
	import Icon from './Icon.svelte';
	import PlayButton from './PlayButton.svelte';
	import ShareButton from './ShareButton.svelte';
	import SwipeRow from './SwipeRow.svelte';
	import { Swipe } from './swipe.svelte.js';

	let {
		article,
		query,
		selected = false,
		reason,
		shortcuts = true,
		feedActions = false,
		listen,
		onarchive,
		onsummary,
		onread
	}: {
		article: ArticleItem;
		// Current list filters, to build the source link.
		query: ListQuery;
		selected?: boolean;
		reason?: string;
		shortcuts?: boolean;
		feedActions?: boolean;
		// Archive, or put back in the feed when already archived.
		onarchive: () => void;
		// Summarize: the article goes in the summaries (or, failed there, try again).
		onsummary: () => void;
		// In the summaries: ▶ plays from here, and whether it was listened to.
		listen?: { current: boolean; playing: boolean; listened: boolean; onplay: () => void };
		// Opened: original, discussion, or its page with the summary there.
		onread: () => void;
	} = $props();
	// Read (opened or listened to): dimmed, wherever it is.
	let read = $derived(Boolean(article.read_at || listen?.listened) && !listen?.current);
	// Its page counts as reading only with the summary there.
	const openPage = () => {
		if (article.summary_status === 'done') onread();
	};
	let canSummarize = $derived(article.status !== 'done' &&
		(article.summary_status === null || article.summary_status === 'failed'));

	// ✦ keeps the color of the summary's state, when there is one.
	const summaryTitle = {
		pending: m.card.summaryPending,
		done: m.card.summaryDone,
		failed: m.card.summaryFailed
	};

	// The article's page in Metafeed (its summary).
	let href = $derived(articleHref(article.id));
	let externalHref = $derived(feedActions ? originalUrl(article) : null);
	let summarizeTitle = $derived(`${m.card.summarize}${shortcuts ? ' (s)' : ''}`);

	// Whether the excerpt is cut at two lines (only then it opens), and open.
	let clamped = $state(false);
	let expanded = $state(false);

	function measure(element: HTMLElement) {
		const check = () => {
			if (!expanded) clamped = element.scrollHeight > element.clientHeight + 1;
		};
		const observer = new ResizeObserver(check);
		observer.observe(element);
		return () => observer.disconnect();
	}

	// The image URL that failed to load (the component may show another article later).
	let brokenImage = $state<string | null>(null);

	// Left archives: the card slides out, then becomes its "Undo" row in
	// place. Right asks for the summary, and the card slides back.
	const swipe = new Swipe(() => ({
		threshold: 90,
		left: () => onarchive(),
		right: canSummarize ? () => onsummary() : undefined,
		exits: 'left'
	}));

</script>

<SwipeRow {swipe} label={article.title} left={article.status === 'done' ? m.card.unarchive : m.card.archive}
	right={article.summary_status === 'failed' ? m.article.retry : m.card.summarize}>
	<div class={['card', { selected, read, current: listen?.current }]}>
		<!-- Text on the left, thumbnail on the right from the top of the card;
		     the actions are on the last row. -->
		<div class="main">
			<div class="text">
				<div class="meta">
					<a
						class="source truncate"
						href={listUrl(query, { source: article.source_id })}
						draggable="false"
						title={m.card.onlySource}>{article.source}</a
					>
					<span class="time">· <time datetime={article.published_at}>{timeAgo(article.published_at)}</time></span>
					{#if !feedActions && article.summary_status === 'pending'}
						<a class="summary-badge" {href} data-sveltekit-preload-data="false" draggable="false" onclick={openPage}>
							{summaryTitle.pending}
						</a>
					{/if}
				</div>
				<a class="title" href={externalHref ?? href} target={externalHref ? '_blank' : undefined}
					rel={externalHref ? 'noopener noreferrer' : undefined} data-sveltekit-preload-data="false"
					draggable="false" onclick={externalHref ? onread : openPage}>{article.title}</a>
				{#if reason}
					<p class="pick-reason">{reason}</p>
				{:else if article.excerpt}
					<!-- Two lines; when it is cut, a tap opens and closes the rest. -->
					{#if clamped || expanded}
						<button
							class={['excerpt', 'more', { expanded }]}
							aria-expanded={expanded}
							title={expanded ? m.card.showLess : m.card.showAll}
							onclick={() => (expanded = !expanded)}
							{@attach measure}>{article.excerpt}</button
						>
					{:else}
						<p class="excerpt" {@attach measure}>{article.excerpt}</p>
					{/if}
				{/if}
			</div>
			{#if article.image_url && article.image_url !== brokenImage}
				<img
					src={article.image_url}
					alt=""
					loading="lazy"
					referrerpolicy="no-referrer"
					draggable="false"
					onerror={() => (brokenImage = article.image_url)}
				/>
			{/if}
		</div>

		<div class="foot">
			<span class="actions">
				<button
					class="icon-button"
					title={`${article.status === 'done' ? m.card.unarchive : m.card.archive}${shortcuts ? ' (e)' : ''}`}
					aria-pressed={article.status === 'done'}
					onclick={onarchive}><Icon name="archive" /></button
				>
				{#if feedActions && article.summary_status === 'pending'}
					<span class="icon-button ai pending on" role="img" aria-label={summaryTitle.pending} title={summaryTitle.pending}>
						<Icon name="sparkle" />
					</span>
				{:else if canSummarize}
					<button
						class={['icon-button', 'ai', article.summary_status]}
						title={article.summary_status ? `${summarizeTitle} · ${summaryTitle[article.summary_status]}` : summarizeTitle}
						onclick={onsummary}><Icon name="sparkle" /></button
					>
				{:else if listen}
					<PlayButton {...listen} writing={article.summary_status === 'pending'} />
				{:else if article.summary_status === 'done' && !query.readyOnly}
					<a class="icon-button summary-ready" {href} title={summaryTitle.done} aria-label={summaryTitle.done}
						data-sveltekit-preload-data="false" draggable="false" onclick={openPage}>
						<Icon name="sparkle" />
					</a>
				{/if}
			</span>
			<span class="actions where">
				<ArticleLinks {article} {onread} shortcut={shortcuts} />
				{#if feedActions}
					<a class="icon-button" {href} title={m.card.openInApp} aria-label={m.card.openInApp}
						data-sveltekit-preload-data="false" draggable="false" onclick={openPage}><Icon name="book" /></a>
				{/if}
				<ShareButton id={article.id} />
			</span>
		</div>
	</div>
</SwipeRow>

<style>
	.summary-badge {
		padding: 0.1rem 0.45rem;
		border-radius: 0.5rem;
		background: var(--accent-soft);
		color: var(--accent);
		text-decoration: none;
		font-size: var(--text-2xs);
	}

	.summary-badge:hover {
		text-decoration: underline;
	}

	.summary-ready {
		--icon-color: var(--accent);
	}

	.card {
		--icon-color: var(--fg);
		padding: 0.9rem 1.25rem 0.6rem;
		background: var(--bg);
	}

	/* Read articles use the same opacity for text, images and actions. */
	.card.read :is(.source, .time, .title, .excerpt, .pick-reason, img),
	.card.read .actions > :global(.icon-button) {
		opacity: 0.5;
	}

	.card.current .title {
		color: var(--accent);
	}



	.card.selected {
		box-shadow: inset 3px 0 0 var(--accent);
	}

	.main {
		display: flex;
		gap: 1rem;
		align-items: flex-start;
	}

	.text {
		flex: 1;
		min-width: 0;
	}

	.meta {
		display: flex;
		gap: 0.4rem;
		align-items: center;
		min-height: 1.5rem;
		margin-bottom: 0.3rem;
		font-size: var(--text-xs);
	}

	/* The actions on the right. */
	.foot {
		display: flex;
		gap: 0.75rem;
		align-items: center;
		min-height: 2.25rem;
		margin-top: 0.35rem;
	}



	.actions {
		display: flex;
		margin-left: var(--edge);
	}

	.actions.where {
		margin-left: auto;
		margin-right: var(--edge);
	}

	.source {
		color: var(--fg);
		text-decoration: none;
		font-weight: 600;
	}

	.time {
		flex-shrink: 0;
		color: var(--muted);
	}

	.actions .ai.failed {
		--icon-color: var(--danger);
	}

	.ai.pending {
		position: relative;
	}

	.ai.pending::after {
		content: '';
		position: absolute;
		inset: 3px;
		border: 2px solid var(--accent-soft);
		border-top-color: var(--accent);
		border-radius: 50%;
		animation: spin 0.9s linear infinite;
	}

	/* Still: the ring alone says "in progress". */
	@media (prefers-reduced-motion: reduce) {
		.ai.pending::after {
			animation: none;
		}
	}

	img {
		width: 72px;
		height: 72px;
		flex-shrink: 0;
		margin-top: 0.15rem;
		object-fit: cover;
		border-radius: 8px;
		background: var(--surface);
		-webkit-user-drag: none;
	}

	.title {
		display: block;
		color: var(--fg);
		font-size: var(--text-lg);
		font-weight: 500;
		line-height: 1.3;
		letter-spacing: -0.01em;
		text-decoration: none;
		-webkit-user-drag: none;
	}

	.excerpt,
	.pick-reason {
		margin: 0.3rem 0 0;
		color: var(--muted);
		font-size: var(--text-sm);
		line-height: 1.45;
	}

	.excerpt {
		display: -webkit-box;
		width: 100%;
		overflow: hidden;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
	}

	/* A button that looks like the text; the cut ends with "…". */
	button.excerpt {
		min-height: 0;
		padding: 0;
		border: none;
		border-radius: 0;
		background: none;
		font-weight: 400;
		text-align: left;
		cursor: pointer;
	}

	.excerpt.expanded {
		display: block;
		-webkit-line-clamp: unset;
		line-clamp: unset;
	}

	button.excerpt:hover {
		color: var(--fg);
	}

</style>
