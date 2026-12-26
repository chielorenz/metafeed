<script lang="ts">
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let refreshing = $state(false);
	let copied = $state(false);

	function formatDate(iso: string) {
		return new Date(iso).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' });
	}
</script>

<svelte:head>
	<title>Impostazioni · Metafeed</title>
</svelte:head>

<h1 class="page-title">Impostazioni</h1>

<section>
	<div class="title">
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
				<button disabled={refreshing}>{refreshing ? 'Aggiorno…' : 'Aggiorna tutti'}</button>
			</form>
		{/if}
	</div>

	<form class="add" method="POST" action="?/add" {@attach enhance()}>
		<input
			name="url"
			type="url"
			placeholder="https://example.com/feed.xml"
			value={form?.url ?? ''}
			aria-label="URL del feed"
			required
		/>
		<button>Aggiungi</button>
	</form>
	{#if form?.error}
		<p class="error" role="alert">{form.error}</p>
	{/if}

	{#if data.sources.length === 0}
		<p class="muted">Nessun feed. Aggiungine uno con il suo URL RSS o Atom.</p>
	{:else}
		<ul>
			{#each data.sources as source (source.id)}
				<li class={{ disabled: !source.enabled }}>
					<div class="info">
						<a class="name" href="/?source={source.id}" title="Articoli di questa fonte">{source.title ?? source.url}</a>
						{#if source.title}
							<span class="muted url">{source.url}</span>
						{/if}
						<span class="muted">
							{source.articles} articoli ·
							{source.last_fetched_at ? `aggiornato ${formatDate(source.last_fetched_at)}` : 'mai aggiornato'}
							{#if !source.enabled}· disattivato{/if}
						</span>
						{#if source.error}
							<span class="error">{source.error}</span>
						{/if}
					</div>
					<div class="actions">
						<form method="POST" action="?/toggle" {@attach enhance()}>
							<input type="hidden" name="id" value={source.id} />
							<button>{source.enabled ? 'Disattiva' : 'Attiva'}</button>
						</form>
						<form
							method="POST"
							action="?/delete"
							{@attach enhance(({ cancel }) => {
								if (!confirm('Eliminare il feed e tutti i suoi articoli?')) cancel();
							})}
						>
							<input type="hidden" name="id" value={source.id} />
							<button class="danger">Elimina</button>
						</form>
					</div>
				</li>
			{/each}
		</ul>
	{/if}
</section>

<section>
	<h2 class="label">Assistenti (MCP)</h2>
	<p class="muted hint">
		Per usare Metafeed da ChatGPT, Claude o altri assistenti, aggiungi questo indirizzo come server MCP
		personalizzato: ti chiederà di accedere e di consentire il collegamento.
	</p>
	<div class="copy">
		<code>{data.mcpUrl}</code>
		<button class="small" onclick={() => navigator.clipboard.writeText(data.mcpUrl).then(() => (copied = true))}>
			{copied ? 'Copiato' : 'Copia'}
		</button>
	</div>
	{#if data.assistants.length}
		<ul>
			{#each data.assistants as assistant (assistant.id)}
				<li>
					<div class="info">
						<strong>{assistant.name}</strong>
						<span class="muted hint">
							collegato {formatDate(assistant.authorized_at)}{assistant.last_used_at
								? ` · usato ${formatDate(assistant.last_used_at)}`
								: ''}
						</span>
					</div>
					<form method="POST" action="?/disconnect" {@attach enhance()}>
						<input type="hidden" name="id" value={assistant.id} />
						<button class="small">Scollega</button>
					</form>
				</li>
			{/each}
		</ul>
	{/if}
</section>

<section>
	<h2 class="label">Account</h2>
	<form method="POST" action="/logout">
		<button>Esci</button>
	</form>
</section>

<style>
	section + section {
		margin-top: 2.5rem;
	}

	.title {
		display: flex;
		justify-content: space-between;
		align-items: center;
		min-height: 2.5rem;
		margin-bottom: 0.75rem;
	}

	section > .label {
		margin-bottom: 0.75rem;
	}

	.hint {
		font-size: 0.85rem;
	}

	.copy {
		display: flex;
		gap: 0.5rem;
		align-items: center;
		margin: 0.75rem 0;
	}

	.copy code {
		flex: 1;
		min-width: 0;
		overflow-x: auto;
		padding: 0.5rem 0.75rem;
		border-radius: 6px;
		background: var(--surface);
		white-space: nowrap;
	}

	.name {
		color: var(--fg);
		font-weight: 600;
		text-decoration: none;
	}




	.add {
		display: flex;
		gap: 0.5rem;
	}

	.add input {
		flex: 1;
		min-width: 0;
	}

	ul {
		list-style: none;
		margin: 1.5rem 0 0;
		padding: 0;
	}

	li {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem 1rem;
		justify-content: space-between;
		align-items: center;
		padding: 0.75rem 0;
		border-bottom: 1px solid var(--border);
	}

	li.disabled .info {
		opacity: 0.5;
	}

	.info {
		display: grid;
		min-width: 0;
	}

	.url {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.actions {
		display: flex;
		gap: 0.5rem;
	}

	.info .muted,
	.info .error {
		font-size: 0.9em;
	}

	.danger {
		color: var(--danger);
	}
</style>
