<script lang="ts">
	import BrandMark from '#lib/BrandMark.svelte';
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();
</script>

<svelte:head>
	<title>Login · Metafeed</title>
</svelte:head>

<main class="login">
	<div class="panel">
		<header class="brand">
			<BrandMark detailed />
			<h1>Metafeed</h1>
		</header>
		<form method="POST">
			<label>
				Token di accesso
				<input name="token" type="password" autocomplete="current-password" required />
			</label>
			{#if form?.error}
				<p class="error" role="alert">{form.error}</p>
			{/if}
			<button class="primary">Entra</button>
		</form>
	</div>
</main>

<style>
	.login {
		display: grid;
		place-items: center;
		min-block-size: 100svh;
		padding: 1.25rem;
	}

	.panel {
		inline-size: min(100%, 24rem);
		padding: clamp(1.25rem, 5vw, 2rem);
		border: 1px solid var(--border);
		border-radius: 12px;
		background: var(--surface);
		box-shadow: 0 12px 32px light-dark(rgb(36 35 42 / 0.06), rgb(0 0 0 / 0.18));
	}

	.brand {
		/* Logo proporzionato al titolo, così scalano insieme. */
		font-size: clamp(1.45rem, 6vw, 1.9rem);
		--brand-mark-size: 1.5em;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.4em;
		margin-bottom: 1.5rem;
	}

	.brand h1 {
		margin: 0;
		/* Centra sulle maiuscole invece che sull'intera line box. */
		text-box: trim-both cap alphabetic;
		font-size: 1em;
		font-weight: 650;
		letter-spacing: -0.035em;
		line-height: 1.15;
	}

	form {
		display: grid;
		gap: 0.75rem;
	}

	label {
		display: grid;
		gap: 0.35rem;
		font-size: 0.875rem;
		font-weight: 500;
	}

	input,
	.primary {
		min-block-size: 2.75rem;
	}

	input {
		min-inline-size: 0;
		background: var(--bg);
		font-size: 1rem;
	}

	input:focus-visible,
	button:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}

	.error {
		margin: 0;
		font-size: 0.875rem;
	}
</style>
