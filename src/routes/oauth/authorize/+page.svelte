<script lang="ts">
	import Icon from '#lib/Icon.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>Collega un assistente · Metafeed</title>
</svelte:head>

<section class="consent">
	{#if data.error || form?.error}
		<h1>Collegamento non valido</h1>
		<p class="error">{form?.error ?? data.error}</p>
		<p class="muted">Riprova dall’assistente.</p>
	{:else}
		<span class="badge"><Icon name="rss" size={22} /></span>
		<h1>Collegare <strong>{data.name}</strong> a Metafeed?</h1>
		<p class="muted">
			Potrà leggere i tuoi feed, gli articoli, i riassunti e i recap, chiedere nuovi riassunti e segnare gli
			articoli come letti. Puoi scollegarlo quando vuoi dalle Impostazioni.
		</p>
		<p class="host">Tornerai a <code>{data.host}</code></p>
		<form method="POST" class="buttons">
			<input type="hidden" name="query" value={data.query} />
			<button formaction="?/deny">Rifiuta</button>
			<button class="primary" formaction="?/allow">Consenti</button>
		</form>
	{/if}
</section>

<style>
	.consent {
		max-width: 440px;
		margin: 3rem auto 0;
	}

	.badge {
		display: inline-flex;
		padding: 0.6rem;
		border-radius: 12px;
		background: var(--accent-soft);
		color: var(--accent);
	}

	h1 {
		margin: 1rem 0 0.75rem;
		font-size: 1.5rem;
		font-weight: 500;
		line-height: 1.3;
	}

	h1 strong {
		font-weight: 650;
	}

	.muted,
	.host {
		line-height: 1.55;
	}

	.host {
		color: var(--muted);
	}

	.host {
		font-size: 0.85rem;
	}

	.buttons {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.6rem;
		margin-top: 1.5rem;
	}

	.buttons button {
		padding: 0.85rem;
	}
</style>
