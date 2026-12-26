// Types and helpers shared by server and browser.

export const STATUSES = ['unread', 'read'] as const;
export type Status = (typeof STATUSES)[number];

export type Tag = { id: number; name: string };

export type ArticleItem = {
	id: number;
	title: string;
	url: string | null;
	image_url: string | null;
	published_at: string;
	status: Status;
	source: string;
	source_id: number;
	tags: Tag[];
	summary_status: 'pending' | 'done' | 'failed' | null;
};

export type ListQuery = {
	status: Status;
	tag: number | null;
	source: number | null;
};

export const PAGE_SIZE = 30;

export function parseListQuery(params: URLSearchParams): ListQuery {
	const id = (name: string) => {
		const n = Number(params.get(name));
		return Number.isInteger(n) && n > 0 ? n : null;
	};
	return {
		status: params.get('status') === 'read' ? 'read' : 'unread',
		tag: id('tag'),
		source: id('source')
	};
}

// Search params of a list (defaults left out).
export function listParams(query: ListQuery) {
	const params = new URLSearchParams();
	if (query.status !== 'unread') params.set('status', query.status);
	if (query.tag) params.set('tag', String(query.tag));
	if (query.source) params.set('source', String(query.source));
	return params;
}

// URL of the list with some query values changed (null removes them).
export function listUrl(query: ListQuery, changes: Partial<ListQuery> = {}) {
	const search = listParams({ ...query, ...changes }).toString();
	return search ? `/?${search}` : '/';
}
