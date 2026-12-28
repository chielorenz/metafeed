// Types and helpers shared by server and browser.

// In the list or archived ("done"). Reading is separate: see read_at.
export const STATUSES = ['inbox', 'done'] as const;
export type Status = (typeof STATUSES)[number];

export type ArticleItem = {
	id: number;
	title: string;
	url: string | null;
	// Discussion page on the source site (Hacker News, Macchina Zero...).
	comments_url: string | null;
	image_url: string | null;
	// Start of the feed text, as plain text ('' when the feed has none).
	excerpt: string;
	published_at: string;
	status: Status;
	// When it was opened (link, summary page, summary listened to): it stays
	// in the list, dimmed, until archived.
	read_at: string | null;
	// When it was archived (status 'done'): the archive's order.
	archived_at: string | null;
	source: string;
	source_id: number;
	summary_status: 'pending' | 'done' | 'failed' | null;
};

export type ListQuery = {
	status: Status;
	// Words searched in title, feed text and summary.
	q: string | null;
	source: number | null;
};

export type ReadySummary = Pick<ArticleItem, 'id' | 'title'>;

export const PAGE_SIZE = 30;
export const ARTICLE_BATCH_SIZE = 100;

type ArticleChange = { status: Status } | { read: true } | { summary: true };

export const articleHref = (id: number) => `/articles/${id}`;

/** Reloads the state of all requested articles, within the API's batch limit. */
export async function fetchArticlesById(ids: number[], signal: AbortSignal): Promise<ArticleItem[]> {
	const requests: Promise<ArticleItem[]>[] = [];
	for (let start = 0; start < ids.length; start += ARTICLE_BATCH_SIZE) {
		const batch = ids.slice(start, start + ARTICLE_BATCH_SIZE);
		requests.push(
			fetch(`/api/articles?ids=${batch.join(',')}`, { signal }).then(async (response) => {
				if (!response.ok) throw new Error(`HTTP ${response.status}`);
				const { articles }: { articles: ArticleItem[] } = await response.json();
				return articles;
			})
		);
	}
	return (await Promise.all(requests)).flat();
}

/** Changes an article on the server; returns its updated copy. */
export async function postArticle(id: number, change: ArticleChange, init: RequestInit = {}) {
	const response = await fetch(`/api/articles/${id}`, {
		...init,
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(change)
	});
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	return (await response.json()) as ArticleItem;
}

// Tells the server an article was opened. keepalive: the request survives the
// page going to the background when the link opens in another tab or app.
export function sendRead(id: number) {
	postArticle(id, { read: true }, { keepalive: true }).catch(() => {});
}

type Links = Pick<ArticleItem, 'url' | 'comments_url'>;

// What the "o" shortcut opens: the discussion when the feed has one (from
// there the original link is one click away), else the original.
export function webUrl(article: Links) {
	return article.comments_url ?? article.url;
}

// What a title opens: the original, else the discussion.
export function originalUrl(article: Links) {
	return article.url ?? article.comments_url;
}

/** Ids from "1,2,3" (query string, form field): positive integers only, at most `max`. */
export function parseIds(text: string | null, max = ARTICLE_BATCH_SIZE) {
	return (text ?? '')
		.split(',')
		.map(Number)
		.filter((n) => Number.isInteger(n) && n > 0)
		.slice(0, max);
}

export function parseListQuery(params: URLSearchParams): ListQuery {
	const id = (name: string) => {
		const n = Number(params.get(name));
		return Number.isInteger(n) && n > 0 ? n : null;
	};
	return {
		status: params.get('status') === 'done' ? 'done' : 'inbox',
		q: params.get('q')?.trim().slice(0, 200) || null,
		source: id('source')
	};
}

// Search params of a list (defaults left out).
export function listParams(query: ListQuery) {
	const params = new URLSearchParams();
	if (query.status !== 'inbox') params.set('status', query.status);
	if (query.q) params.set('q', query.q);
	if (query.source) params.set('source', String(query.source));
	return params;
}

// URL of the list with some query values changed (null removes them).
export function listUrl(query: ListQuery, changes: Partial<ListQuery> = {}) {
	const search = listParams({ ...query, ...changes }).toString();
	return search ? `/?${search}` : '/';
}

/**
 * The list as rows: each article in its own, except the ones moved out of the
 * list (archived) next to each other, which share one: archiving one after the
 * other keeps a single "N archiviati" row, so the next card does not move down.
 */
export function listRows<T>(items: T[], isMoved: (item: T) => boolean) {
	const rows: { start: number; items: T[]; moved: boolean }[] = [];
	items.forEach((item, index) => {
		const moved = isMoved(item);
		const last = rows.at(-1);
		if (moved && last?.moved) last.items.push(item);
		else rows.push({ start: index, items: [item], moved });
	});
	return rows;
}
