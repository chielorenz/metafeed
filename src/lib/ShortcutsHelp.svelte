<script lang="ts">
	import { m } from '#lib/i18n/index.js';
	// Keyboard shortcuts of the list, shown with "?".
	let { onclose }: { onclose: () => void } = $props();

	const shortcuts = [
		['j / k', m.shortcuts.keys.move],
		['o', m.shortcuts.keys.open],
		[m.shortcuts.enter, m.shortcuts.keys.page],
		['e', m.shortcuts.keys.archive],
		['s', m.shortcuts.keys.summarize],
		['u', m.shortcuts.keys.undo],
		['/', m.shortcuts.keys.search],
		['r', m.shortcuts.keys.refresh],
		['?', m.shortcuts.keys.help]
	];
</script>

<div class="overlay" role="presentation" onclick={onclose}>
	<div class="dialog" role="dialog" aria-modal="true" aria-label={m.shortcuts.label}>
		<h2>{m.shortcuts.title}</h2>
		<dl>
			{#each shortcuts as [key, description] (key)}
				<dt><kbd>{key}</kbd></dt>
				<dd>{description}</dd>
			{/each}
		</dl>
	</div>
</div>

<style>
	.overlay {
		position: fixed;
		inset: 0;
		display: grid;
		place-items: center;
		background: rgb(0 0 0 / 0.4);
		z-index: 30;
	}

	.dialog {
		padding: 1rem 1.5rem;
		border-radius: 8px;
		background: var(--bg);
	}

	.dialog h2 {
		margin-top: 0;
		font-size: 1.1rem;
	}

	dl {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: 0.4rem 1rem;
		margin: 0;
	}

	dd {
		margin: 0;
	}

	kbd {
		padding: 0.1rem 0.4rem;
		border: 1px solid var(--border);
		border-radius: 4px;
		font-family: inherit;
	}
</style>
