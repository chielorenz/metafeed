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
		background: url('/icons/icon-simple-dark.svg?v=4') center / contain no-repeat;
	}

	.mark.detailed {
		inline-size: var(--brand-mark-size, 4.5rem);
		block-size: var(--brand-mark-size, 4.5rem);
		background-image: url('/icons/icon-dark.svg?v=5');
		/* La volpe è disegnata più in basso nel viewBox: la alzo per centrarla otticamente. */
		translate: 0 calc(var(--brand-mark-size, 4.5rem) * -0.034);
	}
</style>
