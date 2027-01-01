<script lang="ts">
	import { m } from '#lib/i18n/index.js';
	import type { ArticleItem } from './articles.js';
	import Icon from './Icon.svelte';

	let { article, labels = false, shortcut = false, onread }: {
		article: Pick<ArticleItem, 'comments_url' | 'url'>;
		labels?: boolean;
		shortcut?: boolean;
		onread?: () => void;
	} = $props();
</script>

{#if article.comments_url}
	<a
		class="icon-button"
		href={article.comments_url}
		target="_blank"
		rel="noopener noreferrer"
		draggable="false"
		aria-label={m.card.discussion}
		title={shortcut ? `${m.card.discussion} (o)` : m.card.discussion}
		onclick={onread}
	>
		<Icon name="comment" />
		{#if labels}<span class="action-label" aria-hidden="true">{m.card.comments}</span>{/if}
	</a>
{/if}
{#if article.url && article.url !== article.comments_url}
	<a
		class="icon-button"
		href={article.url}
		target="_blank"
		rel="noopener noreferrer"
		draggable="false"
		aria-label={m.card.openOriginal}
		title={m.card.openOriginal}
		onclick={onread}
	>
		<Icon name="external" />
		{#if labels}<span class="action-label" aria-hidden="true">{m.card.original}</span>{/if}
	</a>
{/if}
