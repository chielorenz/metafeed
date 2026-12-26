<script lang="ts">
	import { tick } from 'svelte';
	import { slide } from 'svelte/transition';
	import { goto, refreshAll } from '$app/navigation';
	import ArticleCard from '#lib/ArticleCard.svelte';
	import { listParams, listUrl, type ArticleItem, type Status } from '#lib/articles.js';
	import Icon from '#lib/Icon.svelte';
	import ShortcutsHelp from '#lib/ShortcutsHelp.svelte';
	import { timeAgo } from '#lib/dates.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// Server data, updated locally by actions and "load more" until the next load.
	let articles = $derived(data.articles);
	let hasMore = $derived(data.hasMore);

	let selected = $state(-1);
	let loadingMore = $state(false);
	let refreshing = $state(false);
	let showHelp = $state(false);
	let message = $state('');

	type Undo = { article: ArticleItem; index: number; label: string };
	let undo = $state<Undo | null>(null);
	let undoTimer: ReturnType<typeof setTimeout> | undefined;

	const labels: Record<Status, string> = {
		read: 'Segnato come letto',
		unread: 'Segnato da leggere'
	};

	// Puts the article in the list (or removes it) according to the current filter.
	function place(article: ArticleItem, index: number) {
		const rest = articles.filter((a) => a.id !== article.id);
		if (data.query.status === article.status) {
			rest.splice(Math.min(index, rest.length), 0, article);
		}
		articles = rest;
		if (selected >= articles.length) selected = articles.length - 1;
	}

	// Changes an article on the server; returns its updated copy.
	async function post(id: number, body: { status: Status } | { summary: true }) {
		const response = await fetch(`/api/articles/${id}`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(body)
		});
		if (!response.ok) throw new Error(`HTTP ${response.status}`);
		return (await response.json()) as ArticleItem;
	}

	async function change(article: ArticleItem, status: Status, index: number) {
		const previous = article;
		place({ ...article, status }, index);
		try {
			// The server copy is the reference (e.g. summary status changed meanwhile).
			const updated = await post(article.id, { status });
			if (articles.some((a) => a.id === article.id)) place(updated, index);
		} catch {
			place(previous, index);
			message = 'Salvataggio non riuscito, riprova.';
			return false;
		}
		return true;
	}

	// Same action twice toggles back to "unread".
	async function act(article: ArticleItem, target: Exclude<Status, 'unread'>) {
		const status = article.status === target ? 'unread' : target;
		const index = articles.findIndex((a) => a.id === article.id);
		message = '';
		if (!(await change(article, status, index))) return;

		clearTimeout(undoTimer);
		undo = { article, index, label: labels[status] };
		undoTimer = setTimeout(() => (undo = null), 5000);
	}

	// The card stays where it is, now with the summary badge.
	async function summarize(article: ArticleItem) {
		if (article.summary_status) return;
		message = '';
		try {
			const updated = await post(article.id, { summary: true });
			articles = articles.map((a) => (a.id === updated.id ? updated : a));
		} catch {
			message = 'Richiesta del riassunto non riuscita, riprova.';
		}
	}

	async function undoLast() {
		if (!undo) return;
		const { article, index } = undo;
		undo = null;
		clearTimeout(undoTimer);
		await change(article, article.status, index);
	}

	async function loadMore() {
		const last = articles.at(-1);
		if (!last || loadingMore) return;
		loadingMore = true;
		try {
			const params = listParams(data.query);
			params.set('status', data.query.status);
			params.set('before', last.published_at);
			params.set('beforeId', String(last.id));
			const response = await fetch(`/api/articles?${params}`);
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			const page: { articles: ArticleItem[]; hasMore: boolean } = await response.json();
			const known = new Set(articles.map((a) => a.id));
			articles = [...articles, ...page.articles.filter((a) => !known.has(a.id))];
			hasMore = page.hasMore;
		} catch {
			message = 'Caricamento non riuscito, riprova.';
		} finally {
			loadingMore = false;
		}
	}

	// Fetches the feeds now, then reloads the list.
	async function refresh() {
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

		if (showHelp) {
			if (event.key === 'Escape' || event.key === '?') showHelp = false;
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
				if (current?.url) window.open(current.url, '_blank', 'noopener');
				break;
			case 'Enter':
				if (current) void goto(`/articles/${current.id}`);
				break;
			case 'e':
				if (current) void act(current, 'read');
				break;
			case 's':
				if (current) void summarize(current);
				break;
			case 'u':
				void undoLast();
				break;
			case 'r':
				void refresh();
				break;
			case '?':
				showHelp = true;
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
	<p class="status">
		<strong>{data.count} {data.query.status === 'unread' ? 'da leggere' : 'letti'}</strong>
		{#if refreshing}
			· aggiorno…
		{:else if data.lastSync}
			· aggiornato {timeAgo(data.lastSync)}
		{/if}
	</p>
	<div class="tools">
		<button class="icon-button" onclick={refresh} disabled={refreshing} title="Aggiorna i feed (r)">
			<Icon name="refresh" />
		</button>
		<button class="icon-button help" onclick={() => (showHelp = true)} title="Scorciatoie (?)">?</button>
	</div>
</div>

{#if data.tagName || data.sourceName}
	<div class="active">
		{#if data.sourceName}
			<a href={listUrl(data.query, { source: null })} title="Togli il filtro">{data.sourceName} <Icon name="close" size={14} /></a>
		{/if}
		{#if data.tagName}
			<a href={listUrl(data.query, { tag: null })} title="Togli il filtro">{data.tagName} <Icon name="close" size={14} /></a>
		{/if}
	</div>
{/if}

{#if message}
	<p class="error" role="alert">{message}</p>
{/if}

{#if articles.length === 0}
	<p class="empty">
		{#if data.sources === 0}
			Nessuna fonte. <a href="/settings">Aggiungi un feed</a> per iniziare.
		{:else if data.query.tag || data.query.source}
			Nessun articolo con questi filtri.
		{:else if data.query.status === 'unread'}
			Hai letto tutto.
		{:else}
			Nessun articolo letto.
		{/if}
	</p>
{:else}
	<ul>
		{#each articles as article, index (article.id)}
			<li data-index={index} out:slide={{ duration: 200 }}>
				<ArticleCard
					{article}
					query={data.query}
					selected={index === selected}
					onstatus={(target) => act(article, target)}
					onsummary={() => summarize(article)}
				/>
			</li>
		{/each}
	</ul>

	{#if hasMore}
		<button class="more" onclick={loadMore} disabled={loadingMore}>
			{loadingMore ? 'Carico…' : 'Carica altri'}
		</button>
	{/if}
{/if}

{#if undo}
	<div class="toast" role="status">
		<span>{undo.label}</span>
		<button onclick={undoLast}>Annulla</button>
	</div>
{/if}

{#if showHelp}
	<ShortcutsHelp onclose={() => (showHelp = false)} />
{/if}

<style>
	.tools {
		display: flex;
		gap: 0.25rem;
	}

	/* The keyboard help is useless on touch screens. */
	@media (hover: none) {
		.help {
			display: none;
		}
	}

	.bar {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.75rem;
		padding: 0.75rem 0;
		border-bottom: 1px solid var(--border);
	}

	.status {
		margin: 0;
		color: var(--muted);
		font-size: 0.85rem;
	}

	.status strong {
		color: var(--accent);
		font-weight: 600;
	}

	.active {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
		margin: 0.75rem 0 0.25rem;
	}

	.active a {
		display: inline-flex;
		gap: 0.35rem;
		align-items: center;
		padding: 0.25rem 0.75rem;
		border-radius: 999px;
		background: var(--accent-soft);
		color: var(--accent);
		font-size: 0.85rem;
		font-weight: 500;
		text-decoration: none;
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

	.toast {
		position: fixed;
		left: calc(50% + var(--sidebar) / 2);
		bottom: calc(var(--tabbar) + 1rem);
		transform: translateX(-50%);
		display: flex;
		align-items: center;
		gap: 1rem;
		padding: 0.5rem 0.5rem 0.5rem 1rem;
		border-radius: 8px;
		background: var(--fg);
		color: var(--bg);
		box-shadow: 0 4px 16px rgb(0 0 0 / 0.25);
		z-index: 20;
	}

	.toast button {
		border: none;
		background: transparent;
		color: var(--accent);
		font-weight: 600;
	}
</style>
