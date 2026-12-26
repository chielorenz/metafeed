import { expect, test } from 'vitest';
import { getDb } from './db.js';
import { deleteOldArticles, retentionCutoff } from './maintenance.js';
import { addArticle, addSource } from './test-data.js';

const exists = (id: number) => Boolean(getDb().prepare('SELECT 1 FROM articles WHERE id = ?').get(id));

test('old read articles are deleted, unread and recent ones kept, unused tags dropped', () => {
	const source = addSource();
	const old = new Date(Date.parse(retentionCutoff()) - 86_400_000).toISOString();
	const oldRead = addArticle(source, { status: 'read', publishedAt: old, tags: ['vecchio'] });
	const oldUnread = addArticle(source, { publishedAt: old });
	const recentRead = addArticle(source, { status: 'read', publishedAt: new Date().toISOString(), tags: ['nuovo'] });

	deleteOldArticles();
	expect([exists(oldRead), exists(oldUnread), exists(recentRead)]).toEqual([false, true, true]);
	const tags = (getDb().prepare('SELECT name FROM tags').all() as { name: string }[]).map((t) => t.name);
	expect(tags).toEqual(['nuovo']);
});
