<script lang="ts">
	import { m } from '#lib/i18n/index.js';
	import BrandMark from '#lib/BrandMark.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>{m.oauth.title} · Metafeed</title>
</svelte:head>

<section class="consent">
	{#if data.error || form?.error}
		<h1>{m.oauth.invalid}</h1>
		<p class="error">{form?.error ?? data.error}</p>
		<p class="muted">{m.oauth.retry}</p>
	{:else}
		<span class="badge"><BrandMark /></span>
		<h1>{m.oauth.connect} <strong>{data.name}</strong> {m.oauth.toMetafeed}</h1>
		<p class="muted">
			{m.oauth.explain}
		</p>
		<p class="host">{m.oauth.back} <code>{data.host}</code></p>
		<form method="POST" class="buttons">
			<input type="hidden" name="query" value={data.query} />
			<button formaction="?/deny">{m.oauth.deny}</button>
			<button class="primary" formaction="?/allow">{m.oauth.allow}</button>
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
