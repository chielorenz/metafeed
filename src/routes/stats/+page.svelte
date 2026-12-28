<script lang="ts">
	import { listUrl } from '#lib/articles.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const integer = new Intl.NumberFormat('it-IT', { useGrouping: 'always' });
	const dollars = new Intl.NumberFormat('it-IT', {
		style: 'currency',
		currency: 'USD',
		currencyDisplay: 'code',
		maximumFractionDigits: 4
	});
	const date = new Intl.DateTimeFormat('it-IT', { dateStyle: 'medium', timeZone: 'Europe/Rome' });

	const features = [{ key: 'summary', label: 'Riassunti' }, { key: 'recap', label: 'Recap' }] as const;
	let usage = $derived(features.map(({ key }) => data.usage.find((row) => row.kind === key)));
	let articleMetrics = $derived([
		{ label: 'Da leggere', value: data.articles.unread },
		{ label: 'In archivio', value: data.articles.archived },
		{ label: 'Archiviati nel tempo', value: data.archive.total }
	]);
	let usageRows = $derived([
		{ label: 'Risposte conteggiate', values: usage.map((row) => row && integer.format(row.responses)) },
		{ label: 'Token totali', values: usage.map((row) => row && integer.format(row.input + row.output)) },
		{ label: 'In ingresso', values: usage.map((row) => row && integer.format(row.input)) },
		{ label: 'Di cui da cache', values: usage.map((row) => row && integer.format(row.cached)) },
		{ label: 'In uscita', values: usage.map((row) => row && integer.format(row.output)) },
		{ label: 'Stima a prezzi API', values: usage.map((row) => row?.costUsd == null ? null : dollars.format(row.costUsd)) }
	]);
</script>

<svelte:head>
	<title>Statistiche · Metafeed</title>
</svelte:head>

<a class="back" href="/settings">← Impostazioni</a>
<h1 class="page-title">Statistiche</h1>

