<script lang="ts">
	import { m } from '#lib/i18n/index.js';
	import { onDestroy, tick } from 'svelte';
	import { flip } from 'svelte/animate';
	import { prefersReducedMotion } from 'svelte/motion';
	import { goto, refreshAll } from '$app/navigation';
	import ArticleCard from '#lib/ArticleCard.svelte';
	import {
		articleHref,
		fetchArticlesById,
		listParams,
		listRows,
		listUrl,
		postArticle,
		sendRead,
		webUrl,
		type ArticleItem,
		type List
	} from '#lib/articles.js';
	import Icon from '#lib/Icon.svelte';
	import { help } from '#lib/help.svelte.js';
	import FeedToolbar from '#lib/FeedToolbar.svelte';
	import MovedRows from '#lib/MovedRows.svelte';
	import { pollWhileVisible } from '#lib/poll.js';
	import { player } from '#lib/player.svelte.js';
	import { summaryTrack } from '#lib/player-track.js';
	import { queue } from '#lib/queue.svelte.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// Server data, updated locally by actions and "load more" until the next load.
	let articles = $derived(data.articles);
	let hasMore = $derived(data.hasMore);
	// Where the loaded pages end (the archive is not sorted by publication).
	let next = $derived(data.next);

	let selected = $state(-1);
	let loadingMore = $state(false);
	// The "load more" button is near the viewport; a failed load stops the
	// automatic loading until the button is pressed.
	let nearEnd = $state(false);
	let loadFailed = $state(false);
	let refreshing = $state(false);

	// The filter row under the toolbar: search and the source filter. Open when
	// asked, and whenever a filter is on.
	let filtersOpen = $state(false);
	let filtering = $derived(Boolean(data.query.q || data.query.source));
	let showFilters = $derived(filtersOpen || filtering);
	let searchInput: HTMLInputElement | undefined = $state();
	// What is typed: it follows the URL only when not typing (tab, back, clear).
	let searchText = $state('');
	$effect(() => {
		const q = data.query.q ?? '';
		if (document.activeElement !== searchInput) searchText = q;
	});
	let searchTimer: ReturnType<typeof setTimeout> | undefined;
	onDestroy(() => clearTimeout(searchTimer));

	// Searches as you type (after a pause), replacing the history entry.
	function search(q: string, delay = 300) {
		clearTimeout(searchTimer);
		searchTimer = setTimeout(() => {
			// reset: false keeps the focus in the field and the scroll where it is.
			void goto(listUrl(data.query, { q: q.trim() || null }), { replace: true, reset: false });
		}, delay);
	}

	async function toggleFilters() {
		if (showFilters && filtering) {
			// Closing with filters on clears them.
			filtersOpen = false;
			clearTimeout(searchTimer);
			await goto(listUrl(data.query, { q: null, source: null }), { replace: true, reset: false });
			return;
		}
		filtersOpen = !showFilters;
		await tick();
		if (filtersOpen) searchInput?.focus();
	}
	let message = $state('');

	// An article moved out of this list (archived, or back
	// in the feed from the archive) stays in its place as a thin row with
	// "Undo", until the list is loaded again. `moved` is their order, for "u".
	let moved = $state<number[]>([]);
	// What this view shows: the feed or the archive.
	let listStatus = $derived(data.query.status);
	const isMoved = (article: ArticleItem) => article.status !== listStatus;
	let feedCount = $derived(data.feedCount + articles.filter(isMoved).length * (listStatus === 'inbox' ? -1 : 1));

	// Moved ones next to each other share one row, "N archived · Undo"
	// (the last one moved), which opens to show them one by one.
	let rows = $derived(listRows(articles, isMoved));
	type Row = (typeof rows)[number];
	// Its ids in the order they were moved.
	const movedIn = (row: Row) => moved.filter((id) => row.items.some((a) => a.id === id));
	// A row of moved ones keeps its key while it grows: the first one moved.
	const rowKey = (row: Row) => (row.moved ? `moved-${movedIn(row)[0] ?? row.items[0].id}` : `article-${row.items[0].id}`);
	// Where they went: "N archived", "N back in the feed", or
	// "N moved" when they went to different places.
	const movedOne = (article: ArticleItem) =>
		article.status === 'done' ? m.feed.archivedOne : m.feed.movedBackOne;
	function movedLabel(row: Row) {
		const n = row.items.length;
		const places = new Set(row.items.map((a) => a.status));
		if (places.size > 1) return m.feed.moved(n);
		const [place] = places;
		return place === 'done' ? m.feed.movedOut(n) : m.feed.movedBack(n);
	}

	function replace(article: ArticleItem) {
		articles = articles.map((a) => (a.id === article.id ? article : a));
	}

	async function change(article: ArticleItem, status: List) {
		const query = data.query;
		message = '';
		replace({ ...article, status });
		moved = status === listStatus ? moved.filter((id) => id !== article.id) : [...moved, article.id];
		try {
			// The server copy is the reference (e.g. summary status changed meanwhile).
			const saved = await postArticle(article.id, { status });
			if (data.query === query) replace(saved);
			// In or out of the queue: the player's list follows.
			void queue.load().catch(() => {});
		} catch {
			if (data.query !== query) return;
			replace(article);
			moved = moved.filter((id) => id !== article.id);
			message = m.feed.saveFailed;
		}
	}

	// Archives, or puts back in the list when already archived.
	function toggleArchive(article: ArticleItem) {
		void change(article, article.status === 'done' ? 'inbox' : 'done');
	}

	// Puts a moved article back in this list.
	function restore(article: ArticleItem) {
		void change(article, listStatus);
	}

	// Opened (link, discussion, summary page): it stays in the list, dimmed.
	function read(article: ArticleItem) {
		if (article.read_at) return;
		const now = new Date().toISOString();
		articles = articles.map((a) => (a.id === article.id ? { ...a, read_at: now } : a));
		sendRead(article.id);
	}

	async function summarize(article: ArticleItem) {
		if (article.status === 'done' || article.summary_status === 'done' || article.summary_status === 'pending') return;
		const query = data.query;
		message = '';
		replace({ ...article, summary_status: 'pending' });
		try {
			const saved = await postArticle(article.id, { status: 'queue' });
			if (data.query === query) updateSummary(article.id, saved.summary_status);
			void queue.load().catch(() => {});
		} catch {
			if (data.query !== query) return;
			updateSummary(article.id, article.summary_status);
			message = m.feed.saveFailed;
		}
	}

	function updateSummary(id: number, status: ArticleItem['summary_status']) {
		articles = articles.map((article) => article.id === id && article.summary_status === 'pending'
			? { ...article, summary_status: status }
			: article);
	}

	function listenFor(article: ArticleItem) {
		const track = summaryTrack(article);
		const current = player.isCurrent(track.key);
		return {
			current,
			playing: current && player.status === 'playing',
			listened: player.isListened(track.key),
			onplay: () => current && player.active ? player.toggle() : player.start(track)
		};
	}

	// Summaries being written: their state is checked every few seconds, so
	// ✦ stops spinning when one is ready (only those articles, not the list).
	let pending = $derived(
		articles
			.filter((a) => a.summary_status === 'pending')
			.map((a) => a.id)
			.join(',')
	);

	$effect(() => {
		if (!pending) return;
		const ids = pending.split(',').map(Number);
		const query = data.query;
		return pollWhileVisible(4000, async (signal) => {
			const fresh = await fetchArticlesById(ids, signal);
			if (signal.aborted || data.query !== query) return;
			const finished = new Map(fresh.filter((a) => a.summary_status !== 'pending').map((a) => [a.id, a]));
			if (!finished.size) return;
			void queue.load().catch(() => {});
			articles = articles.map((article) => {
				const update = finished.get(article.id);
				return update && article.summary_status === 'pending'
					? { ...article, summary_status: update.summary_status }
					: article;
			});
		});
	});

	// "u": the last move, then the one before, and so on.
	function undoLast() {
		const article = articles.find((a) => a.id === moved.at(-1));
		if (article) restore(article);
	}

	async function loadMore() {
		if (!next || loadingMore) return;
		const query = data.query;
		loadingMore = true;
		loadFailed = false;
		try {
			const params = listParams(query);
			params.set('before', next.at);
			params.set('beforeId', String(next.id));
			const response = await fetch(`/api/articles?${params}`);
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			const page: { articles: ArticleItem[]; hasMore: boolean; next: typeof next } = await response.json();
			if (data.query !== query) return;
			const known = new Set(articles.map((a) => a.id));
			articles = [...articles, ...page.articles.filter((a) => !known.has(a.id))];
			hasMore = page.hasMore;
			next = page.next;
		} catch {
			if (data.query !== query) return;
			message = m.feed.loadFailed;
			loadFailed = true;
		} finally {
			loadingMore = false;
		}
	}

	// Fetches the feeds now (the server does it by itself every 30 minutes),
	// then reloads the list. Only the "r" key: reloading the page shows what is
	// already fetched.
	async function refresh() {
		if (refreshing) return;
		refreshing = true;
		message = '';
		try {
			const response = await fetch('/api/sync', { method: 'POST' });
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			await refreshAll();
			selected = -1;
		} catch {
			message = m.feed.refreshFailed;
		} finally {
			refreshing = false;
		}
	}

	// Infinite scroll: the next page loads when the button gets within a screen
	// of the viewport, and again if it is still there after loading.
	function watchEnd(element: HTMLElement) {
		const observer = new IntersectionObserver(([entry]) => (nearEnd = entry.isIntersecting), {
			rootMargin: '0px 0px 100% 0px'
		});
		observer.observe(element);
		return () => {
			observer.disconnect();
			nearEnd = false;
		};
	}

	$effect(() => {
		if (nearEnd && hasMore && !loadingMore && !loadFailed) void loadMore();
	});

	// A new list from the server (view, filter, refresh) starts loading again.
	$effect(() => {
		void data.articles;
		loadFailed = false;
		moved = [];
	});

	async function select(index: number) {
		if (articles.length === 0) return;
		selected = Math.max(0, Math.min(index, articles.length - 1));
		await tick();
		// Inside a closed row of moved ones: that row.
		const rows = [...document.querySelectorAll<HTMLElement>('[data-index]')];
		rows.findLast((row) => Number(row.dataset.index) <= selected)?.scrollIntoView({ block: 'nearest' });
		if (selected === articles.length - 1 && hasMore) void loadMore();
	}

	function onkeydown(event: KeyboardEvent) {
		if (event.metaKey || event.ctrlKey || event.altKey) return;
		const target = event.target as HTMLElement;
		if (target.closest('#listening-queue, dialog[open], input, textarea, select, [contenteditable]')) return;
		if (event.key === 'Enter' && target.closest('a, button')) return;

		if (help.open) {
			if (event.key === 'Escape' || event.key === '?') help.open = false;
			return;
		}

		const current = articles[selected];
		switch (event.key) {
			case 'j':
				void select(selected + 1);
				break;
			case 'k':
				void select(selected - 1);
				break;
			case 'o':
				{
					const url = current && webUrl(current);
					if (url) {
						window.open(url, '_blank', 'noopener');
						read(current);
					}
				}
				break;
			case 'Enter':
				if (current) void goto(articleHref(current.id));
				break;
			case 'e':
				if (current) toggleArchive(current);
				break;
			case 's':
				if (current) void summarize(current);
				break;
			case 'u':
				undoLast();
				break;
			case 'r':
				void refresh();
				break;
			case '/':
				filtersOpen = true;
				void tick().then(() => searchInput?.focus());
				break;
			case '?':
				help.open = true;
				break;
			default:
				return;
		}
		event.preventDefault();
	}
