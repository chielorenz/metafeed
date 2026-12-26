import { expect, test } from 'vitest';
import { listParams, listUrl, parseListQuery } from './articles.js';

test('list query from the URL, with safe defaults', () => {
	expect(parseListQuery(new URLSearchParams('status=read&tag=3&source=7'))).toEqual({ status: 'read', tag: 3, source: 7 });
	expect(parseListQuery(new URLSearchParams('status=x&tag=-1&source=1.5'))).toEqual({ status: 'unread', tag: null, source: null });
	expect(parseListQuery(new URLSearchParams(''))).toEqual({ status: 'unread', tag: null, source: null });
});

test('list URLs leave defaults out and round-trip', () => {
	const query = { status: 'read' as const, tag: 3, source: null };
	expect(listUrl(query)).toBe('/?status=read&tag=3');
	expect(listUrl(query, { tag: null, status: 'unread' })).toBe('/');
	expect(parseListQuery(listParams(query))).toEqual(query);
});
