import { expect, test } from 'vitest';
import { getDb } from './db.js';
import { addSource, countSources, deleteSource, getSourceName, lastSync, listSources, toggleSource } from './sources.js';
import { addArticle } from './test-data.js';

test('a feed URL is added once', () => {
	const id = addSource('https://example.org/rss');
	expect(id).toBeGreaterThan(0);
	expect(addSource('https://example.org/rss')).toBeNull();
	expect(getSourceName(id)).toBe('https://example.org/rss');
	expect(countSources()).toBe(1);
});

test('the list counts articles; disabling and deleting', () => {
	const id = addSource('https://example.org/other')!;
	addArticle(id);
	addArticle(id, { status: 'read' });
	expect(listSources().find((s) => s.id === id)).toMatchObject({ articles: 2, unread: 1, enabled: 1 });

	toggleSource(id);
	expect(listSources().find((s) => s.id === id)?.enabled).toBe(0);

	deleteSource(id);
	expect(getSourceName(id)).toBeNull();
	expect(getDb().prepare('SELECT count(*) AS n FROM articles WHERE source_id = ?').get(id)).toEqual({ n: 0 });
});

test('last sync is the latest fetch of an enabled source', () => {
	const db = getDb();
	const a = addSource('https://example.org/a')!;
	const b = addSource('https://example.org/b')!;
	db.prepare('UPDATE sources SET last_fetched_at = ? WHERE id = ?').run('2026-12-01T10:00:00.000Z', a);
	db.prepare('UPDATE sources SET last_fetched_at = ?, enabled = 0 WHERE id = ?').run('2026-12-05T10:00:00.000Z', b);
	expect(lastSync()).toBe('2026-12-01T10:00:00.000Z');
});
