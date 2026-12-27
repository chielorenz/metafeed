<script lang="ts">
	import { enhance } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import Icon from '#lib/Icon.svelte';
	import { player, summaryTrack } from '#lib/player.svelte.js';
	import Speak from '#lib/Speak.svelte';
	import { summarySpeech } from '#lib/speech.js';
	import { timeAgo } from '#lib/dates.js';
	import type { PageProps, SubmitFunction } from './$types';

	let { data, form }: PageProps = $props();

	let article = $derived(data.article);
	// The image URL that failed to load (the component may show another article later).
	let brokenImage = $state<string | null>(null);

	// Asking for the summary also puts it at the end of the listening queue
	// (played once it is written).
	const queueSummary: SubmitFunction = () => {
		const track = summaryTrack(article);
		return async ({ result, update }) => {
			if (result.type === 'success') player.enqueue(track);
			await update();
		};
	};

	let waiting = $derived(article.summary_status === 'pending' || data.answering);

	// While the LLM works, reload the page data every few seconds.
	$effect(() => {
		if (!waiting) return;
		const timer = setInterval(() => void refreshAll(), 3000);
		return () => clearInterval(timer);
	});

	const tokens = (n: number) => n.toLocaleString('it-IT');
	let usage = $derived(data.summary?.usage);

	let summaryText = $derived(data.summary ? summarySpeech(data.summary) : '');

	let chatEnd: HTMLElement | undefined = $state();
	$effect(() => {
		void data.messages.length;
		chatEnd?.scrollIntoView({ block: 'nearest' });
	});

	const number = (i: number) => String(i + 1).padStart(2, '0');
</script>

<svelte:head>
	<title>{article.title} · Metafeed</title>
</svelte:head>

