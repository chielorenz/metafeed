import { describe, expect, test } from 'vitest';
import { PAGE_SIZE, type ListQuery } from '../articles.js';
import {
	readySummaryIds,
	getArticleDetails,
	getArticleItem,
	getArticleItems,
	listArticles,
	listReadySummaries,
	markRead,
	setStatus
} from './articles.js';
import { addArticle, addSource } from './test-data.js';

const unread: ListQuery = { status: 'inbox', q: null, source: null };

describe('lists', () => {
	const news = addSource('Notizie');
	const blog = addSource('Blog');
	const a = addArticle(news, { title: 'A: la Luna', publishedAt: '2026-12-01T08:00:00.000Z' });
	const b = addArticle(news, { title: 'B', content: '<p>100% sconto</p>', publishedAt: '2026-12-02T08:00:00.000Z' });
	const c = addArticle(blog, {
		title: 'C',
		summary: { tldr: 'Missione sulla luna', points: [] },
		publishedAt: '2026-12-03T08:00:00.000Z'
	});
	addArticle(blog, { title: 'D', status: 'done' });

	test('newest first, only the asked status', () => {
		expect(listArticles(unread).articles.map((x) => x.id)).toEqual([c, b, a]);
		expect(listArticles({ ...unread, status: 'done' }).articles.map((x) => x.title)).toEqual(['D']);
	});

	test('search in title, feed text and summary, and by source', () => {
		const moon = { ...unread, q: 'luna' };
		expect(listArticles(moon).articles.map((x) => x.id)).toEqual([c, a]);
		expect(listArticles({ ...moon, source: blog }).articles.map((x) => x.id)).toEqual([c]);
		expect(listArticles({ ...unread, source: news }).articles.map((x) => x.id)).toEqual([b, a]);
		// % and _ are text, not wildcards.
		expect(listArticles({ ...unread, q: '100%' }).articles.map((x) => x.id)).toEqual([b]);
		expect(listArticles({ ...unread, q: '_' }).articles).toEqual([]);
	});

	test('several items by id, unknown ids left out', () => {
		expect(getArticleItems([a, c, 999_999]).map((x) => x.id).sort()).toEqual([a, c].sort());
		expect(getArticleItems([])).toEqual([]);
	});

	test('items carry their source', () => {
		const item = getArticleItem(c)!;
		expect(item).toMatchObject({ title: 'C', source: 'Blog', source_id: blog, status: 'inbox' });
		expect(getArticleItem(999_999)).toBeNull();
	});
});

test('pages continue after the last article, without gaps or repeats', () => {
	const source = addSource('Tanti');
	const ids = Array.from({ length: PAGE_SIZE + 5 }, (_, i) =>
		// Same date for many: the id breaks the tie.
		addArticle(source, { publishedAt: `2026-11-0${1 + (i % 3)}T00:00:00.000Z` })
	);
	const query = { ...unread, source };
	const first = listArticles(query);
	expect(first.articles).toHaveLength(PAGE_SIZE);
	expect(first.hasMore).toBe(true);
	const second = listArticles(query, first.next!);
	expect(second.hasMore).toBe(false);
	const seen = [...first.articles, ...second.articles].map((x) => x.id);
	expect(new Set(seen).size).toBe(ids.length);
	expect(seen.sort()).toEqual([...ids].sort());
});

