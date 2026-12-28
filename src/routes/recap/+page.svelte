<script lang="ts">
	import { m } from '#lib/i18n/index.js';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { SvelteSet } from 'svelte/reactivity';
	import ArticleCard from '#lib/ArticleCard.svelte';
	import FoxLoader from '#lib/FoxLoader.svelte';
	import { postArticle, sendRead, type ArticleItem, type ListQuery } from '#lib/articles.js';
	import { atTime } from '#lib/dates.js';
	import Icon from '#lib/Icon.svelte';
	import { pollWhileVisible } from '#lib/poll.js';
	import Speak from '#lib/Speak.svelte';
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
			articleError = m.recap.changeFailed;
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
	<title>{m.nav.recap} · Metafeed</title>
</svelte:head>

{#if !recap}
	<p class="intro">{m.recap.intro}</p>
	<form method="POST" action="?/refresh" {@attach enhance()}>
		<button class="primary">{m.recap.prepare}</button>
	</form>
{:else if pending && !recap.text}
	<div class="preparing">
		<FoxLoader size="10rem" />
		<p class="intro" role="status">{m.recap.preparing(data.toRead)}</p>
	</div>
{:else}
	<!-- While a new one is written, the old recap stays in place behind a veil,
	     not usable, with the fox in the middle of the screen. -->
	<div class="recap-area">
		<div class={['old', { stale: pending }]} inert={pending}>
			<div class="tools">
				{#if recap.text}
					<Speak text={recap.text} title={m.nav.recap} prominent />
				{/if}
				<form method="POST" action="?/refresh" {@attach enhance()}>
					<button class="icon-button" aria-label={m.recap.refresh} title={m.recap.refresh}><Icon name="refresh" /></button>
				</form>
			</div>

			{#if recap.status === 'failed'}
				<p class="error" role="alert">{m.recap.failed(recap.error ?? '')}</p>
			{/if}

			{#if recap.text}
				<article class="reading-text recap-text" aria-label={m.recap.text}>
					{#each paragraphs as paragraph, i (i)}
						<p>{paragraph}</p>
					{/each}
					{#if recap.generatedAt}
						<footer class="status"><time datetime={recap.generatedAt}>{m.recap.updated(atTime(recap.generatedAt))}</time></footer>
					{/if}
				</article>

				{#if picks.length}
					<section class="picks" aria-labelledby="picks-title">
						<h2 id="picks-title">{m.recap.picks}</h2>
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
		</div>
		{#if pending}
			<div class="veil">
				<div class="preparing">
					<FoxLoader size="10rem" />
					<p class="intro" role="status">{m.recap.refreshing}</p>
				</div>
			</div>
		{/if}
	</div>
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

	/* When the recap was written, under its text. */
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

	/* In the middle of the space under the header. */
	.preparing {
		display: grid;
		align-content: center;
		justify-items: center;
		gap: 0.75rem;
		min-height: 55dvh;
		text-align: center;
	}

	.recap-area {
		position: relative;
	}

	/* The old recap, faded and blurred while the new one is written. The blur
	   is on the content itself (not a backdrop-filter on a layer over it), so it
	   fades out past its edges instead of stopping at a hard line. */
	.old.stale {
		filter: blur(2px);
		opacity: 0.3;
	}

	/* Over the old recap, as tall as it (at least the fox's space). The fox
	   sticks to the middle of the screen while the old recap scrolls under. */
	.veil {
		position: absolute;
		inset: 0;
		min-height: 55dvh;
	}

	.veil .preparing {
		position: sticky;
		top: calc(50dvh - 14rem);
	}
</style>
