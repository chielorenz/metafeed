import { expect, test } from 'vitest';
import { getDb } from './db.js';
import { deleteOldArticles, retentionCutoff } from './maintenance.js';
import { addArticle, addSource } from './test-data.js';

const exists = (id: number) => Boolean(getDb().prepare('SELECT 1 FROM articles WHERE id = ?').get(id));

test('articles archived long ago are deleted; old ones still in the list, or archived lately, are kept', () => {
	const source = addSource();
	const old = new Date(Date.parse(retentionCutoff()) - 86_400_000).toISOString();
	const now = new Date().toISOString();
	const archivedLongAgo = addArticle(source, { status: 'done', publishedAt: old, archivedAt: old });
	const oldUnread = addArticle(source, { publishedAt: old });
	const oldOpened = addArticle(source, { publishedAt: old, readAt: old });
	// Published long ago, archived today: it stays as long as any other.
	const oldArchivedToday = addArticle(source, { status: 'done', publishedAt: old, archivedAt: now });

	deleteOldArticles();
	expect([archivedLongAgo, oldUnread, oldOpened, oldArchivedToday].map(exists)).toEqual([false, true, true, true]);
});
