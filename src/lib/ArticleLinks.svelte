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
		class={labels ? 'ghost' : 'icon-button'}
		href={article.comments_url}
		target="_blank"
		rel="noopener noreferrer"
		draggable="false"
		title={labels ? undefined : shortcut ? `${m.card.discussion} (o)` : m.card.discussion}
		onclick={onread}
	>
		<Icon name="comment" />
		{#if labels}{m.card.comments}{/if}
	</a>
{/if}
{#if article.url && article.url !== article.comments_url}
	<a
		class={labels ? 'ghost' : 'icon-button'}
		href={article.url}
		target="_blank"
		rel="noopener noreferrer"
		draggable="false"
		title={labels ? undefined : m.card.openOriginal}
		onclick={onread}
	>
		<Icon name="external" />
		{#if labels}{m.card.original}{/if}
	</a>
{/if}