test('ready summaries cover every matching page in feed order', () => {
	const source = addSource();
	const summary = { tldr: 'Luna', points: [] };
	const ids = Array.from({ length: PAGE_SIZE + 3 }, () => addArticle(source, { summary }));
	addArticle(source, { title: 'Luna senza riassunto' });
	addArticle(source, { summary: { tldr: 'Altro' } });
	addArticle(addSource(), { summary });
	const oldPublication = { status: 'done' as const, publishedAt: '2026-11-01T00:00:00.000Z', summary };
	const recentArchive = addArticle(source, { ...oldPublication, archivedAt: '2026-12-05T00:00:00.000Z' });
	const olderArchive = addArticle(source, { status: 'done', archivedAt: '2026-12-04T00:00:00.000Z', summary });
	const query = { ...unread, source, q: 'Luna' };

	expect(listArticles(query).hasMore).toBe(true);
	expect(readySummaryIds(query).toSorted((a, b) => a - b)).toEqual([...ids].sort((a, b) => a - b));
	expect(listReadySummaries(query).map((article) => article.id)).toEqual([...ids].reverse());
	expect(listReadySummaries({ ...query, status: 'done' }).map((article) => article.id)).toEqual([recentArchive, olderArchive]);
});

test('status changes, and only for existing articles', () => {
	const id = addArticle(addSource());
	expect(setStatus(id, 'done')).toBe(true);
	expect(getArticleItem(id)).toMatchObject({ status: 'done', archived_at: expect.stringMatching(/^\d{4}-/) });
	expect(setStatus(id, 'inbox')).toBe(true);
	expect(getArticleItem(id)).toMatchObject({ status: 'inbox', archived_at: null });
	expect(setStatus(999_999, 'done')).toBe(false);
});

test('the archive lists the last archived first, by pages', () => {
	const source = addSource();
	// Published in this order, archived in the opposite one.
	const ids = Array.from({ length: PAGE_SIZE + 2 }, (_, i) =>
		addArticle(source, {
			status: 'done',
			publishedAt: `2026-11-01T00:${String(i).padStart(2, '0')}:00.000Z`,
			archivedAt: `2026-12-01T00:${String(59 - i).padStart(2, '0')}:00.000Z`
		})
	);
	const query = { status: 'done' as const, q: null, source };
	const first = listArticles(query);
	const second = listArticles(query, first.next!);
	expect([...first.articles, ...second.articles].map((x) => x.id)).toEqual(ids);
	expect(second.hasMore).toBe(false);
});

test('reading keeps the article in the list and the first read time', () => {
	const id = addArticle(addSource());
	expect(getArticleItem(id)?.read_at).toBeNull();
	expect(markRead(id)).toBe(true);
	const first = getArticleItem(id)!.read_at;
	expect(first).toMatch(/^\d{4}-\d{2}-\d{2}T/);
	expect(getArticleItem(id)?.status).toBe('inbox');
	markRead(id);
	expect(getArticleItem(id)?.read_at).toBe(first);
	expect(markRead(999_999)).toBe(false);
});

test('details: parsed summary and the feed text without HTML', () => {
	const id = addArticle(addSource(), {
		content: '<p>Ciao <b>mondo</b> &amp; amici, una frase lunga</p>',
		summary: { tldr: 'In breve', points: ['uno'] }
	});
	const details = getArticleDetails(id, 20)!;
	expect(details.summary).toEqual({ tldr: 'In breve', points: ['uno'] });
	expect(details.text).toBe('Ciao mondo & amici,…');
	expect(getArticleDetails(999_999)).toBeNull();
	// Without a length, no text (summary only).
	expect(getArticleDetails(id)!.text).toBe('');
});

test('details: feed text that is only a link (Hacker News "Comments") is empty', () => {
	const source = addSource();
	const hn = addArticle(source, { content: '<a href="https://news.ycombinator.com/item?id=1">Comments</a>' });
	expect(getArticleDetails(hn, Infinity)!.text).toBe('');
	const post = addArticle(source, { content: '<p>Leggi <a href="https://x.org">qui</a> e poi commenta</p>' });
	expect(getArticleDetails(post, Infinity)!.text).toBe('Leggi qui e poi commenta');
});

test('list items carry a plain-text excerpt, not the feed HTML', () => {
	const id = addArticle(addSource(), { content: '<p>Testo <b>del</b> feed</p>' });
	const item = getArticleItem(id)!;
	expect(item.excerpt).toBe('Testo del feed');
	expect(item).not.toHaveProperty('content');
});
