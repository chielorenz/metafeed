<script lang="ts">
	let { detailed = false }: { detailed?: boolean } = $props();
</script>

<span class={['mark', { detailed }]} aria-hidden="true"></span>

<style>
	/* One version for both themes: the white border shows on dark and
	   disappears on light. */
	.mark {
		display: inline-block;
		inline-size: 1.375rem;
		block-size: 1.375rem;
		flex-shrink: 0;
		background: url('/icons/icon-simple.svg') center / contain no-repeat;
	}

	.mark.detailed {
		inline-size: var(--brand-mark-size, 4.5rem);
		block-size: var(--brand-mark-size, 4.5rem);
		background-image: url('/icons/icon.svg');
		/* The fox sits low in its viewBox: raised to look centered. */
		translate: 0 calc(var(--brand-mark-size, 4.5rem) * -0.034);
	}
</style>
