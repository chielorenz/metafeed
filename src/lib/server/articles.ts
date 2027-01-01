import { ARTICLE_BATCH_SIZE, PAGE_SIZE, type ArticleItem, type ListQuery, type List } from '../articles.js';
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
function filters(query: ListQuery) {
	const where = ['a.status = ?'];
	if (query.status === 'inbox' && query.readyOnly) where.push("a.summary_status = 'done'");
	const params: (string | number)[] = [query.status];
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

export function countFeedArticles() {
	return (getDb().prepare("SELECT count(*) AS total FROM articles WHERE status = 'inbox'").get() as { total: number }).total;
}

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

/** The place after the last one in the queue (articles and recap together). */
export const NEXT_QUEUE_POSITION = `(max(
	coalesce((SELECT max(queue_position) FROM articles WHERE status = 'inbox'), 0),
	coalesce((SELECT max(queue_position) FROM recap), 0)
) + 1)`;

/** Archives or restores an article. A restored summary returns to the end of the queue. */
export function setStatus(id: number, status: List) {
	return getDb().prepare(
		`UPDATE articles SET
			queue_position = CASE
				WHEN ?1 = 'done' THEN NULL
				WHEN status = 'done' AND summary_status = 'done' AND summary IS NOT NULL THEN ${NEXT_QUEUE_POSITION}
				ELSE queue_position END,
			archived_at = CASE WHEN ?1 = 'done' THEN coalesce(archived_at, ${NOW}) END,
			status = ?1
		WHERE id = ?2`
	).run(status, id).changes > 0;
}

// Opening an article: the first time counts.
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
