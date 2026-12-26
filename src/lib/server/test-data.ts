// Rows for tests (in-memory database, see vite.config.ts). Not used by the app.
import { getDb } from './db.js';

let next = 0;

export function addSource(title = 'Fonte', url = `https://example.com/feed-${++next}.xml`) {
	const { lastInsertRowid } = getDb()
		.prepare('INSERT INTO sources (url, title, last_fetched_at) VALUES (?, ?, ?)')
		.run(url, title, '2026-12-01T10:00:00.000Z');
	return Number(lastInsertRowid);
}

type ArticleData = {
	title?: string;
	url?: string | null;
	publishedAt?: string;
	status?: 'unread' | 'read';
	content?: string | null;
	summary?: object | null;
	tags?: string[];
};

export function addArticle(sourceId: number, data: ArticleData = {}) {
	const db = getDb();
	const n = ++next;
	const { lastInsertRowid } = db
		.prepare(
			`INSERT INTO articles (source_id, guid, url, title, published_at, status, content, summary, summary_status)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
		)
		.run(
			sourceId,
			`guid-${n}`,
			data.url === undefined ? `https://example.com/articles/${n}` : data.url,
			data.title ?? `Articolo ${n}`,
			data.publishedAt ?? new Date(Date.UTC(2026, 11, 1, 0, n)).toISOString(),
			data.status ?? 'unread',
			data.content ?? null,
			data.summary ? JSON.stringify(data.summary) : null,
			data.summary ? 'done' : null
		);
	const id = Number(lastInsertRowid);
	for (const name of data.tags ?? []) {
		const tag = db
			.prepare('INSERT INTO tags (name) VALUES (?) ON CONFLICT (name) DO UPDATE SET name = name RETURNING id')
			.get(name) as { id: number };
		db.prepare('INSERT INTO article_tags (article_id, tag_id) VALUES (?, ?)').run(id, tag.id);
	}
	return id;
}

export function tagId(name: string) {
	return (getDb().prepare('SELECT id FROM tags WHERE name = ?').get(name) as { id: number }).id;
}
