<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { SvelteSet } from 'svelte/reactivity';
	import ArticleCard from '#lib/ArticleCard.svelte';
	import { postArticle, sendRead, type ArticleItem, type ListQuery } from '#lib/articles.js';
	import { atTime } from '#lib/dates.js';
	import Icon from '#lib/Icon.svelte';
	import { pollWhileVisible } from '#lib/poll.js';
	import Speak from '#lib/Speak.svelte';
	import { count } from '#lib/text.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let recap = $derived(data.recap);
	let picks = $derived(recap?.picks ?? []);
	let pending = $derived(recap?.status === 'pending');
	let summariesPending = $derived(picks.some(({ article }) => article.summary_status === 'pending'));
	let paragraphs = $derived((recap?.text ?? '').split(/\n\s*\n/).filter(Boolean));
	let articleError = $state('');
	const changing = new SvelteSet<number>();
	const inbox: ListQuery = { status: 'inbox', q: null, source: null };

	$effect(() => {
		if (pending || summariesPending) return pollWhileVisible(3000, () => invalidateAll());
	});

	function replace(article: ArticleItem) {
		picks = picks.map((pick) =>
			pick.article.id === article.id
				? { ...pick, article: { ...article, read_at: article.read_at ?? pick.article.read_at } }
				: pick
		);
	}

	async function change(article: ArticleItem, action: Parameters<typeof postArticle>[1]) {
		if (changing.has(article.id)) return;
		changing.add(article.id);
		articleError = '';
		try {
			replace(await postArticle(article.id, action));
		} catch {
			articleError = 'Modifica non riuscita, riprova.';
		} finally {
			changing.delete(article.id);
		}
	}

	function read(article: ArticleItem) {
		if (article.read_at) return;
		replace({ ...article, read_at: new Date().toISOString() });
		sendRead(article.id);
	}
</script>

<svelte:head>
	<title>Recap · Metafeed</title>
</svelte:head>

{#if !recap}
	<p class="intro">Un riassunto degli articoli che hai ancora da leggere.</p>
	<form method="POST" action="?/refresh" {@attach enhance()}>
		<button class="primary">Prepara il recap</button>
	</form>
{:else if pending && !recap.text}
	<p class="intro" role="status">Preparo il recap su {count(data.toRead, 'articolo', 'articoli')} da leggere…</p>
	<div class="skeleton" aria-hidden="true">
		{#each [100, 96, 98, 60, 97, 100, 88, 72] as width, i (i)}
			<span class={{ paragraph: i === 4 }} style:width={`${width}%`}></span>
		{/each}
	</div>
{:else}
	<div class="tools">
		{#if recap.text}
			<Speak text={recap.text} title="Recap" prominent />
		{/if}
		<form method="POST" action="?/refresh" {@attach enhance()}>
			<button
				class={['icon-button', { spinning: pending }]}
				disabled={pending}
				aria-label="Aggiorna il recap"
				title="Aggiorna il recap"><Icon name="refresh" /></button
			>
		</form>
	</div>

	{#if pending}
		<p class="status" role="status">Aggiorno il recap…</p>
	{:else if recap.status === 'failed'}
		<p class="error" role="alert">Aggiornamento non riuscito: {recap.error}</p>
	{/if}

	{#if recap.text}
		<article class="reading-text recap-text" aria-label="Testo del recap">
			{#each paragraphs as paragraph, i (i)}
				<p>{paragraph}</p>
			{/each}
			{#if recap.generatedAt}
				<footer class="status"><time datetime={recap.generatedAt}>Aggiornato {atTime(recap.generatedAt)}</time></footer>
			{/if}
		</article>

		{#if picks.length}
			<section class="picks" aria-labelledby="picks-title">
				<h2 id="picks-title">Da non perdere</h2>
				{#if articleError}
					<p class="error" role="alert">{articleError}</p>
				{/if}
				<ul class="article-list">
					{#each picks as { article, reason } (article.id)}
						<li>
							<ArticleCard
								{article}
								{reason}
								query={inbox}
								shortcuts={false}
								onread={() => read(article)}
								onarchive={() => change(article, { status: article.status === 'done' ? 'inbox' : 'done' })}
								onsummary={() => !article.summary_status && change(article, { summary: true })}
							/>
						</li>
					{/each}
				</ul>
			</section>
		{/if}
	{/if}
{/if}

<style>
	.tools {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem;
		margin: 0.25rem 0 1.25rem;
	}

	.tools form {
		margin-inline-start: auto;
	}

	.intro {
		margin: 0 0 1.25rem;
		color: var(--muted);
	}

	.status {
		color: var(--muted);
		font-size: 0.8rem;
	}

	.recap-text {
		max-width: 64ch;
	}

	.recap-text footer {
		margin-top: 1.15rem;
	}

	.picks {
		margin-top: 2rem;
		padding-top: 1.15rem;
		border-top: 1px solid var(--border);
	}

	.picks h2 {
		margin: 0 0 0.25rem;
		font-size: 1.15rem;
		font-weight: 600;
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

	.skeleton span.paragraph {
		margin-top: 0.4rem;
	}

	@keyframes breathe {
		to {
			opacity: 0.4;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.skeleton span {
			animation: none;
		}
	}
</style>
