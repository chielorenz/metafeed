<script lang="ts">
	import { m } from '#lib/i18n/index.js';
	// Copies the address of the article's page in Metafeed, e.g. to give it to
	// an assistant connected through MCP (it reads those links). A check for a
	// moment says it is copied.
	import { page } from '$app/state';
	import { articleHref } from './articles.js';
	import Icon from './Icon.svelte';

	let { id }: { id: number } = $props();

	let copied = $state(false);

	async function share() {
		await navigator.clipboard.writeText(`${page.url.origin}${articleHref(id)}`);
		copied = true;
		setTimeout(() => (copied = false), 1500);
	}
</script>

<button
	class={['icon-button', { on: copied }]}
	onclick={share}
	title={copied ? m.card.copied : m.card.share}
	><Icon name={copied ? 'check' : 'share'} /></button
>