<section aria-labelledby="reading-title">
	<h2 id="reading-title">Lettura</h2>
	<dl class="metrics">
		{#each articleMetrics as { label, value } (label)}
			<div>
				<dt>{label}</dt>
				<dd>{integer.format(value)}</dd>
			</div>
		{/each}
	</dl>
	<p class="hint">
		Il totale storico include l’archivio al {date.format(new Date(data.archive.startedAt))}
		e le prime archiviazioni successive.
	</p>
	<dl class="counts">
		<div><dt>Articoli presenti</dt><dd>{integer.format(data.articles.total)}</dd></div>
		<div><dt>In lista</dt><dd>{integer.format(data.articles.inbox)}</dd></div>
		<div><dt>Letti</dt><dd>{integer.format(data.articles.read)}</dd></div>
		<div><dt>Con riassunto</dt><dd>{integer.format(data.articles.summarized)}</dd></div>
	</dl>
</section>

<section aria-labelledby="usage-title">
	<div class="section-heading">
		<h2 id="usage-title">Consumo IA</h2>
		<nav aria-label="Periodo del consumo IA">
			<a href="/stats" class="ghost" aria-current={!data.recent ? 'page' : undefined}>Tutto</a>
			<a href="/stats?period=30" class="ghost" aria-current={data.recent ? 'page' : undefined}>Ultimi 30 giorni</a>
		</nav>
	</div>
	{#if data.usage.length}
		<table aria-labelledby="usage-title">
			<thead>
				<tr>
					<th scope="col">Misura</th>
					{#each features as { key, label } (key)}
						<th scope="col">{label}</th>
					{/each}
				</tr>
			</thead>
			<tbody>
				{#each usageRows as { label, values } (label)}
					<tr>
						<th scope="row">{label}</th>
						<td>{values[0] ?? '—'}</td>
						<td>{values[1] ?? '—'}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	{:else}
		<p class="hint">Nessun consumo registrato per questo periodo.</p>
	{/if}
	<p class="hint">
		Lo storico dei recap parte dal {date.format(new Date(data.archive.startedAt))}.
		I riassunti precedenti con dati disponibili compaiono solo in «Tutto».
		La stima include solo le risposte per cui il fornitore riporta un prezzo API.
	</p>
</section>

<section aria-labelledby="sources-title">
	<h2 id="sources-title">Sorgenti</h2>
	{#if data.sources.length}
		<table aria-labelledby="sources-title">
			<thead>
				<tr>
					<th scope="col">Sorgente</th>
					<th scope="col">Articoli</th>
					<th scope="col">Da leggere</th>
					<th scope="col">Archiviati</th>
				</tr>
			</thead>
			<tbody>
				{#each data.sources as source (source.id)}
					<tr>
						<th scope="row">
							<a href={listUrl({ status: 'inbox', q: null, source: source.id })}>{source.name}</a>
							{#if !source.enabled}<small>Disattivata</small>{/if}
						</th>
						<td>{integer.format(source.articles)}</td>
						<td>{integer.format(source.unread)}</td>
						<td>{integer.format(source.archived)}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	{:else}
		<p class="hint">Nessuna sorgente configurata.</p>
	{/if}
</section>

<style>
	.back {
		color: var(--muted);
		font-size: 0.85rem;
		text-decoration: none;
	}

	.back:hover {
		text-decoration: underline;
	}

	h1 {
		margin-block: 0.4rem 1.25rem;
	}

	h2 {
		margin: 0 0 0.6rem;
		font-size: 1.125rem;
		font-weight: 650;
	}

	section + section {
		margin-top: 1.5rem;
		padding-top: 1rem;
		border-top: 1px solid var(--border);
	}

	.metrics {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 0.5rem;
		margin: 0;
	}

	.metrics div {
		display: flex;
		flex-direction: column-reverse;
		justify-content: flex-end;
		padding: 0.65rem clamp(0.4rem, 2vw, 0.8rem);
		border: 1px solid var(--border);
		border-radius: 8px;
		background: var(--surface);
	}

	.metrics dt,
	.hint,
	small {
		color: var(--muted);
		font-size: 0.82rem;
	}

	.metrics dd {
		font-size: clamp(1.25rem, 5vw, 1.55rem);
		font-weight: 600;
		letter-spacing: -0.02em;
	}

	dd {
		margin: 0;
		font-variant-numeric: tabular-nums;
	}

	.counts {
		margin: 0.75rem 0 0;
		font-size: 0.9rem;
	}

	.counts div {
		display: flex;
		justify-content: space-between;
		gap: 0.5rem;
		padding-block: 0.35rem;
	}

	.counts div + div {
		border-top: 1px solid var(--border);
	}

	.hint {
		margin: 0.6rem 0 0;
	}

	.section-heading {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.25rem 0.5rem;
		margin-bottom: 0.45rem;
	}

	.section-heading h2 {
		margin: 0;
	}

	nav {
		display: flex;
	}

	nav a[aria-current='page'] {
		background: var(--accent-soft);
		color: var(--accent);
	}

	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.85rem;
	}

	th,
	td {
		padding: 0.4rem clamp(0.25rem, 1.5vw, 0.65rem);
		border-bottom: 1px solid var(--border);
		text-align: right;
		vertical-align: top;
	}

	th:first-child {
		padding-inline-start: 0;
		text-align: left;
		overflow-wrap: anywhere;
	}

	tr > :last-child {
		padding-inline-end: 0;
	}

	thead th {
		color: var(--muted);
		font-weight: 600;
	}

	tbody th {
		font-weight: 500;
	}

	td {
		font-variant-numeric: tabular-nums;
	}

	td,
	thead th:not(:first-child) {
		white-space: nowrap;
	}

	tbody th a {
		color: inherit;
		text-decoration: none;
	}

	tbody th a:hover {
		text-decoration: underline;
	}

	small {
		display: block;
	}
</style>
