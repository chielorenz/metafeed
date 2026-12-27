<script lang="ts">
	// The recap: what is still to read, in brief, to read or listen to, with the
	// articles not to miss. It refreshes by itself at set times; ⟳ refreshes it
	// now. At the end, the articles it covers can be archived all at once.
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { originalUrl, sendRead } from '#lib/articles.js';
	import { atTime } from '#lib/dates.js';
	import Icon from '#lib/Icon.svelte';
	import { count } from '#lib/text.js';
	import Speak from '#lib/Speak.svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let recap = $derived(data.recap);
	let pending = $derived(recap?.status === 'pending');

	$effect(() => {
		if (!pending) return;
		const timer = setInterval(() => void invalidateAll(), 3000);
		return () => clearInterval(timer);
	});

	let paragraphs = $derived((recap?.text ?? '').split(/\n\s*\n/).filter(Boolean));

	let listenText = $derived(
		recap?.speech ??
			[
				recap?.text ?? '',
				recap?.picks.length ? 'Articoli da non perdere.' : '',
				...(recap?.picks ?? []).map((p) => `${p.article.title}. ${p.reason}`)
			].join('\n')
	);

	// Opened here: dimmed at once, as in the list.
	const opened = new SvelteSet<number>();
	function read(id: number) {
		opened.add(id);
		sendRead(id);
	}

	let archived = $derived(form && 'archived' in form ? (form.archived ?? []) : []);
	const articles = (n: number) => count(n, 'articolo', 'articoli');
</script>

<svelte:head>
	<title>Recap · Metafeed</title>
</svelte:head>

<!-- No visible title, as in the feed: the section is in the navigation. -->
<h1 class="visually-hidden">Recap</h1>

{#if recap}
	<!-- When it was written and on what on the left; listen, queue and
	     refresh on the right. -->
	<div class="tools">
		<span class="when">
			{#if pending}
				Aggiorno il recap…
			{:else if recap.generatedAt}
				Recap aggiornato {atTime(recap.generatedAt)} su {articles(recap.covered)}
			{/if}
		</span>
		{#if recap.text}
			<Speak text={listenText} title="Recap" compact />
		{/if}
		<form method="POST" action="?/refresh" {@attach enhance()}>
			<button class={['icon-button', { spinning: pending }]} disabled={pending} title="Aggiorna ora"
				><Icon name="refresh" size={18} /></button
			>
		</form>
	</div>
{/if}

{#if !recap}
	<p class="intro">
		Un riassunto di quello che hai ancora da leggere, con gli articoli da non perdere. Si aggiorna da solo
		più volte al giorno.
	</p>
	<form method="POST" action="?/refresh" {@attach enhance()}>
		<button>Preparalo ora</button>
	</form>
{:else if pending && !recap.text}
	<!-- The first one, being written: the shape of what is coming. -->
	<p class="intro">
		Leggo {articles(data.toRead)} da leggere e scrivo il recap: di solito ci vuole meno di un minuto.
	</p>
	<div class="skeleton" aria-hidden="true">
		{#each [100, 96, 98, 60] as width, i (i)}<span style:width="{width}%"></span>{/each}
		<span class="gap"></span>
		{#each [97, 100, 88, 72] as width, i (i)}<span style:width="{width}%"></span>{/each}
	</div>
{:else}
	{#if recap.status === 'failed'}
		<p class="error">Aggiornamento non riuscito: {recap.error}</p>
	{/if}

	{#if recap.text}
		<div class={['body', { stale: pending }]}>

		<div class="text">
			{#each paragraphs as paragraph, i (i)}
				<p>{paragraph}</p>
			{/each}
		</div>

		{#if recap.picks.length}
			<h2 class="label">Da non perdere</h2>
			<ul>
				{#each recap.picks as { article, reason } (article.id)}
					<li class={{ read: article.read_at || opened.has(article.id) }}>
						<div class="meta">
							<span class="source">{article.source}</span>
							{#if article.comments_url}
								<a
									class="icon-button"
									href={article.comments_url}
									target="_blank"
									rel="noopener noreferrer"
									title="Discussione"
									onclick={() => read(article.id)}><Icon name="comment" size={16} /></a
								>
							{/if}
							<a class="icon-button" href="/articles/{article.id}" title="Riassunto e domande"
								><Icon name="sparkle" size={16} /></a
							>
						</div>
						<a
							class="title"
							href={originalUrl(article) ?? `/articles/${article.id}`}
							target="_blank"
							rel="noopener noreferrer"
							onclick={() => read(article.id)}>{article.title}</a
						>
						<p class="reason">{reason}</p>
					</li>
				{/each}
			</ul>
		{/if}

		<!-- Done with it: clear the list of what it covers (undo right after). -->
		{#if archived.length}
			<form class="done" method="POST" action="?/restore" {@attach enhance()}>
				<input type="hidden" name="ids" value={archived.join(',')} />
				Archiviati {articles(archived.length)} · <button class="link">Annulla</button>
			</form>
		{:else if recap.inList.length}
			<form class="done" method="POST" action="?/archive" {@attach enhance()}>
				<button>Archivia {recap.inList.length === 1 ? "l'articolo" : `i ${recap.inList.length} articoli`} del recap</button>
			</form>
		{/if}
		</div>
	{/if}
{/if}

<style>
	.tools {
		display: flex;
		gap: 0.15rem;
		align-items: center;
		margin: 0.75rem var(--edge) 0.75rem 0;
	}

	.when {
		overflow: hidden;
		flex: 1;
		margin-right: 0.5rem;
		color: var(--muted);
		font-size: 0.85rem;
		white-space: nowrap;
		text-overflow: ellipsis;
	}


	.intro {
		margin: 0 0 1.25rem;
		color: var(--muted);
	}

	.skeleton {
		display: grid;
		gap: 0.7rem;
		margin-top: 1.5rem;
	}

	.skeleton span {
		height: 0.8rem;
		border-radius: 4px;
		background: var(--surface);
		animation: breathe 1.4s ease-in-out infinite alternate;
	}

	.skeleton .gap {
		height: 0.4rem;
		background: none;
	}

	@keyframes breathe {
		to {
			opacity: 0.4;
		}
	}

	/* The old version while the new one is written. */
	.body {
		transition: opacity 0.2s;
	}

	.body.stale {
		opacity: 0.55;
	}

	.text {
		margin: 1rem 0 2rem;
		font-size: 1.05rem;
		line-height: 1.6;
	}

	ul {
		margin: 0.5rem 0 1.5rem;
		padding: 0;
		list-style: none;
	}

	li {
		padding: 0.6rem 0 0.8rem;
		border-bottom: 1px solid var(--border);
	}

	li.read {
		opacity: 0.5;
	}

	.meta {
		display: flex;
		gap: 0.1rem;
		align-items: center;
		margin-right: var(--edge);
		color: var(--muted);
		font-size: 0.85rem;
	}

	.source {
		flex: 1;
		font-weight: 500;
	}

	.title {
		display: block;
		color: var(--fg);
		font-weight: 600;
		line-height: 1.35;
		text-decoration: none;
	}

	.reason {
		margin: 0.25rem 0 0;
		color: var(--muted);
		font-size: 0.92rem;
	}

	.done {
		margin: 1.5rem 0 3rem;
		color: var(--muted);
		font-size: 0.9rem;
	}
</style>
