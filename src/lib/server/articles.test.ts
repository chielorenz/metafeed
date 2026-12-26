import { describe, expect, test } from 'vitest';
import { PAGE_SIZE, type ListQuery } from '../articles.js';
import { countArticles, getArticleDetails, getArticleItem, getTagName, listArticles, setStatus } from './articles.js';
import { addArticle, addSource, tagId } from './test-data.js';

const unread: ListQuery = { status: 'unread', tag: null, source: null };

describe('lists', () => {
	const news = addSource('Notizie');
	const blog = addSource('Blog');
	const a = addArticle(news, { title: 'A', tags: ['scienza'], publishedAt: '2026-12-01T08:00:00.000Z' });
	const b = addArticle(news, { title: 'B', publishedAt: '2026-12-02T08:00:00.000Z' });
	const c = addArticle(blog, { title: 'C', tags: ['scienza', 'spazio'], publishedAt: '2026-12-03T08:00:00.000Z' });
	addArticle(blog, { title: 'D', status: 'read' });

	test('newest first, only the asked status', () => {
		expect(listArticles(unread).articles.map((x) => x.id)).toEqual([c, b, a]);
		expect(countArticles(unread)).toBe(3);
		expect(countArticles({ ...unread, status: 'read' })).toBe(1);
	});

	test('by tag and by source, counted the same way', () => {
		const science = { ...unread, tag: tagId('scienza') };
		expect(listArticles(science).articles.map((x) => x.id)).toEqual([c, a]);
		expect(countArticles(science)).toBe(2);
		expect(listArticles({ ...unread, source: news }).articles.map((x) => x.id)).toEqual([b, a]);
		expect(countArticles({ ...science, source: blog })).toBe(1);
		expect(getTagName(tagId('spazio'))).toBe('spazio');
		expect(getTagName(null)).toBeNull();
	});

	test('items carry source and tags', () => {
		const item = getArticleItem(c)!;
		expect(item).toMatchObject({ title: 'C', source: 'Blog', source_id: blog, status: 'unread' });
		expect(item.tags.map((t) => t.name).sort()).toEqual(['scienza', 'spazio']);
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
	const last = first.articles.at(-1)!;
	const second = listArticles(query, { publishedAt: last.published_at, id: last.id });
	expect(second.hasMore).toBe(false);
	const seen = [...first.articles, ...second.articles].map((x) => x.id);
	expect(new Set(seen).size).toBe(ids.length);
	expect(seen.sort()).toEqual([...ids].sort());
});

test('status changes, and only for existing articles', () => {
	const id = addArticle(addSource());
	expect(setStatus(id, 'read')).toBe(true);
	expect(getArticleItem(id)?.status).toBe('read');
	expect(setStatus(999_999, 'read')).toBe(false);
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
});
