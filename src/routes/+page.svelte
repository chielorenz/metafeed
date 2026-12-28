<script lang="ts">
	import { m } from '#lib/i18n/index.js';
	import { onDestroy, tick } from 'svelte';
	import { flip } from 'svelte/animate';
	import { prefersReducedMotion } from 'svelte/motion';
	import { fade } from 'svelte/transition';
	import { SvelteSet } from 'svelte/reactivity';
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
		type ReadySummary,
		type Status
	} from '#lib/articles.js';
	import Icon from '#lib/Icon.svelte';
	import { help } from '#lib/help.svelte.js';
	import { player } from '#lib/player.svelte.js';
	import { summaryTrack } from '#lib/player-track.js';
	import { pollWhileVisible } from '#lib/poll.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// Server data, updated locally by actions and "load more" until the next load.
	let articles = $derived(data.articles);
	let hasMore = $derived(data.hasMore);
	// Where the loaded pages end (the archive is not sorted by publication).
	let next = $derived(data.next);

	let readyIds = $derived(data.readyIds);
	// Ready summaries not yet in the queue or playing: what "Add to queue" would add.
	let readyCount = $derived.by(() => {
		const unavailable = new Set(player.queueRows.map((track) => track.key));
		return readyIds.filter((id) => !unavailable.has(articleHref(id))).length;
	});
	// The server does not know the queue (it is in the browser): until the page
	// is hydrated the count may be off, so the box keeps its place but shows
	// nothing, and the right number appears once, without changing under you.
	let hydrated = $state(false);
	$effect(() => {
		hydrated = true;
	});
	let addingSummaries = $state(false);
	let countRequest = 0;

	async function refreshReadyCount() {
		const query = data.query;
		const request = ++countRequest;
		const params = listParams(query);
		params.set('ids', '1');
		try {
			const response = await fetch(`/api/articles/summaries?${params}`);
			if (!response.ok) return;
			const { ids }: { ids: number[] } = await response.json();
			if (data.query === query && request === countRequest) readyIds = ids;
		} catch {
			// Keep the previous count if the connection is unavailable.
		}
	}

	async function addReadySummaries() {
		if (addingSummaries) return;
		const query = data.query;
		const request = ++countRequest;
		const params = listParams(query);
		addingSummaries = true;
		message = '';
		try {
			const response = await fetch(`/api/articles/summaries?${params}`);
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			const { summaries }: { summaries: ReadySummary[] } = await response.json();
			player.enqueueAll(
				summaries.map((summary) =>
					summaryTrack(summary, () => {
						const article = articles.find((item) => item.id === summary.id);
						if (article) read(article);
						else sendRead(summary.id);
					})
				)
			);
			if (data.query !== query) return;
			if (request === countRequest) readyIds = summaries.map((summary) => summary.id);
		} catch {
			if (data.query === query) message = m.feed.queueFailed;
		} finally {
			addingSummaries = false;
		}
	}

	let selected = $state(-1);
	let loadingMore = $state(false);
	// The "load more" button is near the viewport; a failed load stops the
	// automatic loading until the button is pressed.
	let nearEnd = $state(false);
	let loadFailed = $state(false);
	let refreshing = $state(false);

	// The filter row under the tabs: search and the source filter. Open when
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

	// An article moved out of this list (archived, or back in the list from the
	// archive) stays in its place as a thin row with "Undo", until the list
	// is loaded again. `moved` is their order, for "u".
	let moved = $state<number[]>([]);
	const isMoved = (article: ArticleItem) => article.status !== data.query.status;

	// Moved ones next to each other share one row, "N archived · Undo"
	// (the last one moved), which opens to show them one by one.
	let rows = $derived(listRows(articles, isMoved));
	const expanded = new SvelteSet<number>();
	type Row = (typeof rows)[number];
	// Its ids in the order they were moved.
	const movedIn = (row: Row) => moved.filter((id) => row.items.some((a) => a.id === id));
	const lastMoved = (row: Row) => row.items.find((a) => a.id === movedIn(row).at(-1)) ?? row.items[0];
	// A row of moved ones keeps its key while it grows: the first one moved.
	const rowKey = (row: Row) => (row.moved ? `moved-${movedIn(row)[0] ?? row.items[0].id}` : `article-${row.items[0].id}`);
	const movedLabel = (n: number) =>
		data.query.status === 'inbox' ? m.feed.movedOut(n) : m.feed.movedBack(n);
	const isOpen = (row: Row) => row.items.length > 1 && row.items.some((a) => expanded.has(a.id));
	function setOpen(row: Row, open: boolean) {
		for (const a of row.items) {
			if (open) expanded.add(a.id);
			else expanded.delete(a.id);
		}
	}

	function replace(article: ArticleItem) {
		articles = articles.map((a) =>
			a.id === article.id ? { ...article, read_at: article.read_at ?? a.read_at } : a
		);
	}

	async function change(article: ArticleItem, status: Status) {
		const query = data.query;
		message = '';
		replace({ ...article, status });
		moved = status === data.query.status ? moved.filter((id) => id !== article.id) : [...moved, article.id];
		try {
			// The server copy is the reference (e.g. summary status changed meanwhile).
			const saved = await postArticle(article.id, { status });
			if (data.query === query) replace(saved);
			if (saved.summary_status === 'done') void refreshReadyCount();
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
		void change(article, data.query.status);
	}

	async function summarize(article: ArticleItem) {
		if (article.summary_status) return;
		const query = data.query;
		message = '';
		try {
			const saved = await postArticle(article.id, { summary: true });
			if (data.query === query) {
				articles = articles.map((item) =>
					item.id === saved.id ? { ...item, summary_status: saved.summary_status } : item
				);
				if (saved.summary_status === 'done') void refreshReadyCount();
			}
		} catch {
			if (data.query === query) message = m.feed.summaryFailed;
		}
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
			articles = articles.map((article) => {
				const update = finished.get(article.id);
				return update && article.summary_status === 'pending'
					? { ...article, summary_status: update.summary_status }
					: article;
			});
			void refreshReadyCount();
		});
	});

	// Opened (link, discussion, summary): it stays in the list, dimmed.
	function read(article: ArticleItem) {
		if (article.read_at) return;
		const now = new Date().toISOString();
		articles = articles.map((a) => (a.id === article.id ? { ...a, read_at: now } : a));
		sendRead(article.id);
	}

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

	// A new list from the server (tab, filter, refresh) starts loading again.
	$effect(() => {
		void data.articles;
		loadFailed = false;
		moved = [];
		expanded.clear();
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
		if (target.closest('input, textarea, select, [contenteditable]')) return;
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
	<title>Metafeed</title>
</svelte:head>

<div class="bar">
	<!-- The filters (search, source) stay when switching tab. -->
	<nav class="tabs" aria-label={m.feed.status}>
		{#each [['inbox', m.feed.inbox], ['done', m.feed.archived]] as const as [status, label] (status)}
			<a
				href={listUrl(data.query, { status })}
				aria-current={data.query.status === status ? 'page' : undefined}>{label}</a
			>
		{/each}
	</nav>
	<button
		class={['icon-button', 'filter', { on: filtering }]}
		aria-expanded={showFilters}
		aria-controls="filters"
		title={filtering ? m.feed.clearFilters : m.feed.filter}
		onclick={toggleFilters}><Icon name={showFilters && filtering ? 'close' : 'filter'} /></button
	>
</div>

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

{#if readyCount > 0}
	<div class={['ready-summaries', { unsure: !hydrated }]}>
		<strong>{m.feed.summariesReady(readyCount)}</strong>
		<button class="ghost" onclick={addReadySummaries} disabled={addingSummaries}>
			<Icon name="queue" size={18} />
			{addingSummaries ? m.feed.adding : m.feed.addToQueue}
		</button>
	</div>
{/if}

{#if articles.length === 0}
	<p class="empty">
		{#if data.sources.length === 0}
			{m.feed.noSources} <a href="/settings">{m.feed.addFeed}</a> {m.feed.toStart}
		{:else if filtering}
			{m.feed.noResults}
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
						query={data.query}
						selected={row.start === selected}
						onarchive={() => toggleArchive(article)}
						onsummary={() => summarize(article)}
						onread={() => read(article)}
					/>
				{:else if row.items.length > 1 && !isOpen(row)}
					<!-- Several moved one after the other: one row, the same height
					     however many, to undo the last one or open the group. -->
					{const last = $derived(lastMoved(row))}
					{const inside = $derived(selected >= row.start && selected < row.start + row.items.length)}
					<div class={['moved', { selected: inside }]} in:fade={{ duration: 150 }}>
						<button class="what count" onclick={() => setOpen(row, true)} aria-expanded="false" title={m.feed.showThem}>
							{movedLabel(row.items.length)} <Icon name="down" size={14} />
						</button>
						<span class="which truncate">{last.title}</span>
						<button onclick={() => restore(last)} title={m.feed.undoLast}>{m.feed.undo}</button>
					</div>
				{:else}
					{#if row.items.length > 1}
						<div class="moved">
							<button class="what count" onclick={() => setOpen(row, false)} aria-expanded="true" title={m.feed.groupThem}>
								{movedLabel(row.items.length)} <Icon name="up" size={14} />
							</button>
						</div>
					{/if}
					<!-- Moved out of this list: a thin row in its place, to undo it. -->
					{#each row.items as article, i (article.id)}
						<div
							class={['moved', { selected: row.start + i === selected }]}
							data-index={row.start + i}
							in:fade={{ duration: 150 }}
						>
							<span class="what">{article.status === 'done' ? m.feed.archivedOne : m.feed.movedBackOne}</span>
							<span class="which truncate">{article.title}</span>
							<button onclick={() => restore(article)}>{m.feed.undo}</button>
						</div>
					{/each}
				{/if}
			</li>
		{/each}
	</ul>

	{#if hasMore}
		<button class="more" onclick={loadMore} disabled={loadingMore} {@attach watchEnd}>
			{loadingMore ? m.feed.loading : m.feed.loadMore}
		</button>
	{/if}
{/if}



<style>
	/* Tabs sit on the bottom border; the tools are centered on the row. */
	.bar {
		display: flex;
		justify-content: space-between;
		align-items: flex-end;
		gap: 0.75rem;
		border-bottom: 1px solid var(--border);
	}

	.filter {
		align-self: center;
		margin-right: var(--edge);
	}

	.filters {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		align-items: center;
		padding: 0.75rem 0;
		border-bottom: 1px solid var(--border);
	}

	.filters input {
		flex: 1;
		min-width: 10rem;
	}

	.filters select {
		max-width: 45%;
		text-overflow: ellipsis;
	}



	.tabs {
		display: flex;
		gap: 1.25rem;
	}

	/* Underlined like a tab, on the bar's bottom border; as much space above
	   the label as below it. */
	.tabs a {
		margin-bottom: -1px;
		padding: 0.85rem 0;
		border-bottom: 2px solid transparent;
		color: var(--muted);
		font-size: 0.95rem;
		font-weight: 500;
		text-decoration: none;
	}

	.tabs a:hover {
		color: var(--fg);
	}

	.tabs a[aria-current='page'] {
		border-color: var(--accent);
		color: var(--fg);
		font-weight: 600;
	}

	.ready-summaries {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.25rem 0.75rem;
		margin: 0.75rem 0 0.25rem;
		padding: 0.4rem 0.65rem;
		border-radius: 8px;
		background: var(--surface);
		font-size: 0.9rem;
	}

	li,
	.moved {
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

	.moved {
		display: flex;
		gap: 0.6rem;
		align-items: center;
		padding: 0.35rem 1.25rem;
		color: var(--muted);
		font-size: 0.85rem;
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

	.moved button {
		flex-shrink: 0;
		min-height: 0;
		padding: 0.3rem 0.6rem;
		border: none;
		background: none;
		color: var(--accent);
		font-weight: 600;
	}

	/* "N archived ▾": opens or closes the group. */
	.moved button.count {
		display: inline-flex;
		gap: 0.25rem;
		align-items: center;
		padding: 0.3rem 0;
		color: var(--fg);
		font-weight: 500;
	}

	.ready-summaries.unsure > * {
		visibility: hidden;
	}
</style>
