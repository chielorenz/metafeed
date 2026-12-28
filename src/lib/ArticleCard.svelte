<script lang="ts">
	import { m } from '#lib/i18n/index.js';
	import ArticleLinks from './ArticleLinks.svelte';
	import { articleHref, listUrl, originalUrl, type ArticleItem, type ListQuery } from './articles.js';
	import { timeAgo } from './dates.js';
	import Icon from './Icon.svelte';
	import ShareButton from './ShareButton.svelte';
	import { player } from './player.svelte.js';
	import { summaryTrack } from './player-track.js';
	import { Swipe } from './swipe.svelte.js';

	let {
		article,
		query,
		selected = false,
		reason,
		shortcuts = true,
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
		// Archive, or put back in the list when already archived.
		onarchive: () => void;
		onsummary: () => void;
		// The article was opened: link, discussion or summary listened to.
		onread: () => void;
	} = $props();

	// The ✦ button shows the summary's state; once asked, it opens its page.
	const summaryTitle = {
		pending: m.card.summaryPending,
		done: m.card.summaryDone,
		failed: m.card.summaryFailed
	};

	// The summary page, which is also the summary's key in the player.
	let href = $derived(articleHref(article.id));
	let mine = $derived(player.isCurrent(href) && player.active);
	let queued = $derived(player.isQueued(href));
	// The title opens the original; the discussion has its own icon.
	let web = $derived(originalUrl(article));

	// Listening to the summary is reading the article.
	const track = () => summaryTrack(article, onread);
	// Read means opening the original or the discussion (onread), or the
	// article's page with its summary there: without one, opening it is not.
	const openPage = () => {
		if (article.summary_status === 'done') onread();
	};

	function listen() {
		if (mine) return player.toggle();
		void player.start(track());
	}

	// A ready summary can always be queued (and unqueued), playing or not.
	function toggleQueue() {
		if (queued) player.dequeue(href);
		else player.enqueue(track());
	}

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
	const swipe = new Swipe({ threshold: 90, left: () => onarchive(), right: () => onsummary(), exits: 'left' });
</script>

