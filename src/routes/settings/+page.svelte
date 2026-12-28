<script lang="ts">
	// Every section is laid out the same way: its label (with its tools on the
	// right), then rows with name, details and actions.
	import { enhance } from '$app/forms';
	import { timeAgo } from '#lib/dates.js';
	import Icon from '#lib/Icon.svelte';
	import { count } from '#lib/text.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let refreshing = $state(false);
	let copied = $state(false);
	let localMcp = $derived(['localhost', '127.0.0.1', '[::1]'].includes(new URL(data.mcpUrl).hostname));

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

<section>
	<div class="head">
		<h2>Sorgenti</h2>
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
					><Icon name="refresh" /></button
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
						<a class="name" href="/?source={source.id}" title={address(source.url)}
							>{source.title ?? address(source.url)}</a
						>
						<span class="details">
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
							><Icon name={source.enabled ? 'pause' : 'play'} /></button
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
						<button class="icon-button danger" title="Elimina"><Icon name="trash" /></button>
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
		<h2>MCP</h2>
	</div>
	<p class="hint">Aggiungi questo indirizzo come server MCP nel tuo assistente.</p>
	<div class="add">
		<code>{data.mcpUrl}</code>
		<button onclick={copy}>{copied ? 'Copiato' : 'Copia'}</button>
	</div>
	{#if localMcp}
		<p class="hint local-address">Questo indirizzo è accessibile solo da questo dispositivo.</p>
	{/if}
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
					<form
						class="disconnect"
						method="POST"
						action="?/disconnect"
						{@attach enhance(({ cancel }) => {
							if (!confirm(`Scollegare ${assistant.name} da Metafeed?`)) cancel();
						})}
					>
						<input type="hidden" name="id" value={assistant.id} />
						<button aria-label={`Scollega ${assistant.name}`}>Scollega</button>
					</form>
				</li>
			{/each}
		</ul>
	{/if}
</section>

<section>
	<div class="head stats-head">
		<div>
			<h2>Statistiche</h2>
			<p class="hint">Letture, archivio e consumi IA.</p>
		</div>
		<a class="ghost stats-link" href="/stats" aria-label="Apri statistiche">
			<Icon name="chart" /> Apri
		</a>
	</div>
</section>

<section>
	<div class="head">
		<h2>Account</h2>
	</div>
	<div class="account-actions">
		<form method="POST" action="/logout">
			<button>Esci</button>
		</form>
	</div>
</section>

<style>
	section {
		margin-top: 0.75rem;
	}

	section + section {
		margin-top: 1.5rem;
		padding-top: 0.75rem;
	}

	/* Title on the left, tools on the right, the height of a button. */
	.head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		min-height: 2.25rem;
		margin: 0 var(--edge) 0.5rem 0;
	}

	.head h2 {
		margin: 0;
		font-size: 1.125rem;
		font-weight: 650;
		letter-spacing: -0.015em;
	}

	.hint {
		margin: 0 0 0.75rem;
		color: var(--muted);
		font-size: 0.85rem;
	}

	.stats-head {
		gap: 0.75rem;
		margin-inline-end: 0;
	}

	.stats-head .hint {
		margin: 0.15rem 0 0;
	}

	.stats-link {
		flex-shrink: 0;
		padding-inline: 0.75rem;
		border: 1px solid var(--border);
		color: var(--fg);
	}

	.stats-link:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}

	.local-address {
		margin: 0.4rem 0 0;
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

	/* Name and details on the left, actions on the right. */
	li {
		display: flex;
		gap: 0.15rem;
		align-items: center;
		margin-right: var(--edge);
		padding: 0.6rem 0;
		border-top: 1px solid var(--border);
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
		color: var(--muted);
		font-size: 0.85rem;
	}

	.disconnect {
		margin-inline-end: calc(-1 * var(--edge));
	}

	.account-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
	}

	.info .error {
		margin: 0;
	}

</style>
