<script lang="ts">
	import { m } from '#lib/i18n/index.js';
	// Every section is laid out the same way: its label (with its tools on the
	// right), then rows with name, details and actions.
	import { enhance } from '$app/forms';
	import { timeAgo } from '#lib/dates.js';
	import Icon from '#lib/Icon.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let refreshing = $state(false);
	let copied = $state(false);
	let localMcp = $derived(['localhost', '127.0.0.1', '[::1]'].includes(new URL(data.mcpUrl).hostname));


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
	<title>{m.settings.title} · Metafeed</title>
</svelte:head>

<section>
	<div class="head">
		<h2>{m.settings.sources}</h2>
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
				<button class={['icon-button', { spinning: refreshing }]} disabled={refreshing} title={m.settings.refreshAll}
					><Icon name="refresh" /></button
				>
			</form>
		{/if}
	</div>

	<form class="add" method="POST" action="?/add" {@attach enhance()}>
		<input
			name="url"
			type="url"
			placeholder={m.settings.feedPlaceholder}
			value={form?.url ?? ''}
			aria-label={m.settings.feedAddress}
			required
		/>
		<button>{m.settings.add}</button>
	</form>
	{#if form?.error}
		<p class="error" role="alert">{form.error}</p>
	{/if}

	{#if data.sources.length}
		<ul>
			{#each data.sources as source (source.id)}
				<li class={{ disabled: !source.enabled }}>
					<div class="info">
						<a class="name truncate" href="/?source={source.id}" title={address(source.url)}
							>{source.title ?? address(source.url)}</a
						>
						<span class="details">
							{m.settings.articles(source.articles)} ·
							{#if !source.enabled}
								{m.settings.paused}
							{:else if source.last_fetched_at}
								{m.settings.updated(timeAgo(source.last_fetched_at))}
							{:else}
								{m.settings.neverUpdated}
							{/if}
						</span>
						{#if source.error && source.enabled}
							<span class="error" title={source.error}>{m.settings.lastFailed}</span>
						{/if}
					</div>
					<form method="POST" action="?/toggle" {@attach enhance()}>
						<input type="hidden" name="id" value={source.id} />
						<button class="icon-button" title={source.enabled ? m.settings.pause : m.settings.resume}
							><Icon name={source.enabled ? 'pause' : 'play'} /></button
						>
					</form>
					<form
						method="POST"
						action="?/delete"
						{@attach enhance(({ cancel }) => {
							if (!confirm(m.settings.confirmDelete)) cancel();
						})}
					>
						<input type="hidden" name="id" value={source.id} />
						<button class="icon-button danger" title={m.settings.delete}><Icon name="trash" /></button>
					</form>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="hint">{m.settings.noFeeds}</p>
	{/if}
</section>

<section>
	<div class="head">
		<h2>MCP</h2>
	</div>
	<p class="hint">{m.settings.mcpHint}</p>
	<div class="add">
		<code>{data.mcpUrl}</code>
		<button onclick={copy}>{copied ? m.settings.copied : m.settings.copy}</button>
	</div>
	{#if localMcp}
		<p class="hint local-address">{m.settings.localOnly}</p>
	{/if}
	{#if data.assistants.length}
		<ul>
			{#each data.assistants as assistant (assistant.id)}
				<li>
					<div class="info">
						<span class="name truncate">{assistant.name}</span>
						<span class="details">
							{m.settings.connected(timeAgo(assistant.authorized_at))}{assistant.last_used_at
								? ` · ${m.settings.used(timeAgo(assistant.last_used_at))}`
								: ''}
						</span>
					</div>
					<form
						method="POST"
						action="?/disconnect"
						{@attach enhance(({ cancel }) => {
							if (!confirm(m.settings.confirmDisconnect(assistant.name))) cancel();
						})}
					>
						<input type="hidden" name="id" value={assistant.id} />
						<button aria-label={m.settings.disconnectName(assistant.name)}>{m.settings.disconnect}</button>
					</form>
				</li>
			{/each}
		</ul>
	{/if}
</section>

<section>
	<div class="head">
		<h2>{m.settings.statistics}</h2>
	</div>
	<p class="hint">{m.settings.statsHint}</p>
	<a class="button" href="/stats"><Icon name="chart" size={18} /> {m.settings.openStats}</a>
</section>

<section>
	<div class="head">
		<h2>{m.settings.account}</h2>
	</div>
	<form method="POST" action="/logout">
		<button>{m.settings.logout}</button>
	</form>
</section>

<style>
	/* Sections one under the other, divided by a line. */
	section {
		margin-top: 0.75rem;
	}

	section + section {
		margin-top: 1.5rem;
		padding-top: 1.5rem;
		border-top: 1px solid var(--border);
	}

	/* Title on the left, tools on the right, the height of a button. An icon
	   button at the end overhangs (--edge), so its glyph meets the right edge. */
	.head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		min-height: 2.25rem;
		margin-bottom: 0.5rem;
	}

	.head > :global(:last-child.icon-button),
	.head > form:last-child {
		margin-right: var(--edge);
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

	.local-address {
		margin: 0.5rem 0 0;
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
		margin: 0.5rem 0 0;
		padding: 0;
		list-style: none;
	}

	/* Name and details on the left, actions on the right; a line only between
	   rows. Icon actions overhang at the end, like in .head. */
	li {
		display: flex;
		gap: 0.15rem;
		align-items: center;
		padding: 0.65rem 0;
	}

	li + li {
		border-top: 1px solid var(--border);
	}

	li > form:last-child:has(.icon-button) {
		margin-right: var(--edge);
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
		color: var(--fg);
		font-weight: 600;
		text-decoration: none;
	}

	.details {
		color: var(--muted);
		font-size: 0.85rem;
	}

	.info .error {
		margin: 0;
	}
</style>
