import { PAGE_SIZE, type ArticleItem, type ListQuery, type Status, type Tag } from '../articles.js';
import { getDb } from './db.js';
import { plainText } from './feeds/parse.js';
import type { Summary } from './summarize.js';

type Cursor = { publishedAt: string; id: number };

const COLUMNS = `a.id, a.title, a.url, a.image_url, a.published_at, a.status,
	a.summary_status, a.source_id, coalesce(s.title, s.url) AS source,
	(SELECT json_group_array(json_object('id', t.id, 'name', t.name))
		FROM article_tags at JOIN tags t ON t.id = at.tag_id WHERE at.article_id = a.id) AS tags`;

const FROM = `FROM articles a JOIN sources s ON s.id = a.source_id`;

// "tag1, tag2" of the article `a`, for queries that give text to the LLM.
export const TAG_NAMES = `(SELECT group_concat(t.name, ', ') FROM article_tags at JOIN tags t ON t.id = at.tag_id
	WHERE at.article_id = a.id)`;

// WHERE conditions of a list (articles aliased `a`).
function filters(query: ListQuery) {
	const where = ['a.status = ?'];
	const params: (string | number)[] = [query.status];
	if (query.tag) {
		where.push('a.id IN (SELECT article_id FROM article_tags WHERE tag_id = ?)');
		params.push(query.tag);
	}
	if (query.source) {
		where.push('a.source_id = ?');
		params.push(query.source);
	}
	return { where, params };
}

type Row = Omit<ArticleItem, 'tags'> & { tags: string };

const toItem = (row: Row): ArticleItem => ({ ...row, tags: JSON.parse(row.tags) as Tag[] });

// Newest first. `before` continues after the last article of the previous page.
export function listArticles(query: ListQuery, before?: Cursor) {
	const { where, params } = filters(query);
	if (before) {
		where.push('(a.published_at < ? OR (a.published_at = ? AND a.id < ?))');
		params.push(before.publishedAt, before.publishedAt, before.id);
	}

	const rows = getDb()
		.prepare(
			`SELECT ${COLUMNS} ${FROM}
			WHERE ${where.join(' AND ')}
			ORDER BY a.published_at DESC, a.id DESC
			LIMIT ?`
		)
		.all(...params, PAGE_SIZE + 1) as Row[];

	return { articles: rows.slice(0, PAGE_SIZE).map(toItem), hasMore: rows.length > PAGE_SIZE };
}

export function getArticleItem(id: number) {
	const row = getDb().prepare(`SELECT ${COLUMNS} ${FROM} WHERE a.id = ?`).get(id) as Row | undefined;
	return row ? toItem(row) : null;
}

export function setStatus(id: number, status: Status) {
	return getDb().prepare('UPDATE articles SET status = ? WHERE id = ?').run(status, id).changes > 0;
}

export function getTagName(id: number | null) {
	if (!id) return null;
	const row = getDb().prepare('SELECT name FROM tags WHERE id = ?').get(id) as { name: string } | undefined;
	return row?.name ?? null;
}


export function countArticles(query: ListQuery) {
	const { where, params } = filters(query);
	const sql = `SELECT count(*) AS n FROM articles a WHERE ${where.join(' AND ')}`;
	return (getDb().prepare(sql).get(...params) as { n: number }).n;
}

// What the list item lacks: the summary and the feed text.
export function getArticleDetails(id: number, maxText = Infinity) {
	const row = getDb().prepare('SELECT summary, summary_error, content FROM articles WHERE id = ?').get(id) as
		| { summary: string | null; summary_error: string | null; content: string | null }
		| undefined;
	if (!row) return null;
	return {
		summary: row.summary ? (JSON.parse(row.summary) as Summary) : null,
		summaryError: row.summary_error,
		text: plainText(row.content, maxText)
	};
}
