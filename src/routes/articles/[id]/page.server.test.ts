import { expect, test } from 'vitest';
import { getArticleItem } from '#lib/server/articles.js';
import { getDb } from '#lib/server/db.js';
import { addArticle, addSource } from '#lib/server/test-data.js';
import { load } from './+page.server.js';

const open = (id: number) => load({ depends: () => {}, params: { id: String(id) } } as Parameters<typeof load>[0]);

test('opening the page reads the article only once its summary is there', () => {
	const source = addSource();
	const waiting = addArticle(source);
	getDb().prepare("UPDATE articles SET summary_status = 'pending' WHERE id = ?").run(waiting);

	open(waiting);
	expect(getArticleItem(waiting)?.read_at).toBeNull();

	getDb()
		.prepare("UPDATE articles SET summary = ?, summary_status = 'done' WHERE id = ?")
		.run(JSON.stringify({ tldr: 'In breve', points: [] }), waiting);
	open(waiting);
	expect(getArticleItem(waiting)?.read_at).toEqual(expect.any(String));
});
