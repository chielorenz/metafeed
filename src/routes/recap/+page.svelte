<script lang="ts">
	import { m } from '#lib/i18n/index.js';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { SvelteSet } from 'svelte/reactivity';
	import ArticleCard from '#lib/ArticleCard.svelte';
	import FoxLoader from '#lib/FoxLoader.svelte';
	import { postArticle, sendRead, type ArticleItem, type ListQuery, type Status } from '#lib/articles.js';
	import { atTime } from '#lib/dates.js';
	import Icon from '#lib/Icon.svelte';
	import { recapTrack } from '#lib/player-track.js';
	import { pollWhileVisible } from '#lib/poll.js';
	import { queue } from '#lib/queue.svelte.js';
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
		return pollWhileVisible(pending || summariesPending ? 3000 : 15000, () => invalidateAll());
	});

	const track = recapTrack();
	let queued = $derived(queue.view(data.queue).some((entry) => entry.key === track.key));

	function replace(article: ArticleItem) {
		picks = picks.map((pick) => (pick.article.id === article.id ? { ...pick, article } : pick));
	}

	function read(article: ArticleItem) {
		if (article.read_at) return;
		replace({ ...article, read_at: new Date().toISOString() });
		sendRead(article.id);
	}

	// Archive (or back to the feed), or into the queue (✦): the queue follows.
	async function change(article: ArticleItem, status: Status) {
		if (changing.has(article.id)) return;
		changing.add(article.id);
		articleError = '';
		try {
			replace(await postArticle(article.id, { status }));
			await queue.load();
		} catch {
			articleError = m.recap.changeFailed;
		} finally {
			changing.delete(article.id);
		}
	}
</script>

<svelte:head>
	<title>{m.nav.recap} · Metafeed</title>
</svelte:head>

{#if queue.error}
	<p class="error" role="alert">{queue.error}</p>
{/if}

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
			{#snippet refresh()}
				<form class="refresh" method="POST" action="?/refresh" {@attach enhance()}>
					<button class="icon-button" aria-label={m.recap.refresh} title={m.recap.refresh}><Icon name="refresh" /></button>
				</form>
			{/snippet}
			<div class="tools">
				{#if recap.text}
					<Speak {track}>
						{#snippet actions()}
							<button class="icon-button toggle" aria-pressed={queued} aria-label={m.player.inQueue}
								title={queued ? m.player.removeFromQueue : m.player.addToQueue}
								onclick={() => queue.changeRecap(queued ? 'remove' : 'add')}>
								<Icon name={queued ? 'queued' : 'queue'} />
								<span>{queued ? m.player.inQueue : m.player.addToQueue}</span>
							</button>
							<form method="POST" action="?/seen" {@attach enhance()}>
								<button class="icon-button toggle" name="seen" value={String(!recap.seen)}
									aria-pressed={recap.seen} aria-label={m.recap.markSeen}
									title={recap.seen ? m.recap.markUnread : m.recap.markSeen}>
									<Icon name="check" />
									<span>{recap.seen ? m.recap.seen : m.recap.markSeen}</span>
								</button>
							</form>
							{@render refresh()}
						{/snippet}
					</Speak>
				{:else}
					{@render refresh()}
				{/if}
			</div>

			{#if recap.generatedAt}
				<p class="status">
					<time datetime={recap.generatedAt}>{m.recap.updated(atTime(recap.generatedAt))}</time>
				</p>
			{/if}

			{#if recap.status === 'failed'}
				<p class="error" role="alert">{m.recap.failed(recap.error ?? '')}</p>
			{/if}

			{#if recap.text}
				<article class="reading-text recap-text" aria-label={m.recap.text}>
					{#each paragraphs as paragraph, i (i)}
						<p>{paragraph}</p>
					{/each}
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
										onarchive={() => change(article, article.status === 'done' ? 'inbox' : 'done')}
										onsummary={() => change(article, 'queue')}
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
		--speak-gap: 0.35rem;
		margin: 0 0 0.75rem;
	}

	.toggle span {
		display: none;
	}

	.refresh {
		margin-inline-start: auto;
		width: fit-content;
	}

	@media (min-width: 640px) {
		.tools .toggle {
			display: inline-flex;
			align-items: center;
			justify-content: center;
			gap: 0.4rem;
			inline-size: auto;
			padding-inline: 0.6rem;
			white-space: nowrap;
		}

		.toggle span {
			display: inline;
		}
	}

	.intro {
		margin: 0 0 1.25rem;
		color: var(--muted);
	}

	.status {
		color: var(--muted);
		font-size: var(--text-xs);
	}

	.recap-text {
		max-width: 64ch;
	}

	.picks {
		margin-top: 2rem;
		padding-top: 1.15rem;
	}

	.picks h2 {
		margin: 0 0 0.25rem;
		font-size: var(--text-lg);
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