<div class="swipe">
	{#if swipe.dx !== 0}
		<!-- What the swipe does, starting from the edge being uncovered; full
		     strength once releasing would trigger it. -->
		<div class={['behind', swipe.dx < 0 ? 'to-left' : 'to-right', { armed: swipe.armed }]}>
			{#if swipe.dx < 0}
				<span>{article.status === 'done' ? m.card.unarchive : m.card.archive}</span>
				<Icon name="archive" size={20} />
			{:else}
				<Icon name="sparkle" size={20} />
				<span>{article.summary_status ? m.card.summaryRequested : m.card.summarize}</span>
			{/if}
		</div>
	{/if}

	<div
		class={['card', { read: article.read_at, selected, dragging: swipe.dragging, leaving: swipe.leaving }]}
		style:transform={swipe.dx ? `translateX(${swipe.dx}px)` : undefined}
		role="group"
		aria-label={article.title}
		onpointerdown={swipe.onpointerdown}
		onpointermove={swipe.onpointermove}
		onpointerup={swipe.onpointerup}
		onpointercancel={swipe.onpointercancel}
		onclickcapture={swipe.onclickcapture}
	>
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
					{#if article.summary_status === 'done'}
						<button
							class={['icon-button', { on: mine }]}
							title={mine && player.status === 'playing' ? m.card.pause : m.card.listenSummary}
							onclick={listen}
							><Icon name={mine && player.status === 'playing' ? 'pause' : 'play'} /></button
						>
						{#if !player.isCurrent(href)}
							<button
								class={['icon-button', { on: queued }]}
								title={queued ? m.card.dequeue : m.card.listenLater}
								onclick={toggleQueue}><Icon name={queued ? 'queued' : 'queue'} /></button
							>
						{/if}
					{/if}
				</div>
				<!-- The title goes to the web; the app's own page is the summary,
				     linked from its label above. -->
				{#if web}
					<a
						class="title"
						href={web}
						target="_blank"
						rel="noopener noreferrer"
						draggable="false"
						onclick={onread}>{article.title}</a
					>
				{:else}
					<a class="title" {href} draggable="false" onclick={openPage}>{article.title}</a>
				{/if}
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
			<!-- Always visible: the swipes are shortcuts for the same buttons. On
			     the left what to do with it (archive, always first; ✦ asks for the
			     summary, then shows its state and opens it); on the right where to
			     read it (discussion, original, its page here) and share. -->
			<span class="actions">
				<button
					class="icon-button"
					title={`${article.status === 'done' ? m.card.unarchive : m.card.archive}${shortcuts ? ' (e)' : ''}`}
					aria-pressed={article.status === 'done'}
					onclick={onarchive}><Icon name="archive" /></button
				>
				{#if article.summary_status}
					<a
						class={['icon-button', 'ai', article.summary_status, {
							on: article.summary_status !== 'failed',
							danger: article.summary_status === 'failed'
						}]}
						{href}
						title={summaryTitle[article.summary_status]}
						draggable="false"
						onclick={openPage}
						><Icon name="sparkle" /></a
					>
				{:else}
					<button class="icon-button" title={shortcuts ? `${m.card.summarize} (s)` : m.card.summarize} onclick={onsummary}
						><Icon name="sparkle" /></button
					>
				{/if}
			</span>
			<span class="actions read">
				<ArticleLinks {article} {onread} shortcut={shortcuts} />
				<!-- The article's page in Metafeed (summary, listening), the one whose
				     link "Share" copies. -->
				<a class="icon-button" {href} title={m.card.openInApp} draggable="false" onclick={openPage}
					><Icon name="book" /></a
				>
				<ShareButton id={article.id} />
			</span>
		</div>
	</div>
</div>

<style>
	.swipe {
		position: relative;
		overflow: hidden;
	}

	/* Grey until releasing would act, then the action's color: green to
	   archive, accent to summarize. */
	.behind {
		position: absolute;
		/* 1px short of the card's top and bottom: the moving card is drawn on
		   its own layer, and its edge would let a hairline of the action's color
		   show above and below it. */
		inset: 1px 0;
		display: flex;
		gap: 0.5rem;
		align-items: center;
		padding: 0 1.25rem;
		background: var(--surface);
		color: var(--muted);
		font-weight: 600;
		transition:
			background-color 0.15s,
			color 0.15s;
	}

	.behind.to-left {
		justify-content: flex-end;
	}

	.behind :global(svg) {
		transition: transform 0.15s;
	}

	.behind.armed :global(svg) {
		transform: scale(1.2);
	}

	.behind.armed.to-left {
		background: var(--success);
		color: var(--on-accent);
	}

	.behind.armed.to-right {
		background: var(--accent);
		color: var(--on-accent);
	}

	.card {
		--icon-color: var(--fg);
		position: relative;
		padding: 0.9rem 1.25rem 0.6rem;
		background: var(--bg);
		touch-action: pan-y;
		transition: transform 0.25s ease;
	}

	.card.dragging {
		transition: none;
	}

	/* Out of the screen, accelerating: as long as EXIT_MS. */
	.card.leaving {
		transition: transform 0.16s ease-in;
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
		font-size: 0.8rem;
	}

	/* Listen and queue, next to the source: icons sized to its small text, the
	   button (what a finger hits) as large as the others. */
	.meta .icon-button > :global(svg) {
		inline-size: 1rem;
		block-size: 1rem;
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

	.actions.read {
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
		font-size: 1.15rem;
		font-weight: 500;
		line-height: 1.3;
		letter-spacing: -0.01em;
		text-decoration: none;
		-webkit-user-drag: none;
	}

	/* Dim the article content while keeping its controls legible. */
	.read :is(.source, .time, .meta .icon-button, .title, .excerpt, .pick-reason, img) {
		opacity: 0.5;
	}

	.excerpt,
	.pick-reason {
		margin: 0.3rem 0 0;
		color: var(--muted);
		font-size: 0.9rem;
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
