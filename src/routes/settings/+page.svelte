<script lang="ts">
	// Every section is laid out the same way: its label (with its tools on the
	// right), then rows of name, a grey line of details and icon actions.
	import { enhance } from '$app/forms';
	import { timeAgo } from '#lib/dates.js';
	import Icon from '#lib/Icon.svelte';
	import { count } from '#lib/text.js';
	import { theme, type ThemeChoice } from '#lib/theme.svelte.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let refreshing = $state(false);
	let copied = $state(false);

	const themes: [ThemeChoice, string][] = [
		['system', 'Sistema'],
		['light', 'Chiaro'],
		['dark', 'Scuro']
	];

	const articles = (n: number) => count(n, 'articolo', 'articoli');

	// The feed's address without the scheme: enough to recognize it.
	const address = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '');

	function copy() {
		void navigator.clipboard.writeText(data.mcpUrl).then(() => {
			copied = true;
			setTimeout(() => (copied = false), 2000);
		});
	}
</script>

<svelte:head>
	<title>Impostazioni · Metafeed</title>
</svelte:head>

<!-- No visible title, as in the feed and the recap. -->
<h1 class="visually-hidden">Impostazioni</h1>

<section>
	<div class="head">
		<h2 class="label">Fonti</h2>
		{#if data.sources.length > 0}
			<form
				method="POST"
				action="?/refresh"
				{@attach enhance(() => {
					refreshing = true;
					return async ({ update }) => {
						await update();
						refreshing = false;
					};
				})}
			>
				<button class={['icon-button', { spinning: refreshing }]} disabled={refreshing} title="Aggiorna tutte"
					><Icon name="refresh" size={18} /></button
				>
			</form>
		{/if}
	</div>

	<form class="add" method="POST" action="?/add" {@attach enhance()}>
		<input
			name="url"
			type="url"
			placeholder="Indirizzo del feed RSS o Atom"
			value={form?.url ?? ''}
			aria-label="Indirizzo del feed"
			required
		/>
		<button>Aggiungi</button>
	</form>
	{#if form?.error}
		<p class="error" role="alert">{form.error}</p>
	{/if}

	{#if data.sources.length}
		<ul>
			{#each data.sources as source (source.id)}
				<li class={{ disabled: !source.enabled }}>
					<div class="info">
						<a class="name" href="/?source={source.id}" title="Articoli di questa fonte"
							>{source.title ?? address(source.url)}</a
						>
						<span class="details">
							{#if source.title}{address(source.url)} ·{/if}
							{articles(source.articles)} ·
							{#if !source.enabled}
								disattivata
							{:else if source.last_fetched_at}
								aggiornata {timeAgo(source.last_fetched_at)}
							{:else}
								mai aggiornata
							{/if}
						</span>
						{#if source.error && source.enabled}
							<span class="error" title={source.error}>Ultimo aggiornamento non riuscito</span>
						{/if}
					</div>
					<form method="POST" action="?/toggle" {@attach enhance()}>
						<input type="hidden" name="id" value={source.id} />
						<button class="icon-button" title={source.enabled ? 'Disattiva' : 'Attiva'}
							><Icon name={source.enabled ? 'pause' : 'play'} size={16} /></button
						>
					</form>
					<form
						method="POST"
						action="?/delete"
						{@attach enhance(({ cancel }) => {
							if (!confirm('Eliminare il feed e tutti i suoi articoli?')) cancel();
						})}
					>
						<input type="hidden" name="id" value={source.id} />
						<button class="icon-button danger" title="Elimina"><Icon name="trash" size={18} /></button>
					</form>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="hint">Nessun feed: aggiungine uno con il suo indirizzo.</p>
	{/if}
</section>

<section>
	<div class="head">
		<h2 class="label">Assistenti (MCP)</h2>
	</div>
	<p class="hint">
		Per usare Metafeed da ChatGPT, Claude o altri assistenti, aggiungi questo indirizzo come server MCP: ti
		chiederà di accedere e di consentire il collegamento.
	</p>
	<div class="add">
		<code>{data.mcpUrl}</code>
		<button onclick={copy}>{copied ? 'Copiato' : 'Copia'}</button>
	</div>
	{#if data.assistants.length}
		<ul>
			{#each data.assistants as assistant (assistant.id)}
				<li>
					<div class="info">
						<span class="name">{assistant.name}</span>
						<span class="details">
							collegato {timeAgo(assistant.authorized_at)}{assistant.last_used_at
								? ` · usato ${timeAgo(assistant.last_used_at)}`
								: ''}
						</span>
					</div>
					<form method="POST" action="?/disconnect" {@attach enhance()}>
						<input type="hidden" name="id" value={assistant.id} />
						<button class="icon-button" title="Scollega"><Icon name="close" size={18} /></button>
					</form>
				</li>
			{/each}
		</ul>
	{/if}
</section>

<section>
	<div class="head">
		<h2 class="label">Tema</h2>
	</div>
	<div class="segmented" role="radiogroup" aria-label="Tema">
		{#each themes as [value, label] (value)}
			<button role="radio" aria-checked={theme.choice === value} onclick={() => theme.set(value)}>{label}</button>
		{/each}
	</div>
</section>

<section>
	<div class="head">
		<h2 class="label">Account</h2>
	</div>
	<form method="POST" action="/logout">
		<button>Esci</button>
	</form>
</section>

<style>
	section {
		margin-top: 1.25rem;
	}

	section + section {
		margin-top: 2.25rem;
	}

	/* Label on the left, tools on the right, the height of a button. */
	.head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		min-height: 2.25rem;
		margin: 0 var(--edge) 0.5rem 0;
	}

	.hint {
		margin: 0 0 0.75rem;
		color: var(--muted);
		font-size: 0.85rem;
	}

	/* A field (or the address to copy) and its button. */
	.add {
		display: flex;
		gap: 0.5rem;
		align-items: center;
	}

	.add input,
	.add code {
		flex: 1;
		min-width: 0;
	}

	.add code {
		overflow-x: auto;
		padding: 0.45rem 0.75rem;
		border-radius: 8px;
		background: var(--surface);
		font-size: 0.85rem;
		white-space: nowrap;
	}

	.error {
		margin: 0.5rem 0 0;
		color: var(--danger);
		font-size: 0.85rem;
	}

	ul {
		margin: 0.75rem 0 0;
		padding: 0;
		list-style: none;
	}

	/* Name and details on the left, icon actions on the right. */
	li {
		display: flex;
		gap: 0.15rem;
		align-items: center;
		margin-right: var(--edge);
		padding: 0.6rem 0;
		border-top: 1px solid var(--border);
	}

	li:last-child {
		border-bottom: 1px solid var(--border);
	}

	.info {
		display: grid;
		flex: 1;
		min-width: 0;
		margin-right: 0.5rem;
	}

	li.disabled .info {
		opacity: 0.5;
	}

	.name {
		overflow: hidden;
		color: var(--fg);
		font-weight: 600;
		text-decoration: none;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.details {
		overflow: hidden;
		color: var(--muted);
		font-size: 0.85rem;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.info .error {
		margin: 0;
	}

	.danger:hover {
		color: var(--danger);
	}

	/* Three options in one bordered control; the chosen one is filled. */
	.segmented {
		display: inline-flex;
		padding: 0.15rem;
		border: 1px solid var(--border);
		border-radius: 8px;
	}

	.segmented button {
		min-height: 1.85rem;
		padding: 0 0.9rem;
		border: none;
		border-radius: 6px;
		color: var(--muted);
	}

	.segmented button[aria-checked='true'] {
		background: var(--surface);
		color: var(--fg);
		font-weight: 600;
	}
</style>