<article>
	<p class="meta">
		{article.source} · <time datetime={article.published_at}>{timeAgo(article.published_at)}</time>
	</p>

	{#if article.image_url && article.image_url !== brokenImage}
		<img
			class="cover"
			src={article.image_url}
			alt=""
			referrerpolicy="no-referrer"
			onerror={() => (brokenImage = article.image_url)}
		/>
	{/if}

	<h1>{article.title}</h1>

	{#if data.excerpt}
		<p class="excerpt">{data.excerpt}</p>
	{/if}

	<div class="buttons">
		{#if article.comments_url}
			<a class="primary" href={article.comments_url} target="_blank" rel="noopener noreferrer">
				Discussione <Icon name="external" size={15} />
			</a>
		{/if}
		{#if article.url && article.url !== article.comments_url}
			<a
				class={article.comments_url ? 'outline' : 'primary'}
				href={article.url}
				target="_blank"
				rel="noopener noreferrer"
			>
				Originale <Icon name="external" size={15} />
			</a>
		{/if}
		{#if !article.summary_status}
			<form method="POST" action="?/summarize" {@attach enhance(queueSummary)}>
				<button class="summarize"><Icon name="sparkle" size={15} /> Riassumi</button>
			</form>
		{/if}
		<!-- A toggle, like the archive button on the list card: pressed means archived. -->
		<form class="status" method="POST" action="?/status" {@attach enhance()}>
			<button
				name="status"
				value={article.status === 'done' ? 'inbox' : 'done'}
				aria-pressed={article.status === 'done'}
				title={article.status === 'done' ? 'Rimetti in lista' : 'Togli dalla lista'}
			>
				<Icon name="archive" size={15} /> Archiviato
			</button>
		</form>
	</div>

	<!-- Before it is requested there is nothing to show: "Riassumi" is in the buttons. -->
	{#if article.summary_status}
		<section class="summary">
			<h2 class="label accent">Riassunto IA</h2>
			{#if data.summary}
				<div class="listen"><Speak text={summaryText} title={article.title} key="/articles/{article.id}" /></div>
				{#if data.summary.verdict}
					<p class="verdict">{data.summary.verdict}</p>
				{/if}
				<h3 class="label">In breve</h3>
				<p>{data.summary.tldr}</p>
				{#if data.summary.points.length}
					<h3 class="label">Concetti chiave</h3>
					<ol>
						{#each data.summary.points as point, i (i)}
							<li><span class="n">{number(i)}</span>{point}</li>
						{/each}
					</ol>
				{/if}
				{#if data.summary.moral}
					<h3 class="label">La morale</h3>
					<p>{data.summary.moral}</p>
				{/if}
				<p class="note">
					Generato con IA. Consulta la fonte per il contesto.
					{#if usage}
						<br />{usage.model}: {tokens(usage.input)} token in ingresso{usage.cached
							? ` (${tokens(usage.cached)} dalla cache)`
							: ''}, {tokens(usage.output)} in uscita{usage.costUsd
							? ` · ${usage.costUsd.toLocaleString('it-IT', { maximumFractionDigits: 3 })} $ a prezzi API`
							: ''}
					{/if}
				</p>
				<form method="POST" action="?/resummarize" {@attach enhance()}>
					<button class="small redo">↻ Rifai il riassunto</button>
				</form>
			{:else if article.summary_status === 'pending'}
				<p class="muted">Sto leggendo l'articolo e preparando il riassunto…</p>
			{:else if article.summary_status === 'failed'}
				<p class="error">Riassunto non riuscito: {data.summaryError}</p>
				<form method="POST" action="?/summarize" {@attach enhance(queueSummary)}>
					<button>Riprova</button>
				</form>
			{/if}
		</section>
	{/if}

	<!-- Questions need something to talk about: shown once there is a summary. -->
	{#if data.summary || data.messages.length}
		<section class="chat">
			<h2 class="label">Domande</h2>
			{#each data.messages as message (message.id)}
				<div class={['message', message.role]}>
					{#each message.content.split(/\n\s*\n/) as paragraph, i (i)}
						<p>{paragraph}</p>
					{/each}
					{#if message.role === 'assistant'}
						<Speak text={message.content} title="Risposta · {article.title}" />
					{/if}
				</div>
			{/each}
			{#if data.answering}
				<p class="muted">Sto pensando…</p>
			{/if}
			<div bind:this={chatEnd}></div>

			<form class="ask" method="POST" action="?/ask" {@attach enhance()}>
				<textarea
					name="question"
					rows="1"
					placeholder="Chiedi qualcosa su questo articolo"
					required
					onkeydown={(event) => {
						if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
							event.currentTarget.form?.requestSubmit();
						}
					}}
				></textarea>
				<button disabled={data.answering}>Chiedi</button>
			</form>
			{#if form?.error}
				<p class="error">{form.error}</p>
			{/if}
		</section>
	{/if}
</article>

<style>
	.accent {
		color: var(--accent);
	}

	.meta {
		margin: 1rem 0 0;
		color: var(--muted);
		font-size: 0.9rem;
	}

	.cover {
		display: block;
		width: 100%;
		max-height: 200px;
		margin-top: 0.75rem;
		object-fit: cover;
		border-radius: 10px;
		background: var(--surface);
	}

	h1 {
		margin: 1rem 0 0.25rem;
		font-size: 1.9rem;
		font-weight: 500;
		line-height: 1.2;
		letter-spacing: -0.02em;
	}

	.excerpt {
		margin: 1.25rem 0 0;
		color: var(--muted);
		line-height: 1.6;
	}

	/* One row of buttons sized to their label; the read toggle on the right. */
	.buttons {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		align-items: center;
		margin-top: 1.5rem;
	}

	.buttons a,
	.buttons button {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		height: 2.25rem;
		padding: 0 0.85rem;
		font-size: 0.9rem;
	}

	.outline {
		border: 1px solid var(--border);
		border-radius: 8px;
		color: inherit;
		font-weight: 500;
		text-decoration: none;
	}

	.status {
		margin-left: auto;
	}

	.status button[aria-pressed='true'] {
		border-color: var(--accent);
		color: var(--accent);
	}

	.summary {
		margin-top: 2rem;
		padding-top: 1.5rem;
		border-top: 1px solid var(--border);
	}

	.summary .label {
		margin: 1.5rem 0 0.6rem;
	}

	.summary h2.label {
		margin-top: 0;
	}

	.summary p {
		margin: 0;
	}

	.listen {
		margin-bottom: 1.25rem;
	}

	.verdict {
		padding: 0.75rem 1rem;
		border-radius: 8px;
		background: var(--accent-soft);
	}

	ol {
		display: grid;
		gap: 0.75rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: flex;
		gap: 0.75rem;
	}

	.n {
		flex-shrink: 0;
		padding-top: 0.15rem;
		color: var(--accent);
		font-size: 0.8rem;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}

	.note {
		margin-top: 1.25rem !important;
		padding-top: 1rem;
		border-top: 1px solid var(--border);
		color: var(--muted);
		font-size: 0.8rem;
	}

	.redo {
		margin-top: 0.75rem;
	}

	.summarize {
		color: var(--accent);
	}

	.chat {
		margin-top: 2.5rem;
	}

	.chat .label {
		margin-bottom: 0.75rem;
	}

	.message {
		margin-bottom: 0.75rem;
		padding: 0.6rem 0.85rem;
		border-radius: 8px;
	}

	.message p {
		margin: 0.25rem 0 0.5rem;
		white-space: pre-wrap;
	}

	.message.user {
		margin-left: 2rem;
		background: var(--accent-soft);
	}

	.message.assistant {
		background: var(--surface);
	}

	.message.error {
		color: var(--danger);
		border: 1px solid var(--danger);
	}

	.ask {
		display: flex;
		gap: 0.5rem;
		align-items: flex-end;
		margin-top: 0.75rem;
	}

	textarea {
		flex: 1;
		min-height: 2.25rem;
		resize: vertical;
	}

	/* Same height as the one-line textarea, not stretched by the form. */
	.ask button {
		flex-shrink: 0;
	}
</style>