</script>

<svelte:window {onkeydown} />

<svelte:head>
	<title>{m.feed.inbox} · Metafeed</title>
</svelte:head>

<FeedToolbar query={data.query} {feedCount}>
	{#snippet tools()}
		<button
			class="icon-button filter"
			aria-expanded={showFilters}
			aria-controls="filters"
			title={filtering ? m.feed.clearFilters : m.feed.filter}
			onclick={toggleFilters}><Icon name="filter" /></button
		>
	{/snippet}
</FeedToolbar>

{#if showFilters}
	<form
		id="filters"
		class="filters"
		role="search"
		onsubmit={(event) => {
			event.preventDefault();
			search(searchText, 0);
		}}
	>
		<input
			bind:this={searchInput}
			bind:value={searchText}
			type="search"
			name="q"
			placeholder={m.feed.search}
			aria-label={m.feed.search}
			autocomplete="off"
			oninput={() => search(searchText)}
			onkeydown={(event) => {
				if (event.key === 'Escape') {
					event.currentTarget.blur();
					if (!filtering) filtersOpen = false;
				}
			}}
		/>
		<select
			aria-label={m.feed.source}
			value={data.query.source ?? ''}
			onchange={(event) => {
				const source = Number(event.currentTarget.value) || null;
				void goto(listUrl(data.query, { source }), { replace: true, reset: false });
			}}
		>
			<option value="">{m.feed.allSources}</option>
			{#each data.sources as source (source.id)}
				<option value={source.id}>{source.name}</option>
			{/each}
		</select>
	</form>
{/if}

{#if message}
	<p class="error" role="alert">{message}</p>
{/if}

{#if articles.length === 0}
	<p class="empty">
		{#if data.sources.length === 0}
			{m.feed.noSources} <a href="/settings">{m.feed.addFeed}</a> {m.feed.toStart}
		{:else if filtering}
			{m.feed.noResults}
		{:else if data.query.readyOnly}
			{m.feed.noReadySummaries}
		{:else if data.query.status === 'inbox'}
			{m.feed.emptyInbox}
		{:else}
			{m.feed.emptyArchive}
		{/if}
	</p>
{:else}
	<ul class="article-list">
		{#each rows as row (rowKey(row))}
			<li data-index={row.start} animate:flip={{ duration: prefersReducedMotion.current ? 0 : 200 }}>
				{#if !row.moved}
					{const article = $derived(row.items[0])}
					<ArticleCard
						{article}
						feedActions
						query={data.query}
						selected={row.start === selected}
						listen={article.summary_status === 'done' ? listenFor(article) : undefined}
						onarchive={() => toggleArchive(article)}
						onsummary={() => summarize(article)}
						onread={() => read(article)}
					/>
				{:else}
					<MovedRows
						items={row.items.map((a) => ({ key: a.id, what: movedOne(a), title: a.title }))}
						last={movedIn(row).at(-1) ?? row.items[0].id}
						label={movedLabel(row)}
						start={row.start}
						{selected}
						onundo={(id) => {
							const article = row.items.find((a) => a.id === id);
							if (article) restore(article);
						}}
					/>
				{/if}
			</li>
		{/each}
	</ul>

	{#if hasMore}
		<button class="button more" onclick={loadMore} disabled={loadingMore} {@attach watchEnd}>
			{loadingMore ? m.feed.loading : m.feed.loadMore}
		</button>
	{/if}
{/if}



<style>
	.filters {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		align-items: center;
		padding: 0.75rem 0;
	}

	.filters input {
		flex: 1;
		min-width: 10rem;
	}

	.filters select {
		max-width: 45%;
		text-overflow: ellipsis;
	}

	li {
		scroll-margin-bottom: calc(var(--tabbar) + var(--player-height));
	}

	.empty {
		padding: 3rem 0;
		text-align: center;
		color: var(--muted);
	}

	.more {
		display: block;
		margin: 1.5rem auto;
	}


</style>
