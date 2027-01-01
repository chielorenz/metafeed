import { articleHref, RECAP_HREF, type QueueEntry } from '../articles.js';
import { getArticleItems, NEXT_QUEUE_POSITION } from './articles.js';
import { getDb } from './db.js';
import { requestSummary } from './summarize.js';

/** Request a summary for an article in the feed. */
export function queueArticle(id: number) {
	const { changes } = getDb().prepare(
		`UPDATE articles SET queue_position = CASE
			WHEN summary_status = 'done' AND summary IS NOT NULL THEN coalesce(queue_position, ${NEXT_QUEUE_POSITION})
			ELSE queue_position END
		WHERE id = ? AND status = 'inbox'`
	).run(id);
	if (changes) requestSummary(id);
	return changes > 0;
}

export function getQueue(): QueueEntry[] {
	const db = getDb();
	const ids = db.prepare(
		`SELECT id, queue_position AS position FROM articles
		WHERE status = 'inbox' AND summary_status = 'done' AND summary IS NOT NULL
		ORDER BY id`
	).all() as { id: number; position: number | null }[];
	const articles = new Map(
		fetchItems(ids.map((row) => row.id)).map((article) => [article.id, article])
	);
	const rows: { position: number; entry: QueueEntry }[] = ids.flatMap(({ id, position }) => {
		const article = articles.get(id);
		return article ? [{ position: position ?? Infinity, entry: { key: articleHref(id), article } }] : [];
	});
	const recap = db.prepare(
		`SELECT generated_at, seen_at, queue_position FROM recap
		WHERE queue_position IS NOT NULL AND text IS NOT NULL`
	).get() as { generated_at: string | null; seen_at: string | null; queue_position: number } | undefined;
	if (recap) rows.push({
		position: recap.queue_position,
		entry: { key: RECAP_HREF, recap: { generatedAt: recap.generated_at, seenAt: recap.seen_at } }
	});
	return rows.sort((a, b) => a.position - b.position).map((row) => row.entry);
}

function fetchItems(ids: number[]) {
	const items = [];
	for (let start = 0; start < ids.length; start += 100) items.push(...getArticleItems(ids.slice(start, start + 100)));
	return items;
}

/** Unknown keys are ignored and missing entries remain at the end. */
export function reorderQueue(keys: string[]) {
	const db = getDb();
	db.exec('BEGIN IMMEDIATE');
	try {
		const current = new Map(getQueue().map((entry) => [entry.key, entry]));
		const order = new Set([...keys.filter((key) => current.has(key)), ...current.keys()]);
		const article = db.prepare('UPDATE articles SET queue_position = ? WHERE id = ?');
		const recap = db.prepare('UPDATE recap SET queue_position = ?');
		let position = 0;
		for (const key of order) {
			const entry = current.get(key)!;
			if ('recap' in entry) recap.run(++position);
			else article.run(++position, entry.article.id);
		}
		db.exec('COMMIT');
	} catch (error) {
		db.exec('ROLLBACK');
		throw error;
	}
}

/** The recap keeps its place in the queue when it is refreshed. */
export function queueRecap() {
	return getDb().prepare(
		`UPDATE recap SET queue_position = coalesce(queue_position, ${NEXT_QUEUE_POSITION}) WHERE text IS NOT NULL`
	).run().changes > 0;
}

export function unqueueRecap() {
	getDb().prepare('UPDATE recap SET queue_position = NULL').run();
}
