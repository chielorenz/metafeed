<script lang="ts">
	import { formatDay } from '#lib/dates.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const labels: Record<string, string> = { pending: 'in preparazione…', failed: 'non riuscito' };
	let hasToday = $derived(data.recaps.some((r) => r.date === data.today));
</script>

<svelte:head>
	<title>Recap · Metafeed</title>
</svelte:head>

<h1 class="page-title">Daily recap</h1>

{#if !hasToday}
	<form method="POST" action="?/today">
		<button>Genera il recap di oggi</button>
	</form>
	<p class="muted">Viene generato automaticamente ogni sera.</p>
{/if}

<ul>
	{#each data.recaps as recap (recap.date)}
		<li>
			<a href="/recap/{recap.date}">{formatDay(recap.date)}</a>
			{#if labels[recap.status]}<span class="muted">{labels[recap.status]}</span>{/if}
		</li>
	{:else}
		<li class="muted">Nessun recap ancora.</li>
	{/each}
</ul>

<style>
	ul {
		list-style: none;
		padding: 0;
	}

	li {
		padding: 0.6rem 0;
		border-bottom: 1px solid var(--border);
	}

	a {
		color: inherit;
		text-transform: capitalize;
	}

	li .muted {
		margin-left: 0.5rem;
	}
</style>
