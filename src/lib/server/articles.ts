import { ARTICLE_BATCH_SIZE, PAGE_SIZE, type ArticleItem, type ListQuery, type ReadySummary, type Status } from '../articles.js';
import { getDb, NOW, placeholders } from './db.js';
import { plainText } from './feeds/parse.js';
import type { Summary } from './summarize.js';

// Where a page ends: the sort value and id of its last article.
type Cursor = { at: string; id: number };

const COLUMNS = `a.id, a.title, a.url, a.comments_url, a.image_url, a.content, a.published_at, a.status, a.read_at, a.archived_at,
	a.summary_status, a.source_id, coalesce(s.title, s.url) AS source`;

const FROM = `FROM articles a JOIN sources s ON s.id = a.source_id`;

// LIKE pattern matching `words` anywhere, with % and _ taken literally (ESCAPE '\').
export function likePattern(words: string) {
	return `%${words.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

/** Condition matching `words` in title, feed text or summary (articles aliased `a`). */
export function searchCondition(words: string) {
	const like = likePattern(words);
	return {
		sql: "(a.title LIKE ? ESCAPE '\\' OR a.content LIKE ? ESCAPE '\\' OR a.summary LIKE ? ESCAPE '\\')",
		params: [like, like, like]
	};
}

// WHERE conditions of a list (articles aliased `a`).
function filters(query: ListQuery, readyOnly = false) {
	const where = ['a.status = ?'];
	const params: (string | number)[] = [query.status];
	if (readyOnly) where.push("a.summary_status = 'done'");
	if (query.q) {
		// Case-insensitive for ASCII letters.
		const search = searchCondition(query.q);
		where.push(search.sql);
		params.push(...search.params);
	}
	if (query.source) {
		where.push('a.source_id = ?');
		params.push(query.source);
	}
	return { where, params };
}

// Feed text that is only a link, like "Comments" on Hacker News: no text to show.
const LINK_ONLY = /^\s*(<p>\s*)?<a\s[^>]*>[^<]*<\/a>\s*(<\/p>\s*)?$/i;

function feedText(content: string | null, max = Infinity) {
	return content && LINK_ONLY.test(content) ? '' : plainText(content, max);
}

// The card shows two lines and opens up to all of it on a tap.
const EXCERPT = 600;

type Row = Omit<ArticleItem, 'excerpt'> & { content: string | null };

// The feed HTML stays on the server: only its excerpt goes to the page.
const toItem = ({ content, ...row }: Row): ArticleItem => ({ ...row, excerpt: feedText(content, EXCERPT) });

const sortKey = (query: ListQuery) => (query.status === 'done' ? 'a.archived_at' : 'a.published_at');

// Newest first: the list by publication, the archive by when it was archived
// (one archived by mistake is at the top). `before` continues after the
// previous page; `next` is where this one ends.
export function listArticles(query: ListQuery, before?: Cursor) {
	const { where, params } = filters(query);
	const key = sortKey(query);
	if (before) {
		where.push(`(${key} < ? OR (${key} = ? AND a.id < ?))`);
		params.push(before.at, before.at, before.id);
	}

	const rows = getDb()
		.prepare(
			`SELECT ${COLUMNS}, ${key} AS sort_key ${FROM}
			WHERE ${where.join(' AND ')}
			ORDER BY ${key} DESC, a.id DESC
			LIMIT ?`
		)
		.all(...params, PAGE_SIZE + 1) as (Row & { sort_key: string })[];

	const page = rows.slice(0, PAGE_SIZE);
	const last = page.at(-1);
	return {
		articles: page.map(({ sort_key, ...row }) => toItem(row)),
		hasMore: rows.length > PAGE_SIZE,
		next: last ? ({ at: last.sort_key, id: last.id } satisfies Cursor) : null
	};
}

export function readySummaryIds(query: ListQuery) {
	const { where, params } = filters(query, true);
	return (
		getDb()
			.prepare(`SELECT a.id FROM articles a WHERE ${where.join(' AND ')}`)
			.all(...params) as { id: number }[]
	).map((row) => row.id);
}

export function listReadySummaries(query: ListQuery): ReadySummary[] {
	const { where, params } = filters(query, true);
	return getDb()
		.prepare(`SELECT a.id, a.title FROM articles a WHERE ${where.join(' AND ')}
			ORDER BY ${sortKey(query)} DESC, a.id DESC`)
		.all(...params) as ReadySummary[];
}

// Several articles by id (at most 100), in no particular order.
export function getArticleItems(ids: number[]) {
	const some = ids.slice(0, ARTICLE_BATCH_SIZE);
	if (some.length === 0) return [];
	return (
		getDb()
			.prepare(`SELECT ${COLUMNS} ${FROM} WHERE a.id IN (${placeholders(some.length)})`)
			.all(...some) as Row[]
	).map(toItem);
}

export function getArticleItem(id: number) {
	const row = getDb().prepare(`SELECT ${COLUMNS} ${FROM} WHERE a.id = ?`).get(id) as Row | undefined;
	return row ? toItem(row) : null;
}

export function setStatus(id: number, status: Status) {
	return (
		getDb()
			.prepare(
				`UPDATE articles SET status = ?,
					archived_at = CASE WHEN ? = 'done' THEN ${NOW} END
				WHERE id = ?`
			)
			.run(status, status, id).changes > 0
	);
}

// The first time counts: opening it again does not change read_at.
export function markRead(id: number) {
	return (
		getDb()
			.prepare(
				`UPDATE articles SET read_at = coalesce(read_at, ${NOW}) WHERE id = ?`
			)
			.run(id).changes > 0
	);
}


// What the list item lacks: the summary (and its error), and, when asked for,
// the feed text up to `maxText` characters.
export function getArticleDetails(id: number, maxText = 0) {
	const row = getDb()
		.prepare(`SELECT summary, summary_error, ${maxText ? 'content' : 'NULL AS content'} FROM articles WHERE id = ?`)
		.get(id) as { summary: string | null; summary_error: string | null; content: string | null } | undefined;
	if (!row) return null;
	return {
		summary: row.summary ? (JSON.parse(row.summary) as Summary) : null,
		summaryError: row.summary_error,
		text: maxText ? feedText(row.content, maxText) : ''
	};
}
