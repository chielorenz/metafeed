<script lang="ts">
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();
</script>

<svelte:head>
	<title>Login · Metafeed</title>
</svelte:head>

<main class="login">
	<h1>Metafeed</h1>
	<form method="POST">
		<label>
			Token
			<input name="token" type="password" autocomplete="current-password" required />
		</label>
		{#if form?.error}
			<p class="error" role="alert">{form.error}</p>
		{/if}
		<button>Entra</button>
	</form>
</main>

<style>
	.login {
		max-width: 320px;
		margin: 20vh auto 0;
		padding: 0 1rem;
	}

	form {
		display: grid;
		gap: 0.75rem;
	}

	label {
		display: grid;
		gap: 0.25rem;
	}

	.error {
		margin: 0;
	}
</style>
