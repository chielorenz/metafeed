<script lang="ts">
	// Tags of an article, each a link to the list filtered by it.
	import { listUrl, type ListQuery, type Tag } from './articles.js';

	let { tags, query, limit }: { tags: Tag[]; query: ListQuery; limit?: number } = $props();
</script>

{#if tags.length}
	<div class="tags">
		{#each tags.slice(0, limit) as tag (tag.id)}
			<a href={listUrl(query, { tag: tag.id })} draggable="false">{tag.name}</a>
		{/each}
	</div>
{/if}

<style>
	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: 0.9rem;
		margin-top: 0.5rem;
	}

	a {
		color: var(--muted);
		font-size: 0.8rem;
		text-decoration: none;
		-webkit-user-drag: none;
	}

	a:hover {
		color: var(--fg);
	}
</style>
