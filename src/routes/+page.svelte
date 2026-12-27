<script lang="ts">
	import { tick } from 'svelte';
	import { fade } from 'svelte/transition';
	import { goto, refreshAll } from '$app/navigation';
	import ArticleCard from '#lib/ArticleCard.svelte';
	import {
		listParams,
		listUrl,
		postArticle,
		sendRead,
		webUrl,
		type ArticleItem,
		type Status
	} from '#lib/articles.js';
	import Icon from '#lib/Icon.svelte';
	import { help } from '#lib/help.svelte.js';
	import { player, summaryTrack } from '#lib/player.svelte.js';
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
	// archive) stays in its place as a thin row with "Annulla", until the list
	// is loaded again. `moved` is their order, for "u".
	let moved = $state<number[]>([]);
	const isMoved = (article: ArticleItem) => article.status !== data.query.status;

	function replace(article: ArticleItem) {
		articles = articles.map((a) => (a.id === article.id ? article : a));
	}

	async function change(article: ArticleItem, status: Status) {
		message = '';
		replace({ ...article, status });
		moved = status === data.query.status ? moved.filter((id) => id !== article.id) : [...moved, article.id];
		try {
			// The server copy is the reference (e.g. summary status changed meanwhile).
			replace(await postArticle(article.id, { status }));
		} catch {
			replace(article);
			moved = moved.filter((id) => id !== article.id);
			message = 'Salvataggio non riuscito, riprova.';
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

	// The card stays where it is, now with the summary badge; the summary goes
	// at the end of the listening queue (played once it is written).
	async function summarize(article: ArticleItem) {
		if (article.summary_status) return;
		message = '';
		try {
			replace(await postArticle(article.id, { summary: true }));
			player.enqueue(summaryTrack(article, () => read(article)));
		} catch {
			message = 'Richiesta del riassunto non riuscita, riprova.';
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
		const ids = pending;
		const timer = setInterval(async () => {
			if (document.hidden) return;
			try {
				const response = await fetch(`/api/articles?ids=${ids}`);
				if (!response.ok) return;
				const { articles: fresh }: { articles: ArticleItem[] } = await response.json();
				const status = new Map(fresh.map((a) => [a.id, a.summary_status]));
				articles = articles.map((a) =>
					status.has(a.id) && status.get(a.id) !== a.summary_status
						? { ...a, summary_status: status.get(a.id)! }
						: a
				);
			} catch {
				// offline: try again at the next tick
			}
		}, 4000);
		return () => clearInterval(timer);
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
		loadingMore = true;
		loadFailed = false;
		try {
			const params = listParams(data.query);
			params.set('status', data.query.status);
			params.set('before', next.at);
			params.set('beforeId', String(next.id));
			const response = await fetch(`/api/articles?${params}`);
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			const page: { articles: ArticleItem[]; hasMore: boolean; next: typeof next } = await response.json();
			const known = new Set(articles.map((a) => a.id));
			articles = [...articles, ...page.articles.filter((a) => !known.has(a.id))];
			hasMore = page.hasMore;
			next = page.next;
		} catch {
			message = 'Caricamento non riuscito, riprova.';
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
			message = 'Aggiornamento non riuscito, riprova.';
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
	});

	async function select(index: number) {
		if (articles.length === 0) return;
		selected = Math.max(0, Math.min(index, articles.length - 1));
		await tick();
		document.querySelector(`[data-index="${selected}"]`)?.scrollIntoView({ block: 'nearest' });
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
				if (current) void goto(`/articles/${current.id}`);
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

<h1 class="page-title">Feed</h1>

<div class="bar">
	<!-- The filters (search, source) stay when switching tab. -->
	<nav class="tabs" aria-label="Stato">
		{#each [['inbox', 'In arrivo'], ['done', 'Archiviati']] as const as [status, label] (status)}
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
		title={filtering ? 'Togli i filtri' : 'Cerca e filtra (/)'}
		onclick={toggleFilters}><Icon name={showFilters && filtering ? 'close' : 'filter'} size={20} /></button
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
			placeholder="Cerca"
			aria-label="Cerca"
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
			aria-label="Fonte"
			value={data.query.source ?? ''}
			onchange={(event) => {
				const source = Number(event.currentTarget.value) || null;
				void goto(listUrl(data.query, { source }), { replace: true, reset: false });
			}}
		>
			<option value="">Tutte le fonti</option>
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
			Nessuna fonte. <a href="/settings">Aggiungi un feed</a> per iniziare.
		{:else if filtering}
			Nessun articolo trovato.
		{:else if data.query.status === 'inbox'}
			Lista vuota: hai archiviato tutto.
		{:else}
			Nessun articolo archiviato.
		{/if}
	</p>
{:else}
	<ul>
		{#each articles as article, index (article.id)}
			<li data-index={index}>
				{#if isMoved(article)}
					<!-- Moved out of this list: a thin row in its place, to undo it. -->
					<div class={['moved', { selected: index === selected }]} in:fade={{ duration: 150 }}>
						<span class="what">{article.status === 'done' ? 'Archiviato' : 'Rimesso in lista'}</span>
						<span class="which">{article.title}</span>
						<button onclick={() => restore(article)}>Annulla</button>
					</div>
				{:else}
					<ArticleCard
						{article}
						query={data.query}
						selected={index === selected}
						onarchive={() => toggleArchive(article)}
						onsummary={() => summarize(article)}
						onread={() => read(article)}
					/>
				{/if}
			</li>
		{/each}
	</ul>

	{#if hasMore}
		<button class="more" onclick={loadMore} disabled={loadingMore} {@attach watchEnd}>
			{loadingMore ? 'Carico…' : 'Carica altri'}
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
		color: var(--muted);
	}

	.filter.on {
		color: var(--accent);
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




	ul {
		list-style: none;
		margin: 0 -1.25rem;
		padding: 0;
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
		position: relative;
		display: flex;
		gap: 0.6rem;
		align-items: center;
		padding: 0.35rem 1.25rem;
		color: var(--muted);
		font-size: 0.85rem;
	}

	/* The same inset divider as the cards. */
	.moved::after {
		content: '';
		position: absolute;
		inset: auto 1.25rem 0;
		border-bottom: 1px solid var(--border);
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
		overflow: hidden;
		flex: 1;
		min-width: 0;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.moved button {
		flex-shrink: 0;
		padding: 0.3rem 0.6rem;
		border: none;
		background: none;
		color: var(--accent);
		font-weight: 600;
	}
</style>
