<script lang="ts">
	import { enhance } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import { formatDay } from '#lib/dates.js';
	import Speak from '#lib/Speak.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let pending = $derived(data.recap.status === 'pending');

	$effect(() => {
		if (!pending) return;
		const timer = setInterval(() => void refreshAll(), 3000);
		return () => clearInterval(timer);
	});

	let paragraphs = $derived((data.recap.text ?? '').split(/\n\s*\n/).filter(Boolean));

	let listenText = $derived(
		data.recap.speech ??
		[
			data.recap.text ?? '',
			data.picks.length ? 'Articoli da non perdere.' : '',
			...data.picks.map((p) => `${p.article.title}. ${p.reason}`)
		].join('\n')
	);
</script>

<svelte:head>
	<title>Recap {data.recap.date} · Metafeed</title>
</svelte:head>

<p class="back"><a href="/recap">← Tutti i recap</a></p>
<h1 class="page-title">{formatDay(data.recap.date)}</h1>

{#if pending}
	<p class="muted">Sto preparando il recap…</p>
{:else if data.recap.status === 'failed'}
	<p class="error">Recap non riuscito: {data.recap.error}</p>
{:else}
	<Speak text={listenText} title="Recap {data.recap.date}" />

	<div class="text">
		{#each paragraphs as paragraph, i (i)}
			<p>{paragraph}</p>
		{/each}
	</div>

	{#if data.picks.length}
		<h2>Da non perdere</h2>
		<ul>
			{#each data.picks as { article, reason } (article.id)}
				<li>
					<a class="title" href={article.url ?? `/articles/${article.id}`} target="_blank" rel="noopener noreferrer">
						{article.title}
					</a>
					<span class="muted">{article.source}</span>
					<p>{reason}</p>
					<a class="more" href="/articles/{article.id}">Riassunto e domande →</a>
				</li>
			{/each}
		</ul>
	{/if}
{/if}

{#if !pending}
	<form method="POST" action="?/regenerate" {@attach enhance()}>
		<button>Rigenera</button>
	</form>
{/if}

<style>
	h1 {
		text-transform: capitalize;
	}

	.back a,
	.more {
		color: var(--accent);
		text-decoration: none;
		font-size: 0.9rem;
	}

	.text {
		margin: 1rem 0;
		font-size: 1.05rem;
	}

	ul {
		list-style: none;
		padding: 0;
	}

	li {
		padding: 0.75rem 0;
		border-bottom: 1px solid var(--border);
	}

	li p {
		margin: 0.25rem 0;
	}

	.title {
		color: inherit;
		font-weight: 600;
		text-decoration: none;
	}

	.muted {
		font-size: 0.9rem;
	}

	form {
		margin: 2rem 0 4rem;
	}
</style>
