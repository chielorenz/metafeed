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
	status?: 'inbox' | 'done';
	readAt?: string | null;
	archivedAt?: string;
	content?: string | null;
	summary?: object | null;
};

export function addArticle(sourceId: number, data: ArticleData = {}) {
	const n = ++next;
	const { lastInsertRowid } = getDb()
		.prepare(
			`INSERT INTO articles (source_id, guid, url, title, published_at, status, read_at, archived_at, content, summary, summary_status)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
		)
		.run(
			sourceId,
			`guid-${n}`,
			data.url === undefined ? `https://example.com/articles/${n}` : data.url,
			data.title ?? `Articolo ${n}`,
			data.publishedAt ?? new Date(Date.UTC(2026, 11, 1, 0, n)).toISOString(),
			data.status ?? 'inbox',
			data.readAt ?? null,
			data.status === 'done' ? (data.archivedAt ?? new Date(Date.UTC(2026, 11, 2, 0, n)).toISOString()) : null,
			data.content ?? null,
			data.summary ? JSON.stringify(data.summary) : null,
			data.summary ? 'done' : null
		);
	return Number(lastInsertRowid);
}

