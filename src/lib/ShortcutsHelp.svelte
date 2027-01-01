<script lang="ts">
	import { m } from '#lib/i18n/index.js';
	import Icon from './Icon.svelte';
	// Keyboard shortcuts of the list, shown with "?". Escape and "?" close it
	// from the list's own key handler.
	let { onclose }: { onclose: () => void } = $props();

	const shortcuts: [string[], string][] = [
		[['j', 'k'], m.shortcuts.keys.move],
		[['o'], m.shortcuts.keys.open],
		[[m.shortcuts.enter], m.shortcuts.keys.page],
		[['e'], m.shortcuts.keys.archive],
		[['s'], m.shortcuts.keys.summarize],
		[['u'], m.shortcuts.keys.undo],
		[['/'], m.shortcuts.keys.search],
		[['r'], m.shortcuts.keys.refresh],
		[['?'], m.shortcuts.keys.help]
	];
</script>

<!-- A click outside the dialog closes it; one inside does not. -->
<div class="overlay" role="presentation" onclick={(event) => event.target === event.currentTarget && onclose()}>
	<div class="dialog" role="dialog" aria-modal="true" aria-label={m.shortcuts.label}>
		<header>
			<h2>{m.shortcuts.title}</h2>
			<button class="icon-button" aria-label={m.shortcuts.close} title={m.shortcuts.close} onclick={onclose}
				{@attach (button) => button.focus()}><Icon name="close" /></button>
		</header>
		<dl>
			{#each shortcuts as [keys, description] (keys.join())}
				<div class="row">
					<dt>{description}</dt>
					<dd>
						{#each keys as key (key)}<kbd>{key}</kbd>{/each}
					</dd>
				</div>
			{/each}
		</dl>
	</div>
</div>

<style>
	.overlay {
		position: fixed;
		inset: 0;
		z-index: 30;
		display: grid;
		place-items: center;
		padding: var(--content-inset);
		background: rgb(0 0 0 / 0.32);
		animation: fade-in 150ms ease-out;
	}

	.dialog {
		inline-size: min(100%, 30rem);
		max-block-size: 100%;
		overflow-y: auto;
		padding: 0.5rem 1.25rem 0.75rem;
		border: 1px solid var(--border);
		border-radius: 12px;
		background: var(--bg);
		box-shadow: 0 12px 40px rgb(0 0 0 / 0.18);
		animation: rise 150ms ease-out;
	}

	/* The title, and ✕ at the right edge (its glyph on the text edge). */
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-inline-end: var(--edge);
		padding-block: 0.25rem 0.5rem;
	}

	h2 {
		margin: 0;
		font-size: var(--text-lg);
		font-weight: 600;
	}

	dl {
		margin: 0;
	}

	/* The action on the left, its keys on the right; a line between rows. */
	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding-block: 0.55rem;
	}

	.row + .row {
		border-top: 1px solid var(--border);
	}

	dt {
		font-size: var(--text-sm);
	}

	dd {
		display: flex;
		flex-shrink: 0;
		gap: 0.25rem;
		margin: 0;
	}

	/* A key cap: a little thicker at the bottom. */
	kbd {
		display: inline-grid;
		place-items: center;
		min-inline-size: 1.6rem;
		block-size: 1.6rem;
		padding-inline: 0.4rem;
		border: 1px solid var(--border);
		border-bottom-width: 2px;
		border-radius: 6px;
		background: var(--surface);
		color: var(--fg);
		font-family: inherit;
		font-size: var(--text-xs);
		font-weight: 500;
	}

	@keyframes fade-in {
		from { opacity: 0; }
	}

	@keyframes rise {
		from { opacity: 0; transform: translateY(0.5rem) scale(0.98); }
	}

	@media (prefers-reduced-motion: reduce) {
		.overlay,
		.dialog {
			animation: none;
		}
	}
</style>
