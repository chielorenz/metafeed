<script lang="ts">
	// Keyboard shortcuts of the list, shown with "?".
	let { onclose }: { onclose: () => void } = $props();

	const shortcuts = [
		['j / k', 'articolo successivo / precedente'],
		['o', "apri la discussione (o l'originale)"],
		['Invio', "apri la pagina dell'articolo (riassunto e domande)"],
		['e', 'archivia / rimetti in lista'],
		['s', 'riassumi'],
		['u', "annulla l'ultima (di nuovo: la precedente)"],
		['/', 'cerca'],
		['r', 'aggiorna i feed'],
		['?', 'mostra questo aiuto']
	];
</script>

<div class="overlay" role="presentation" onclick={onclose}>
	<div class="dialog" role="dialog" aria-modal="true" aria-label="Scorciatoie da tastiera">
		<h2>Scorciatoie</h2>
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
