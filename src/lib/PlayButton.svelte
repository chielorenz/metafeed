<script lang="ts">
	import { m } from '#lib/i18n/index.js';
	// ▶ on a card in Summaries, with a spinning ring while the summary is being
	// written (the player waits for it). A listened card is dimmed as a whole.
	import Icon from './Icon.svelte';

	let {
		current,
		playing,
		listened,
		writing = false,
		disabled = false,
		onplay
	}: {
		current: boolean;
		playing: boolean;
		listened: boolean;
		writing?: boolean;
		disabled?: boolean;
		onplay: () => void;
	} = $props();

	let title = $derived(
		playing
			? m.player.pause
			: writing
				? `${m.player.playFromHere} · ${m.card.summaryPending}`
				: listened && !current
					? m.player.listenAgain
					: m.player.playFromHere
	);
</script>

<button
	class={['icon-button', 'play', { on: current, writing }]}
	{title}
	{disabled}
	aria-label={title}
	onclick={onplay}
>
	<!-- Filled: smaller than the line icons, so it looks as big. -->
	<Icon name={playing ? 'pause' : 'play'} size={16} />
</button>

<style>
	.icon-button.play {
		position: relative;
		--icon-color: var(--fg);
		--icon-hover-color: var(--fg);
	}

	.writing::after {
		content: '';
		position: absolute;
		inset: 3px;
		border: 2px solid var(--accent-soft);
		border-top-color: var(--accent);
		border-radius: 50%;
		animation: spin 0.9s linear infinite;
	}

	@media (prefers-reduced-motion: reduce) {
		.writing::after {
			animation: none;
		}
	}
</style>
