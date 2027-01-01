import { expect, test, vi } from 'vitest';
import { ARTICLE_BATCH_SIZE, fetchArticlesById, listParams, listRows, listUrl, originalUrl, parseIds, parseListQuery, webUrl } from './articles.js';

test('list query from the URL, with safe defaults', () => {
	expect(parseListQuery(new URLSearchParams('status=done&q=+ai+&source=7'))).toEqual({ status: 'done', q: 'ai', source: 7 });
	expect(parseListQuery(new URLSearchParams('status=x&q=+&source=1.5'))).toEqual({ status: 'inbox', q: null, source: null });
	expect(parseListQuery(new URLSearchParams(''))).toEqual({ status: 'inbox', q: null, source: null });
	// The queue is its own page, not a list.
	expect(parseListQuery(new URLSearchParams('status=queue')).status).toBe('inbox');
});

test('list URLs leave defaults out and round-trip', () => {
	const query = { status: 'done' as const, q: 'pipì di notte', source: null };
	expect(listUrl(query)).toBe('/?status=done&q=pip%C3%AC+di+notte');
	expect(listUrl(query, { q: null, status: 'inbox' })).toBe('/');
	expect(parseListQuery(listParams(query))).toEqual(query);
});

test('the ready-summary filter round-trips with search and source', () => {
	const query = parseListQuery(new URLSearchParams('summary=ready&q=news&source=4'));
	expect(query).toEqual({ status: 'inbox', q: 'news', source: 4, readyOnly: true });
	expect(parseListQuery(listParams(query))).toEqual(query);
	expect(listUrl(query, { status: 'done' })).toBe('/?status=done&q=news&source=4');
});

test('the discussion for "o", the original for the title, each falling back to the other', () => {
	const both = { url: 'https://blog.example/post', comments_url: 'https://news.example/item?id=1' };
	expect([webUrl(both), originalUrl(both)]).toEqual([both.comments_url, both.url]);
	const onlyUrl = { url: both.url, comments_url: null };
	expect([webUrl(onlyUrl), originalUrl(onlyUrl)]).toEqual([both.url, both.url]);
	const onlyComments = { url: null, comments_url: both.comments_url };
	expect([webUrl(onlyComments), originalUrl(onlyComments)]).toEqual([both.comments_url, both.comments_url]);
});

test('ids from a list: positive integers only, capped', () => {
	expect(parseIds('3,1,,x,-2,1.5,7')).toEqual([3, 1, 7]);
	expect(parseIds(null)).toEqual([]);
	expect(parseIds('1,2,3', 2)).toEqual([1, 2]);
});

test('fetches all article ids in batches accepted by the API', async () => {
	const ids = Array.from({ length: ARTICLE_BATCH_SIZE * 2 + 1 }, (_, index) => index + 1);
	const signal = new AbortController().signal;
	const fetch = vi.fn(async (path: string) => {
		const url = new URL(path, 'https://metafeed.example');
		return Response.json({ articles: parseIds(url.searchParams.get('ids')).map((id) => ({ id })) });
	});
	vi.stubGlobal('fetch', fetch);
	try {
		expect((await fetchArticlesById(ids, signal)).map(({ id }) => id)).toEqual(ids);
		expect(fetch).toHaveBeenCalledTimes(3);
		expect(fetch).toHaveBeenLastCalledWith(`/api/articles?ids=${ids.at(-1)}`, { signal });
	} finally {
		vi.unstubAllGlobals();
	}
});

test('archived articles next to each other share one row', () => {
	// Upper case: moved out of the list.
	const rows = listRows([...'aBCdEfGHI'], (c) => c === c.toUpperCase());
	expect(rows.map((r) => [r.start, r.items.join(''), r.moved])).toEqual([
		[0, 'a', false],
		[1, 'BC', true],
		[3, 'd', false],
		[4, 'E', true],
		[5, 'f', false],
		[6, 'GHI', true]
	]);
	expect(listRows([], () => true)).toEqual([]);
});
