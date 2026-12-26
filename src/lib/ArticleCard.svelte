<script lang="ts">
	import { listUrl, type ArticleItem, type ListQuery, type Status } from './articles.js';
	import Icon from './Icon.svelte';
	import { player } from './player.svelte.js';
	import TagList from './TagList.svelte';
	import { timeAgo } from './dates.js';

	let {
		article,
		query,
		selected = false,
		onstatus,
		onsummary
	}: {
		article: ArticleItem;
		// Current list filters, to build tag links.
		query: ListQuery;
		selected?: boolean;
		onstatus: (target: Exclude<Status, 'unread'>) => void;
		onsummary: () => void;
	} = $props();

	const summaryLabel = {
		pending: 'Riassunto in corso…',
		done: '✦ Riassunto',
		failed: 'Riassunto non riuscito'
	};

	// Listening to the summary from the list. The player is matched by the page
	// the text comes from, so the card knows when its summary is playing.
	let href = $derived(`/articles/${article.id}`);
	let mine = $derived(player.isFrom(href));

	async function listen() {
		if (mine) return player.toggle();
		const response = await fetch(`/api/articles/${article.id}`);
		if (!response.ok) return;
		const { text } = (await response.json()) as { text: string };
		void player.play(text, article.title, href);
	}

	// How far (px) a swipe must go to trigger the action.
	const THRESHOLD = 90;

	let dx = $state(0);
	// The image URL that failed to load (the component may show another article later).
	let brokenImage = $state<string | null>(null);
	let dragging = $state(false);

	let start: { x: number; y: number; id: number } | null = null;
	let swiping = false;
	let suppressClick = false;

	function onpointerdown(event: PointerEvent) {
		// Swipe is for touch and pen; desktop uses buttons and keyboard.
		if (event.pointerType === 'mouse') return;
		start = { x: event.clientX, y: event.clientY, id: event.pointerId };
		swiping = false;
	}

	function onpointermove(event: PointerEvent) {
		if (!start || event.pointerId !== start.id) return;
		const x = event.clientX - start.x;
		const y = event.clientY - start.y;

		if (!swiping) {
			if (Math.abs(x) < 10) return;
			// Mostly vertical: it's a scroll, not a swipe.
			if (Math.abs(y) > Math.abs(x)) {
				start = null;
				return;
			}
			swiping = true;
			dragging = true;
			(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
		}
		dx = x;
	}

	function onpointerup() {
		start = null;
		if (!swiping) return;
		swiping = false;
		dragging = false;
		suppressClick = true;

		if (Math.abs(dx) < THRESHOLD) {
			dx = 0;
			return;
		}
		// Fly out showing the label underneath, then act: a card that leaves
		// the list (read) must finish its exit first, or the label is never seen.
		const left = dx < 0;
		dx = Math.sign(dx) * window.innerWidth;
		setTimeout(() => {
			if (left) onstatus('read');
			else onsummary();
			dx = 0;
		}, 250);
	}

	function onpointercancel() {
		start = null;
		swiping = false;
		dragging = false;
		dx = 0;
	}

	// After a swipe, the click that follows must not open any link.
	function onclickcapture(event: MouseEvent) {
		if (suppressClick) {
			event.preventDefault();
			event.stopPropagation();
			suppressClick = false;
		}
	}
</script>

<div class="swipe">
	{#if dx !== 0}
		<!-- What the swipe does, starting from the edge being uncovered; full
		     strength once releasing would trigger it. -->
		<div class={['behind', dx < 0 ? 'to-left' : 'to-right', { armed: Math.abs(dx) >= THRESHOLD }]}>
			{#if dx < 0}
				<span>{article.status === 'read' ? 'Da leggere' : 'Letto'}</span>
				<Icon name="check" size={20} />
			{:else}
				<Icon name="sparkle" size={20} />
				<span>{article.summary_status ? 'Riassunto già chiesto' : 'Riassumi'}</span>
			{/if}
		</div>
	{/if}

	<div
		class={['card', article.status, { selected, dragging }]}
		style:transform={dx ? `translateX(${dx}px)` : undefined}
		role="group"
		aria-label={article.title}
		{onpointerdown}
		{onpointermove}
		{onpointerup}
		{onpointercancel}
		{onclickcapture}
	>
		<div class="top">
			<span class="dot"></span>
			<a class="source" href={listUrl(query, { source: article.source_id })} draggable="false" title="Solo questa fonte"
				>{article.source}</a
			>
			<span class="time">· <time datetime={article.published_at}>{timeAgo(article.published_at)}</time></span>
			{#if article.summary_status}
				<a class={['summary', article.summary_status]} {href} draggable="false">
					{summaryLabel[article.summary_status]}
				</a>
			{/if}
			{#if article.summary_status === 'done'}
				<button
					class={['icon-button', 'play', { on: mine }]}
					title={mine && player.status === 'playing' ? 'Pausa' : 'Ascolta il riassunto'}
					onclick={listen}
					><Icon name={mine && player.status === 'playing' ? 'pause' : 'play'} size={14} /></button
				>
			{/if}
			<span class="actions">
				<button
					class="icon-button"
					title={article.summary_status ? 'Riassunto già chiesto' : 'Riassumi (s)'}
					disabled={Boolean(article.summary_status)}
					onclick={onsummary}><Icon name="sparkle" size={16} /></button
				>
				<button
					class="icon-button"
					title={article.status === 'read' ? 'Segna da leggere (e)' : 'Segna come letto (e)'}
					aria-pressed={article.status === 'read'}
					onclick={() => onstatus('read')}><Icon name="check" size={16} /></button
				>
			</span>
			{#if article.url}
				<a
					class="icon-button"
					href={article.url}
					target="_blank"
					rel="noopener noreferrer"
					title="Apri l'originale (o)"
					draggable="false"><Icon name="external" size={16} /></a
				>
			{/if}
		</div>

		<div class="body">
			<a class="title" {href} draggable="false">{article.title}</a>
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

		<TagList tags={article.tags} {query} limit={3} />
	</div>
</div>

<style>
	.swipe {
		position: relative;
		overflow: hidden;
	}

	.behind {
		position: absolute;
		inset: 0;
		display: flex;
		gap: 0.5rem;
		align-items: center;
		padding: 0 0.9rem;
		font-weight: 600;
	}

	.behind.to-right {
		color: var(--on-accent);
		background: var(--accent);
	}

	.behind.to-left {
		justify-content: flex-end;
		color: var(--bg);
		background: var(--fg);
	}

	.behind > :global(*) {
		opacity: 0.55;
		transition: opacity 0.15s;
	}

	.behind.armed > :global(*) {
		opacity: 1;
	}

	.card {
		position: relative;
		padding: 1rem 1.25rem 1.1rem;
		border-bottom: 1px solid var(--border);
		background: var(--bg);
		touch-action: pan-y;
		transition: transform 0.25s ease;
	}

	.card.dragging {
		transition: none;
	}

	.card.selected {
		box-shadow: inset 3px 0 0 var(--accent);
	}

	.top {
		display: flex;
		gap: 0.4rem;
		align-items: center;
		min-height: 2rem;
		font-size: 0.8rem;
	}

	.dot {
		width: 5px;
		height: 5px;
		flex-shrink: 0;
		border-radius: 50%;
		background: var(--accent);
	}

	.read .dot {
		background: var(--faint);
	}

	.source {
		overflow: hidden;
		color: var(--fg);
		text-decoration: none;
		font-weight: 600;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.time {
		flex-shrink: 0;
		color: var(--muted);
	}

	.summary {
		margin-left: 0.4rem;
		flex-shrink: 0;
		color: var(--accent);
		font-weight: 500;
		text-decoration: none;
	}

	.summary.failed {
		color: var(--danger);
	}

	.actions {
		display: flex;
		margin-left: auto;
	}

	.play {
		width: 1.75rem;
		height: 1.75rem;
		margin-left: 0.25rem;
		border-radius: 50%;
		background: var(--accent-soft);
		color: var(--accent);
	}

	.play.on {
		background: var(--accent);
		color: var(--on-accent);
	}

	.body {
		display: flex;
		gap: 1rem;
		align-items: flex-start;
	}

	img {
		width: 76px;
		height: 76px;
		flex-shrink: 0;
		margin-top: 0.3rem;
		object-fit: cover;
		border-radius: 8px;
		background: var(--surface);
		-webkit-user-drag: none;
	}

	.read img {
		opacity: 0.6;
	}

	.title {
		display: block;
		flex: 1;
		min-width: 0;
		margin-top: 0.15rem;
		color: var(--fg);
		font-size: 1.3rem;
		font-weight: 500;
		line-height: 1.3;
		letter-spacing: -0.01em;
		text-decoration: none;
		-webkit-user-drag: none;
	}

	.read .title {
		color: var(--muted);
	}

	.icon-button[aria-pressed='true'] {
		color: var(--accent);
	}

	/* Touch screens swipe for read and summary; the buttons are for the mouse. */
	@media (hover: none) {
		.actions {
			visibility: hidden;
		}
	}

	@media (hover: hover) {
		.actions {
			opacity: 0;
		}

		.card:hover .actions,
		.card.selected .actions {
			opacity: 1;
		}
	}
</style>
